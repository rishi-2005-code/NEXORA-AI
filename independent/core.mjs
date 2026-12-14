import { DatabaseSync } from 'node:sqlite';
import {base32,encryptSecret,decryptSecret,matchStep} from './totp.mjs';
import { randomUUID, randomBytes, scryptSync, timingSafeEqual, createHash, createPublicKey, verify } from 'node:crypto';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function requireThat(ok, status, message) { if (!ok) throw new HttpError(status, message); }
export function clean(value, max = 120) {
  requireThat(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max, 400, 'Invalid text field');
  return value.trim();
}
const now = () => new Date().toISOString();
const digest = s => createHash('sha256').update(s).digest('hex');
const passwordHash = (password, salt) => scryptSync(password, salt, 64).toString('hex');
const roles = ['admin','clinician','operations','nurse','pharmacist','member','lab','radiology','billing'];
const clinical = ['admin','clinician','nurse'];
const ops = ['admin','operations','nurse'];
const allowed = (actor, roleList) => requireThat(actor && roleList.includes(actor.role), 403, 'Permission denied');

export function normalizeVital(type, value, unit) {
  requireThat(typeof value === 'number' && Number.isFinite(value), 400, 'Invalid reading');
  if (type === 'glucose' && unit === 'mmol/L') { value = value * 18.0182; unit = 'mg/dL'; }
  const rules = { heart_rate:[20,250,'bpm'], spo2:[50,100,'%'], glucose:[10,1500,'mg/dL'], temperature:[25,45,'C'], blood_pressure_systolic:[40,300,'mmHg'], blood_pressure_diastolic:[20,200,'mmHg'] };
  const rule = Object.hasOwn(rules,type) && rules[type];
  requireThat(rule && unit === rule[2] && value >= rule[0] && value <= rule[1], 400, 'Unsupported unit or reading outside technical bounds');
  return { type, value: Math.round(value*100)/100, unit };
}
export function stockProjection(onHand, dailyUse, leadDays) {
  requireThat([onHand,dailyUse,leadDays].every(n=>typeof n==='number' && Number.isFinite(n) && n>=0 && n<=1e9),400,'Invalid inventory inputs');
  return { daysRemaining:dailyUse ? Math.floor(onHand/dailyUse) : null, reorderQuantity: Math.max(0,Math.ceil(dailyUse*leadDays-onHand)), method:'deterministic planning estimate; not a purchasing decision' };
}
export function openStore(path = ':memory:', database = null) {
  const db = database || new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, org TEXT NOT NULL, email TEXT UNIQUE NOT NULL, role TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS user_mfa(user_id TEXT PRIMARY KEY REFERENCES users(id),secret TEXT NOT NULL,last_step INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS delivery_auth(user_id TEXT PRIMARY KEY REFERENCES users(id),channel TEXT NOT NULL,destination TEXT NOT NULL,version TEXT NOT NULL,last_sent BIGINT NOT NULL,window_start BIGINT NOT NULL,send_count INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS google_links(subject TEXT PRIMARY KEY,user_id TEXT UNIQUE NOT NULL REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS patients(id TEXT PRIMARY KEY, org TEXT NOT NULL, alias TEXT NOT NULL, subject TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(org,id));
    CREATE TABLE IF NOT EXISTS beds(id TEXT PRIMARY KEY, org TEXT NOT NULL, label TEXT NOT NULL, UNIQUE(org,label), UNIQUE(org,id));
    CREATE TABLE IF NOT EXISTS admissions(id TEXT PRIMARY KEY, org TEXT NOT NULL, patient_id TEXT NOT NULL, bed_id TEXT NOT NULL, admitted_at TEXT NOT NULL, discharged_at TEXT,
      FOREIGN KEY(org,patient_id) REFERENCES patients(org,id), FOREIGN KEY(org,bed_id) REFERENCES beds(org,id));
    CREATE UNIQUE INDEX IF NOT EXISTS occupied_bed ON admissions(org,bed_id) WHERE discharged_at IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS admitted_patient ON admissions(org,patient_id) WHERE discharged_at IS NULL;
    CREATE TABLE IF NOT EXISTS consent(org TEXT NOT NULL, patient_id TEXT NOT NULL, purpose TEXT NOT NULL, active INTEGER NOT NULL, changed_at TEXT NOT NULL, PRIMARY KEY(org,patient_id,purpose), FOREIGN KEY(org,patient_id) REFERENCES patients(org,id));
    CREATE TABLE IF NOT EXISTS vitals(id TEXT PRIMARY KEY, org TEXT NOT NULL, patient_id TEXT NOT NULL, type TEXT NOT NULL, value REAL NOT NULL, unit TEXT NOT NULL, observed_at TEXT NOT NULL, source TEXT NOT NULL, FOREIGN KEY(org,patient_id) REFERENCES patients(org,id));
    CREATE TABLE IF NOT EXISTS incidents(id TEXT PRIMARY KEY, org TEXT NOT NULL, category TEXT NOT NULL, label TEXT NOT NULL, state TEXT NOT NULL, created_at TEXT NOT NULL, changed_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS inventory(id TEXT PRIMARY KEY, org TEXT NOT NULL, sku TEXT NOT NULL, quantity REAL NOT NULL, daily_use REAL NOT NULL, lead_days REAL NOT NULL, UNIQUE(org,sku));
    CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY, org TEXT NOT NULL, patient_id TEXT NOT NULL, public_key TEXT NOT NULL, enabled INTEGER NOT NULL, FOREIGN KEY(org,patient_id) REFERENCES patients(org,id));
    CREATE TABLE IF NOT EXISTS device_events(device_id TEXT NOT NULL REFERENCES devices(id), event_id TEXT NOT NULL, received_at TEXT NOT NULL, PRIMARY KEY(device_id,event_id));
    CREATE TABLE IF NOT EXISTS migration_ids(org TEXT NOT NULL, kind TEXT NOT NULL, source_id TEXT NOT NULL, target_id TEXT NOT NULL, fingerprint TEXT NOT NULL, PRIMARY KEY(org,kind,source_id));
    CREATE TABLE IF NOT EXISTS queue_tickets(id TEXT PRIMARY KEY, org TEXT NOT NULL, patient_id TEXT NOT NULL, department TEXT NOT NULL, state TEXT NOT NULL, created_at TEXT NOT NULL, started_at TEXT, completed_at TEXT, FOREIGN KEY(org,patient_id) REFERENCES patients(org,id));
    CREATE UNIQUE INDEX IF NOT EXISTS active_queue_ticket ON queue_tickets(org,patient_id,department) WHERE state IN ('waiting','in_service');
    CREATE TABLE IF NOT EXISTS audit(seq INTEGER PRIMARY KEY AUTOINCREMENT, org TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, at TEXT NOT NULL, previous TEXT NOT NULL, hash TEXT NOT NULL);
  `);
  const get = (sql,...args)=>db.prepare(sql).get(...args);
  const all = (sql,...args)=>db.prepare(sql).all(...args);
  const run = (sql,...args)=>db.prepare(sql).run(...args);
  const atomic = fn => { db.exec('BEGIN IMMEDIATE'); try { const out=fn(); db.exec('COMMIT'); return out; } catch(e) { db.exec('ROLLBACK'); throw e; } };
  const audit = (a,action,target) => {
    const previous = get('SELECT hash FROM audit WHERE org=? ORDER BY seq DESC LIMIT 1',a.org)?.hash || 'genesis';
    const at=now(), hash=digest(JSON.stringify([a.org,a.id,action,target,at,previous]));
    run('INSERT INTO audit(org,actor,action,target,at,previous,hash) VALUES(?,?,?,?,?,?,?)',a.org,a.id,action,target,at,previous,hash);
  };
  const patient = (a,id)=>{ const p=get('SELECT * FROM patients WHERE org=? AND id=?',a.org,id); requireThat(p,404,'Patient not found'); return p; };
  const createUser = ({org,email,password,role}) => {
    org=clean(org); email=clean(email,254).toLowerCase();
    requireThat(typeof password==='string' && password.length>=14 && password.length<=128 && roles.includes(role),400,'Invalid account parameters');
    const salt=randomBytes(16).toString('hex'), id=randomUUID();
    run('INSERT INTO users VALUES(?,?,?,?,?,?)',id,org,email,role,salt,passwordHash(password,salt)); return id;
  };
  const verifyPassword = (email,password) => {
    requireThat(typeof email==='string' && email.length<=254 && typeof password==='string' && password.length<=128,401,'Invalid credentials');
    const u=get('SELECT * FROM users WHERE email=?',email.trim().toLowerCase());
    const actual=Buffer.from(passwordHash(password,u?.salt || '00000000000000000000000000000000'),'hex');
    const expected=Buffer.from(u?.hash || '00'.repeat(64),'hex');
    requireThat(timingSafeEqual(actual,expected) && u,401,'Invalid credentials');
    return u;
  };
  const login = (email,password,otp) => atomic(()=>{
    const u=verifyPassword(email,password);
    requireThat(!get('SELECT 1 FROM delivery_auth WHERE user_id=?',u.id)||get('SELECT 1 FROM user_mfa WHERE user_id=?',u.id),401,'Use the configured email or SMS verification method');
    checkMfa(u.id,otp,false);return issueSession(u.id);
  });
  const issueSession=userId=>{
    const token=randomBytes(32).toString('hex');
    run('DELETE FROM sessions WHERE expires<=?',Date.now());
    run('INSERT INTO sessions VALUES(?,?,?)',digest(token),userId,Date.now()+8*3600*1000);
    return token;
  };
  const checkMfa=(id,otp,required)=>{
    const row=get('SELECT * FROM user_mfa WHERE user_id=?',id);
    if(!row){requireThat(!required,403,'Authenticator enrollment required for Google sign-in');return;}
    const step=matchStep(decryptSecret(row.secret,id),otp);
    requireThat(step!==null&&step>row.last_step,401,'Valid unused authenticator code required');
    requireThat(run('UPDATE user_mfa SET last_step=? WHERE user_id=? AND last_step<?',step,id,step).changes===1,401,'Authenticator code already used');
  };
  const enrollMfa=email=>atomic(()=>{
    const u=get('SELECT id,email FROM users WHERE email=?',clean(email,254).toLowerCase());requireThat(u,404,'Account not found');
    const secret=randomBytes(20),encoded=base32(secret);run('INSERT INTO user_mfa VALUES(?,?,-1) ON CONFLICT(user_id) DO UPDATE SET secret=excluded.secret,last_step=-1',u.id,encryptSecret(secret,u.id));run('DELETE FROM sessions WHERE user_id=?',u.id);
    return 'otpauth://totp/'+encodeURIComponent('NEXORA:'+u.email)+'?secret='+encoded+'&issuer=NEXORA&digits=6&period=30';
  });
  const linkGoogle=(email,subject)=>atomic(()=>{
    requireThat(typeof subject==='string'&&/^[0-9]{10,64}$/.test(subject),400,'Verified Google subject required');
    const u=get('SELECT id FROM users WHERE email=?',clean(email,254).toLowerCase());requireThat(u,404,'Account not found');
    run('INSERT INTO google_links VALUES(?,?)',subject,u.id);run('DELETE FROM sessions WHERE user_id=?',u.id);return {ok:true};
  });
  const googleLogin=(subject,otp)=>atomic(()=>{
    const u=get('SELECT user_id FROM google_links WHERE subject=?',subject);requireThat(u,403,'Google identity is not linked');
    checkMfa(u.user_id,otp,true);return issueSession(u.user_id);
  });
  const actor = token => {
    requireThat(typeof token==='string' && /^[a-f0-9]{64}$/.test(token),401,'Sign in required');
    const a=get('SELECT u.id,u.org,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?',digest(token),Date.now());
    requireThat(a,401,'Sign in required'); return a;
  };
  const resetPassword=(email,password)=>atomic(()=>{
    requireThat(typeof password==='string'&&password.length>=14&&password.length<=128,400,'Invalid password');
    const u=get('SELECT id FROM users WHERE email=?',clean(email,254).toLowerCase());requireThat(u,404,'Account not found');
    const salt=randomBytes(16).toString('hex');run('UPDATE users SET salt=?,hash=? WHERE id=?',salt,passwordHash(password,salt),u.id);run('DELETE FROM sessions WHERE user_id=?',u.id);return {ok:true};
  });
  const logout=token=>{ if(token) run('DELETE FROM sessions WHERE token_hash=?',digest(token)); };
  const addPatient=(a,b)=>atomic(()=>{
    allowed(a,['admin','clinician','nurse']); const id=randomUUID(), alias=clean(b.alias);
    requireThat(['human','pet'].includes(b.subject),400,'Invalid subject');
    run('INSERT INTO patients VALUES(?,?,?,?,?)',id,a.org,alias,b.subject,now()); audit(a,'patient.create',id); return {id};
  });
  const addBed=(a,b)=>atomic(()=>{allowed(a,['admin','operations']); const id=randomUUID();run('INSERT INTO beds VALUES(?,?,?)',id,a.org,clean(b.label));audit(a,'bed.create',id);return {id};});
  const admit=(a,b)=>atomic(()=>{
    allowed(a,ops); const p=patient(a,b.patientId);
    requireThat(p.subject==='human',400,'Human hospital beds only');
    requireThat(get('SELECT id FROM beds WHERE org=? AND id=?',a.org,b.bedId),404,'Bed not found');
    requireThat(!get('SELECT id FROM admissions WHERE org=? AND discharged_at IS NULL AND (bed_id=? OR patient_id=?)',a.org,b.bedId,p.id),409,'Bed or patient already admitted');
    const id=randomUUID();run('INSERT INTO admissions VALUES(?,?,?,?,?,NULL)',id,a.org,p.id,b.bedId,now());audit(a,'admission.create',id);return {id};
  });
  const discharge=(a,b)=>atomic(()=>{allowed(a,ops);const n=run('UPDATE admissions SET discharged_at=? WHERE org=? AND id=? AND discharged_at IS NULL',now(),a.org,b.id);requireThat(n.changes===1,404,'Active admission not found');audit(a,'admission.discharge',b.id);return {ok:true};});
  const transfer=(a,b)=>atomic(()=>{allowed(a,ops);const q=get('SELECT * FROM admissions WHERE org=? AND id=? AND discharged_at IS NULL',a.org,b.id);requireThat(q,404,'Active admission not found');requireThat(get('SELECT id FROM beds WHERE org=? AND id=?',a.org,b.bedId),404,'Bed not found');requireThat(!get('SELECT id FROM admissions WHERE org=? AND bed_id=? AND discharged_at IS NULL',a.org,b.bedId),409,'Bed occupied');run('UPDATE admissions SET bed_id=? WHERE org=? AND id=?',b.bedId,a.org,q.id);audit(a,'admission.transfer',q.id);return {ok:true};});
  const setConsent=(a,b)=>atomic(()=>{
    allowed(a,clinical);patient(a,b.patientId);requireThat(['remote_monitoring','data_exchange'].includes(b.purpose)&&typeof b.active==='boolean',400,'Invalid consent');
    run('INSERT INTO consent VALUES(?,?,?,?,?) ON CONFLICT(org,patient_id,purpose) DO UPDATE SET active=excluded.active,changed_at=excluded.changed_at',a.org,b.patientId,b.purpose,Number(b.active),now());
    audit(a,'consent.record.'+b.purpose,b.patientId);return {ok:true};
  });
  const addVital=(a,b)=>atomic(()=>{
    allowed(a,clinical);patient(a,b.patientId);
    requireThat(get('SELECT active FROM consent WHERE org=? AND patient_id=? AND purpose=?',a.org,b.patientId,'remote_monitoring')?.active===1,403,'Recorded monitoring consent required');
    const v=normalizeVital(b.type,b.value,b.unit), id=randomUUID();
    run('INSERT INTO vitals VALUES(?,?,?,?,?,?,?,?)',id,a.org,b.patientId,v.type,v.value,v.unit,now(),'manual_demo');
    audit(a,'vital.create',id);return {id,...v};
  });
  const addIncident=(a,b)=>atomic(()=>{
    allowed(a,ops);requireThat(['workplace','household','environment','emergency_drill'].includes(b.category),400,'Invalid category');
    const id=randomUUID(),t=now();run('INSERT INTO incidents VALUES(?,?,?,?,?,?,?)',id,a.org,b.category,clean(b.label),'recorded',t,t);
    audit(a,'incident.record',id);return {id,state:'recorded',dispatch:false};
  });
  const advanceIncident=(a,b)=>atomic(()=>{
    allowed(a,ops);const incident=get('SELECT state FROM incidents WHERE org=? AND id=?',a.org,b.id);
    requireThat(incident,404,'Incident not found');
    const next={recorded:'acknowledged',acknowledged:'closed'}[incident.state];
    requireThat(next&&b.state===next,409,'Invalid incident transition');
    run('UPDATE incidents SET state=?,changed_at=? WHERE org=? AND id=?',next,now(),a.org,b.id);audit(a,'incident.'+next,b.id);return {state:next,dispatch:false};
  });
  const saveStock=(a,b)=>atomic(()=>{
    allowed(a,['admin','pharmacist']);const sku=clean(b.sku),forecast=stockProjection(b.quantity,b.dailyUse,b.leadDays);
    const id=get('SELECT id FROM inventory WHERE org=? AND sku=?',a.org,sku)?.id||randomUUID();
    run('INSERT INTO inventory VALUES(?,?,?,?,?,?) ON CONFLICT(org,sku) DO UPDATE SET quantity=excluded.quantity,daily_use=excluded.daily_use,lead_days=excluded.lead_days',id,a.org,sku,b.quantity,b.dailyUse,b.leadDays);
    audit(a,'inventory.plan',id);return {id,...forecast};
  });
  const registerDevice=(a,b)=>atomic(()=>{
    allowed(a,['admin']);patient(a,b.patientId);
    let key;try{key=createPublicKey(clean(b.publicKey,4096));}catch{throw new HttpError(400,'Invalid public key');}
    requireThat(key.asymmetricKeyType==='ed25519',400,'Ed25519 public key required');
    const id=randomUUID();run('INSERT INTO devices VALUES(?,?,?,?,1)',id,a.org,b.patientId,key.export({type:'spki',format:'pem'}));audit(a,'device.register',id);return {id};
  });
  const disableDevice=(a,b)=>atomic(()=>{
    allowed(a,['admin']);const n=run('UPDATE devices SET enabled=0 WHERE org=? AND id=? AND enabled=1',a.org,b.id);requireThat(n.changes===1,404,'Active device not found');audit(a,'device.disable',b.id);return {ok:true};
  });
  const ingestDevice=(raw,timestamp,signature)=>atomic(()=>{
    requireThat(typeof raw==='string' && Buffer.byteLength(raw)<=32768 && typeof timestamp==='string' && /^\d{10}$/.test(timestamp) && Math.abs(Date.now()-Number(timestamp)*1000)<=300000,401,'Invalid or stale signed request');
    requireThat(typeof signature==='string' && /^[a-fA-F0-9]{128}$/.test(signature),401,'Invalid device signature');
    let b;try{b=JSON.parse(raw);}catch{throw new HttpError(400,'Invalid JSON');}
    requireThat(b&&typeof b==='object'&&!Array.isArray(b),400,'Invalid device event');
    const deviceId=clean(b.deviceId,100), eventId=clean(b.eventId,180);
    const d=get('SELECT * FROM devices WHERE id=? AND enabled=1',deviceId);
    requireThat(d&&verify(null,Buffer.from(timestamp+'.'+raw),createPublicKey(d.public_key),Buffer.from(signature,'hex')),401,'Invalid device signature');
    requireThat(get('SELECT active FROM consent WHERE org=? AND patient_id=? AND purpose=?',d.org,d.patient_id,'remote_monitoring')?.active===1,403,'Recorded monitoring consent required');
    if(get('SELECT 1 FROM device_events WHERE device_id=? AND event_id=?',d.id,eventId))return {accepted:0,duplicate:true};
    const observed=Date.parse(b.observedAt);
    requireThat(Number.isFinite(observed)&&observed<=Date.now()+300000&&observed>=Date.now()-7*86400000,400,'Invalid observation timestamp');
    requireThat(Array.isArray(b.readings)&&b.readings.length>0&&b.readings.length<=20,400,'Invalid reading batch');
    const values=b.readings.map(v=>normalizeVital(v?.type,v?.value,v?.unit));
    requireThat(new Set(values.map(v=>v.type)).size===values.length,400,'Duplicate reading types');
    run('INSERT INTO device_events VALUES(?,?,?)',d.id,eventId,now());
    for(const v of values)run('INSERT INTO vitals VALUES(?,?,?,?,?,?,?,?)',randomUUID(),d.org,d.patient_id,v.type,v.value,v.unit,new Date(observed).toISOString(),'signed_demo');
    audit({org:d.org,id:'device:'+d.id},'device.ingest',eventId);
    return {accepted:values.length,duplicate:false};
  });
  const exportFhir=(a,b)=>atomic(()=>{
    allowed(a,['admin','clinician']);const p=patient(a,b.patientId);
    requireThat(p.subject==='human',400,'Human FHIR preview only');
    requireThat(get('SELECT active FROM consent WHERE org=? AND patient_id=? AND purpose=?',a.org,p.id,'data_exchange')?.active===1,403,'Recorded data exchange consent required');
    const codes={heart_rate:'8867-4',spo2:'2708-6',glucose:'2339-0',temperature:'8310-5',blood_pressure_systolic:'8480-6',blood_pressure_diastolic:'8462-4'};
    const units={bpm:'/min','%':'%', 'mg/dL':'mg/dL', C:'Cel', mmHg:'mm[Hg]'};
    const entries=[{resource:{resourceType:'Patient',id:p.id,name:[{text:p.alias}]}}];
    const rows=all('SELECT * FROM vitals WHERE org=? AND patient_id=? ORDER BY observed_at DESC LIMIT 1001',a.org,p.id);
    requireThat(rows.length<=1000,409,'Export exceeds preview limit; use a paginated migration');
    for(const v of rows)entries.push({resource:{resourceType:'Observation',id:v.id,status:'preliminary',code:{coding:[{system:'http://loinc.org',code:codes[v.type]}],text:v.type},subject:{reference:'Patient/'+p.id},effectiveDateTime:v.observed_at,valueQuantity:{value:v.value,unit:v.unit,system:'http://unitsofmeasure.org',code:units[v.unit]}}});
    audit(a,'fhir.preview.export',p.id);return {resourceType:'Bundle',type:'collection',entry:entries};
  });
  const importFixture=(a,b)=>atomic(()=>{
    allowed(a,['admin']);
    requireThat(b?.schema==='nexora.synthetic.v1'&&b.synthetic===true&&typeof b.dryRun==='boolean',400,'Explicit synthetic fixture and dryRun flag required');
    requireThat(Array.isArray(b.patients)&&Array.isArray(b.beds)&&b.patients.length+b.beds.length<=200,400,'Fixture must contain up to 200 rows');
    const counts={created:0,unchanged:0};
    const entries=[...b.patients.map(x=>({kind:'patient',x})),...b.beds.map(x=>({kind:'bed',x}))];
    const seen=new Set(), bedLabels=new Set();
    for(const {kind,x} of entries){
      requireThat(x&&typeof x==='object'&&!Array.isArray(x),400,'Invalid fixture row');
      const fields=kind==='patient'?['sourceId','alias','subject']:['sourceId','label'];
      requireThat(Object.keys(x).every(k=>fields.includes(k)),400,'Unexpected fixture field');
      const sourceId=clean(x.sourceId,100), key=kind+':'+sourceId;
      requireThat(sourceId.startsWith('demo-')&&!seen.has(key),400,'Synthetic source IDs must be unique and start with demo-');seen.add(key);
      const label=clean(kind==='patient'?x.alias:x.label);
      requireThat(label.startsWith('DEMO-'),400,'Synthetic labels must start with DEMO-');
      if(kind==='patient')requireThat(['human','pet'].includes(x.subject),400,'Invalid subject');
      else {requireThat(!bedLabels.has(label),409,'Duplicate bed label');bedLabels.add(label);}
      const fingerprint=digest(JSON.stringify([kind,sourceId,label,kind==='patient'?x.subject:null]));
      const existing=get('SELECT * FROM migration_ids WHERE org=? AND kind=? AND source_id=?',a.org,kind,sourceId);
      if(existing){requireThat(existing.fingerprint===fingerprint,409,'Changed source row; manual reconciliation required');counts.unchanged++;continue;}
      if(kind==='bed')requireThat(!get('SELECT id FROM beds WHERE org=? AND label=?',a.org,label),409,'Bed label already exists');
      counts.created++;
      if(!b.dryRun){
        const id=randomUUID();
        if(kind==='patient')run('INSERT INTO patients VALUES(?,?,?,?,?)',id,a.org,label,x.subject,now());
        else run('INSERT INTO beds VALUES(?,?,?)',id,a.org,label);
        run('INSERT INTO migration_ids VALUES(?,?,?,?,?)',a.org,kind,sourceId,id,fingerprint);
        audit(a,'fixture.import.'+kind,id);
      }
    }
    return {...counts,dryRun:b.dryRun};
  });
  const createQueue=(a,b)=>atomic(()=>{
    allowed(a,ops);const p=patient(a,b.patientId);requireThat(p.subject==='human',400,'Human OPD queue only');
    const department=clean(b.department,80);
    requireThat(!get("SELECT id FROM queue_tickets WHERE org=? AND patient_id=? AND department=? AND state IN ('waiting','in_service')",a.org,p.id,department),409,'Active ticket already exists');
    const id=randomUUID();run("INSERT INTO queue_tickets VALUES(?,?,?,?,'waiting',?,NULL,NULL)",id,a.org,p.id,department,now());audit(a,'queue.create',id);return {id};
  });
  const advanceQueue=(a,b)=>atomic(()=>{
    allowed(a,ops);const q=get('SELECT * FROM queue_tickets WHERE org=? AND id=?',a.org,b.id);
    requireThat(q,404,'Ticket not found');
    const next={waiting:'in_service',in_service:'completed'}[q.state];
    requireThat(next&&b.state===next,409,'Invalid ticket transition');
    if(next==='in_service')run('UPDATE queue_tickets SET state=?,started_at=? WHERE org=? AND id=?',next,now(),a.org,q.id);
    else run('UPDATE queue_tickets SET state=?,completed_at=? WHERE org=? AND id=?',next,now(),a.org,q.id);
    audit(a,'queue.'+next,q.id);return {state:next};
  });
  const queueMetrics=a=>{
    allowed(a,ops);
    const rows=all("SELECT department,state,created_at,started_at FROM queue_tickets WHERE org=? AND (state IN ('waiting','in_service') OR started_at>=?)",a.org,new Date(Date.now()-86400000).toISOString());
    const groups=new Map();
    for(const q of rows){
      const g=groups.get(q.department)||{department:q.department,waiting:0,inService:0,waitSamples:[]};
      if(q.state==='waiting')g.waiting++;
      if(q.state==='in_service')g.inService++;
      if(q.started_at&&Date.parse(q.started_at)>=Date.now()-86400000)g.waitSamples.push(Math.max(0,(Date.parse(q.started_at)-Date.parse(q.created_at))/60000));
      groups.set(q.department,g);
    }
    return [...groups.values()].map(g=>{const a=g.waitSamples.sort((a,b)=>a-b),mid=Math.floor(a.length/2);return {department:g.department,waiting:g.waiting,inService:g.inService,completedWaitSamples:a.length,medianWaitMinutes:a.length?Math.round((a.length%2?a[mid]:(a[mid-1]+a[mid])/2)*10)/10:null};});
  };
  const snapshot=a=>{
    requireThat(a,401,'Sign in required');
    return {
      patients: clinical.includes(a.role)||ops.includes(a.role)?all('SELECT id,alias,subject FROM patients WHERE org=? ORDER BY created_at DESC LIMIT 200',a.org):[],
      beds:ops.includes(a.role)||clinical.includes(a.role)?all('SELECT b.id,b.label,a.id AS admission_id FROM beds b LEFT JOIN admissions a ON b.org=a.org AND b.id=a.bed_id AND a.discharged_at IS NULL WHERE b.org=? ORDER BY b.label LIMIT 200',a.org):[],
      vitals:clinical.includes(a.role)?all('SELECT id,patient_id,type,value,unit,observed_at,source FROM vitals WHERE org=? ORDER BY observed_at DESC LIMIT 100',a.org):[],
      incidents:ops.includes(a.role)?all('SELECT id,category,label,state FROM incidents WHERE org=? ORDER BY created_at DESC LIMIT 100',a.org):[],
      inventory:['admin','pharmacist'].includes(a.role)?all('SELECT sku,quantity,daily_use,lead_days FROM inventory WHERE org=? ORDER BY sku LIMIT 200',a.org).map(x=>({...x,...stockProjection(x.quantity,x.daily_use,x.lead_days)})):[],
      queue:ops.includes(a.role)?all('SELECT id,patient_id,department,state,created_at,started_at,completed_at FROM queue_tickets WHERE org=? ORDER BY created_at DESC LIMIT 200',a.org):[],
      queueMetrics:ops.includes(a.role)?queueMetrics(a):[],
      devices:a.role==='admin'?all('SELECT id,patient_id,enabled FROM devices WHERE org=? ORDER BY id LIMIT 200',a.org):[],
      audit:a.role==='admin'?all('SELECT seq,action,target,at,previous,hash FROM audit WHERE org=? ORDER BY seq DESC LIMIT 100',a.org):[]
    };
  };
  const verifyAudit=a=>{allowed(a,['admin']);let previous='genesis';for(const e of all('SELECT * FROM audit WHERE org=? ORDER BY seq',a.org)){if(e.previous!==previous||e.hash!==digest(JSON.stringify([e.org,e.actor,e.action,e.target,e.at,e.previous])))return false;previous=e.hash;}return true;};
  return {db,audit,transfer,createUser,verifyPassword,issueSession,login,actor,logout,resetPassword,enrollMfa,linkGoogle,googleLogin,addPatient,addBed,admit,discharge,setConsent,addVital,addIncident,advanceIncident,saveStock,registerDevice,disableDevice,ingestDevice,exportFhir,importFixture,createQueue,advanceQueue,snapshot,verifyAudit};
}
