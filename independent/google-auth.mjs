import {randomBytes,createHash} from 'node:crypto';
import {requireThat} from './core.mjs';
export function googleFlow({origin,clientId=process.env.GOOGLE_CLIENT_ID,clientSecret=process.env.GOOGLE_CLIENT_SECRET,exchange}={}){
 const enabled=Boolean(clientId&&clientSecret&&origin?.startsWith('https://'));
 const pending=new Map(),challenges=new Map(),prune=map=>{for(const [k,v] of map)if(v.until<Date.now())map.delete(k);},random=()=>randomBytes(32).toString('base64url');
 const begin=()=>{requireThat(enabled,503,'Google sign-in not configured');prune(pending);requireThat(pending.size<500,429,'Too many requests');const state=random(),nonce=random(),verifier=random();pending.set(state,{nonce,verifier,until:Date.now()+300000});
 const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');url.search=new URLSearchParams({client_id:clientId,redirect_uri:origin+'/api/auth/google/callback',response_type:'code',scope:'openid email',state,nonce,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',prompt:'select_account'});return {state,url:url.href};};
 const callback=async({state,cookie,code})=>{prune(pending);requireThat(enabled&&state&&state===cookie&&pending.has(state)&&typeof code==='string'&&code.length<=2048,401,'Invalid sign-in state');const p=pending.get(state);pending.delete(state);let claims;
 if(exchange)claims=await exchange(code,p);else{const {OAuth2Client}=await import('google-auth-library');const client=new OAuth2Client(clientId,clientSecret,origin+'/api/auth/google/callback');const {tokens}=await client.getToken({code,codeVerifier:p.verifier});const ticket=await client.verifyIdToken({idToken:tokens.id_token,audience:clientId});claims=ticket.getPayload();}
 requireThat(claims?.nonce===p.nonce&&claims.email_verified===true&&typeof claims.sub==='string'&&/^[0-9]{10,64}$/.test(claims.sub),401,'Google identity verification failed');prune(challenges);requireThat(challenges.size<500,429,'Too many requests');const challenge=random();challenges.set(challenge,{subject:claims.sub,until:Date.now()+180000,attempts:0});return challenge;};
 const finish=(challenge,otp,store)=>{prune(challenges);const p=challenges.get(challenge);requireThat(p&&p.attempts<5,401,'Google sign-in challenge expired');p.attempts++;const session=store.googleLogin(p.subject,otp);challenges.delete(challenge);return session;};
 return {enabled,begin,callback,finish};
}
