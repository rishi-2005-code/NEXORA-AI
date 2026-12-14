import { DatabaseSync } from 'node:sqlite';
import { randomUUID, randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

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
const roles = ['admin','clinician','operations','nurse','pharmacist'];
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
export function openStore(path = ':memory:') {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, org TEXT NOT NULL, email TEXT UNIQUE NOT NULL, role TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL);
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
  const login = (email,password) => {
    requireThat(typeof email==='string' && email.length<=254 && typeof password==='string' && password.length<=128,401,'Invalid credentials');
    const u=get('SELECT * FROM users WHERE email=?',email.trim().toLowerCase());
    const actual=Buffer.from(passwordHash(password,u?.salt || '00000000000000000000000000000000'),'hex');
    const expected=Buffer.from(u?.hash || '00'.repeat(64),'hex');
    requireThat(timingSafeEqual(actual,expected) && u,401,'Invalid credentials');
    const token=randomBytes(32).toString('hex');
    run('DELETE FROM sessions WHERE expires<=?',Date.now());
    run('INSERT INTO sessions VALUES(?,?,?)',digest(token),u.id,Date.now()+8*3600*1000);
    return token;
  };
  const actor = token => {
    requireThat(typeof token==='string' && /^[a-f0-9]{64}$/.test(token),401,'Sign in required');
    const a=get('SELECT u.id,u.org,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?',digest(token),Date.now());
    requireThat(a,401,'Sign in required'); return a;
  };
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
  const snapshot=a=>{
    requireThat(a,401,'Sign in required');
    return {
      patients: clinical.includes(a.role)||ops.includes(a.role)?all('SELECT id,alias,subject FROM patients WHERE org=? ORDER BY created_at DESC LIMIT 200',a.org):[],
      beds:ops.includes(a.role)||clinical.includes(a.role)?all('SELECT b.id,b.label,a.id AS admission_id FROM beds b LEFT JOIN admissions a ON b.org=a.org AND b.id=a.bed_id AND a.discharged_at IS NULL WHERE b.org=? ORDER BY b.label LIMIT 200',a.org):[],
      vitals:clinical.includes(a.role)?all('SELECT id,patient_id,type,value,unit,observed_at,source FROM vitals WHERE org=? ORDER BY observed_at DESC LIMIT 100',a.org):[],
      incidents:ops.includes(a.role)?all('SELECT id,category,label,state FROM incidents WHERE org=? ORDER BY created_at DESC LIMIT 100',a.org):[],
      inventory:['admin','pharmacist'].includes(a.role)?all('SELECT sku,quantity,daily_use,lead_days FROM inventory WHERE org=? ORDER BY sku LIMIT 200',a.org).map(x=>({...x,...stockProjection(x.quantity,x.daily_use,x.lead_days)})):[],
      audit:a.role==='admin'?all('SELECT seq,action,target,at,previous,hash FROM audit WHERE org=? ORDER BY seq DESC LIMIT 100',a.org):[]
    };
  };
  const verifyAudit=a=>{allowed(a,['admin']);let previous='genesis';for(const e of all('SELECT * FROM audit WHERE org=? ORDER BY seq',a.org)){if(e.previous!==previous||e.hash!==digest(JSON.stringify([e.org,e.actor,e.action,e.target,e.at,e.previous])))return false;previous=e.hash;}return true;};
  return {db,createUser,login,actor,logout,addPatient,addBed,admit,discharge,setConsent,addVital,addIncident,advanceIncident,saveStock,snapshot,verifyAudit};
}
