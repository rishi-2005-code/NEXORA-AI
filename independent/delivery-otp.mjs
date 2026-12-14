import {randomBytes,randomInt,createHmac,createHash,timingSafeEqual} from 'node:crypto';
import {requireThat,HttpError,clean} from './core.mjs';
const digest=x=>createHash('sha256').update(x).digest('hex');
const phone=x=>typeof x==='string'&&/^\+[1-9]\d{7,14}$/.test(x);
const email=x=>typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
const channelOk=x=>['email','sms'].includes(x);
export function deliveryProvider({env=process.env,fetcher=fetch}={}){
 const enabled=channel=>channel==='email'?Boolean(env.RESEND_API_KEY&&env.NEXORA_EMAIL_FROM):channel==='sms'?Boolean(/^AC[0-9a-f]{32}$/i.test(env.TWILIO_ACCOUNT_SID||'')&&env.TWILIO_AUTH_TOKEN&&phone(env.TWILIO_FROM)):false;
 async function send(channel,destination,code,id){
  requireThat(enabled(channel),503,'Verification delivery is not configured');
  const text='Your NEXORA sign-in code is '+code+'. Expires in 5 minutes. Do not share this code.';
  let url,headers,body;
  if(channel==='email'){
   url='https://api.resend.com/emails';headers={Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':id};
   body=JSON.stringify({from:env.NEXORA_EMAIL_FROM,to:[destination],subject:'NEXORA sign-in verification',text});
  }else{
   url='https://api.twilio.com/2010-04-01/Accounts/'+env.TWILIO_ACCOUNT_SID+'/Messages.json';
   headers={Authorization:'Basic '+Buffer.from(env.TWILIO_ACCOUNT_SID+':'+env.TWILIO_AUTH_TOKEN).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'};
   body=new URLSearchParams({From:env.TWILIO_FROM,To:destination,Body:text}).toString();
  }
  try{const response=await fetcher(url,{method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('Provider refused');await response.body?.cancel();}catch{throw new HttpError(503,'Verification provider unavailable. Request a new code later.');}
 }
 return {enabled,send};
}
export function createDeliveryOtp(store,{provider=deliveryProvider(),key=process.env.NEXORA_DELIVERY_OTP_KEY,clock=Date.now,generate=()=>String(randomInt(0,1000000)).padStart(6,'0')}={}){
 const db=store.db;
 db.exec(`CREATE TABLE IF NOT EXISTS delivery_challenges(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),policy_version TEXT NOT NULL,password_hash TEXT NOT NULL,code_hash TEXT NOT NULL,expires BIGINT NOT NULL,attempts INTEGER NOT NULL,state TEXT NOT NULL);`);
 const get=(s,...a)=>db.prepare(s).get(...a),run=(s,...a)=>db.prepare(s).run(...a);
 const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}};
 const configured=()=>typeof key==='string'&&/^[0-9a-f]{64}$/i.test(key);
 const hash=(id,code)=>createHmac('sha256',Buffer.from(key,'hex')).update(id+':'+code).digest('hex');
 const options=()=>({email:configured()&&provider.enabled('email'),sms:configured()&&provider.enabled('sms')});
 // Administrator-managed opt-in; never accept a destination from a login request.
 const configure=(accountEmail,channel,destination)=>atomic(()=>{
  const u=get('SELECT id,email,role FROM users WHERE email=?',clean(accountEmail,254).toLowerCase());
  requireThat(u&&u.role==='member',403,'Delivery OTP is restricted to member accounts');
  requireThat(channelOk(channel)&&(channel==='email'?email(destination)&&destination.toLowerCase()===u.email:phone(destination)),400,'Use the account email or an administrator-verified E.164 phone');
  requireThat(!get('SELECT 1 FROM user_mfa WHERE user_id=?',u.id),409,'Existing authenticator MFA must not be downgraded');
  run('INSERT INTO delivery_auth VALUES(?,?,?,?,0,0,0) ON CONFLICT(user_id) DO UPDATE SET channel=excluded.channel,destination=excluded.destination,version=excluded.version,last_sent=0,window_start=0,send_count=0',u.id,channel,destination,randomBytes(16).toString('hex'));
  run('DELETE FROM sessions WHERE user_id=?',u.id);run('DELETE FROM delivery_challenges WHERE user_id=?',u.id);return {ok:true};
 });
 async function start(b){
  requireThat(channelOk(b?.channel)&&configured()&&provider.enabled(b.channel),503,'Selected verification method is unavailable');
  const t=clock(),code=generate(),id=randomBytes(32).toString('hex'),tokenHash=digest(id);
  const reservation=atomic(()=>{
   const u=store.verifyPassword(b.email,b.password),p=get('SELECT * FROM delivery_auth WHERE user_id=?',u.id);
   requireThat(u.role==='member'&&p?.channel===b.channel&&!get('SELECT 1 FROM user_mfa WHERE user_id=?',u.id),401,'Selected sign-in method is not available for this account');
   const start=t-p.window_start>=86400000?t:p.window_start,count=start===t?0:p.send_count;
   requireThat((p.last_sent===0||t-p.last_sent>=60000)&&count<5,429,'Verification request limit reached');
   run('UPDATE delivery_auth SET last_sent=?,window_start=?,send_count=? WHERE user_id=?',t,start,count+1,u.id);
   run('DELETE FROM delivery_challenges WHERE user_id=? OR expires<=?',u.id,t);
   run("INSERT INTO delivery_challenges VALUES(?,?,?,?,?,?,0,'sending')",tokenHash,u.id,p.version,digest(u.hash),hash(tokenHash,code),t+300000);
   return {destination:p.destination};
  });
  try{
   await provider.send(b.channel,reservation.destination,code,tokenHash);
   requireThat(run("UPDATE delivery_challenges SET state='ready' WHERE id=? AND state='sending' AND expires>?",tokenHash,clock()).changes===1,409,'Verification request expired');
  }catch(e){run('DELETE FROM delivery_challenges WHERE id=?',tokenHash);throw e;}
  return {challenge:id,expiresIn:300,delivery:'provider_accepted'};
 }
 function finish(b){
  requireThat(configured()&&typeof b?.challenge==='string'&&/^[a-f0-9]{64}$/.test(b.challenge)&&typeof b.code==='string'&&/^\d{6}$/.test(b.code),401,'Invalid verification code');
  const id=digest(b.challenge),t=clock();
  const session=atomic(()=>{
   const c=get('SELECT * FROM delivery_challenges WHERE id=?',id);
   if(!c||c.state!=='ready'||c.expires<=t||c.attempts>=5)return null;
   const p=get('SELECT * FROM delivery_auth WHERE user_id=?',c.user_id),u=get('SELECT * FROM users WHERE id=?',c.user_id);
   if(!p||!u||u.role!=='member'||p.version!==c.policy_version||digest(u.hash)!==c.password_hash||get('SELECT 1 FROM user_mfa WHERE user_id=?',u.id)){run('DELETE FROM delivery_challenges WHERE id=?',id);return null;}
   if(!timingSafeEqual(Buffer.from(c.code_hash,'hex'),Buffer.from(hash(id,b.code),'hex'))){run('UPDATE delivery_challenges SET attempts=attempts+1 WHERE id=?',id);return null;}
   run('DELETE FROM delivery_challenges WHERE id=?',id);return store.issueSession(u.id);
  });
  requireThat(session,401,'Invalid or expired verification code');return session;
 }
 return {options,configure,start,finish};
}
