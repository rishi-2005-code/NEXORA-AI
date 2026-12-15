import {createHash,createPublicKey,verify} from 'node:crypto';
import {requireThat} from './core.mjs';
import {authorizeIndustrial,demoId} from './industrial-engine.mjs';
const bounds={power_kw:[0,100000,'kW'],temperature_c:[-150,150,'C'],vibration_mm_s:[0,1000,'mm/s'],humidity_pct:[0,100,'%'],voltage_v:[0,100000,'V']};
const digest=x=>createHash('sha256').update(x).digest('hex');
const time=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,19)===x.slice(0,19);
export function normalizeTelemetry(packet){
 requireThat(packet&&demoId(packet.eventId)&&demoId(packet.asset)&&time(packet.observedAt)&&Object.hasOwn(bounds,packet.metric),400,'Invalid fictional telemetry envelope');
 const [min,max,unit]=bounds[packet.metric];
 requireThat(typeof packet.value==='number'&&Number.isFinite(packet.value)&&packet.value>=min&&packet.value<=max&&packet.unit===unit,400,'Invalid metric or unit');
 return {eventId:packet.eventId,asset:packet.asset,observedAt:new Date(packet.observedAt).toISOString(),metric:packet.metric,value:packet.value,unit};
}
export function createIndustrialTelemetry(store){
 const db=store.db;
 db.exec(`CREATE TABLE IF NOT EXISTS industrial_telemetry(org TEXT NOT NULL,event_id TEXT NOT NULL,asset TEXT NOT NULL,observed_at TEXT NOT NULL,metric TEXT NOT NULL,value REAL NOT NULL,unit TEXT NOT NULL,source TEXT NOT NULL,fingerprint TEXT NOT NULL,PRIMARY KEY(org,event_id));
 CREATE INDEX IF NOT EXISTS industrial_telemetry_recent ON industrial_telemetry(org,observed_at);
 CREATE TABLE IF NOT EXISTS industrial_gateway_keys(org TEXT NOT NULL,device TEXT NOT NULL,public_key TEXT NOT NULL,enabled INTEGER NOT NULL,PRIMARY KEY(org,device));
 CREATE TABLE IF NOT EXISTS industrial_review_queue(org TEXT NOT NULL,ref TEXT NOT NULL,kind TEXT NOT NULL,state TEXT NOT NULL,creator TEXT NOT NULL,reviewer TEXT,PRIMARY KEY(org,ref));`);
 const get=(sql,...args)=>db.prepare(sql).get(...args),all=(sql,...args)=>db.prepare(sql).all(...args),run=(sql,...args)=>db.prepare(sql).run(...args);
 const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const x=fn();db.exec('COMMIT');return x;}catch(e){db.exec('ROLLBACK');throw e;}};
 function register(a,b){authorizeIndustrial(a,b);requireThat(a.role==='admin'&&demoId(b.device)&&typeof b.publicKey==='string'&&b.publicKey.length<1024,400,'Admin and fictional Ed25519 key required');
  let key;try{key=createPublicKey(b.publicKey);}catch{requireThat(false,400,'Invalid public key');}
  requireThat(key.asymmetricKeyType==='ed25519',400,'Ed25519 key required');
  return atomic(()=>{requireThat(!get('SELECT device FROM industrial_gateway_keys WHERE org=? AND device=?',a.org,b.device),409,'Device already registered');run('INSERT INTO industrial_gateway_keys VALUES(?,?,?,1)',a.org,b.device,key.export({type:'spki',format:'pem'}));store.audit(a,'industrial.gateway.register',b.device);return {device:b.device,enabled:true};});
 }
 function revoke(a,b){authorizeIndustrial(a,b);requireThat(a.role==='admin',403,'Administrator required');requireThat(demoId(b.device),400,'Invalid device');return atomic(()=>{const r=run('UPDATE industrial_gateway_keys SET enabled=0 WHERE org=? AND device=?',a.org,b.device);requireThat(r.changes===1,404,'Device not found');store.audit(a,'industrial.gateway.revoke',b.device);return {enabled:false};});}
 function ingest(a,b,{now=Date.now()}={}){
  authorizeIndustrial(a,b);let packets,source='manual_fixture';
  if(b.device!==undefined){
   requireThat(demoId(b.device)&&typeof b.raw==='string'&&b.raw.length<=24000&&typeof b.signature==='string'&&/^[a-f0-9]{128}$/i.test(b.signature)&&Number.isSafeInteger(b.timestamp)&&Math.abs(now-b.timestamp)<=300000,400,'Invalid signed fixture envelope');
   const row=get('SELECT public_key,enabled FROM industrial_gateway_keys WHERE org=? AND device=?',a.org,b.device);
   requireThat(row?.enabled===1&&verify(null,Buffer.from(b.timestamp+'.'+b.raw),createPublicKey(row.public_key),Buffer.from(b.signature,'hex')),403,'Unrecognized or revoked gateway signature');
   let payload;try{payload=JSON.parse(b.raw);}catch{requireThat(false,400,'Invalid signed JSON');}
   requireThat(payload?.synthetic===true&&payload.device===b.device&&payload.org===a.org&&['mqtt','opcua','modbus','edge'].includes(payload.protocol),400,'Signed envelope scope mismatch');
   packets=payload.packets;source=payload.protocol+'_fixture';
  }else packets=b.packets;
  requireThat(Array.isArray(packets)&&packets.length>=1&&packets.length<=100,400,'Expected 1–100 fictional packets');
  const normalized=packets.map(normalizeTelemetry);
  return atomic(()=>{
   let accepted=0,duplicates=0;const count=Number(get('SELECT COUNT(*) AS n FROM industrial_telemetry WHERE org=?',a.org).n);
   for(const p of normalized){
    const hash=digest(JSON.stringify([p,source,b.device??null])),old=get('SELECT fingerprint FROM industrial_telemetry WHERE org=? AND event_id=?',a.org,p.eventId);
    if(old){requireThat(old.fingerprint===hash,409,'Conflicting replay');duplicates++;continue;}
    requireThat(count+accepted<10000,409,'Fictional telemetry capacity reached');
    run('INSERT INTO industrial_telemetry VALUES(?,?,?,?,?,?,?,?,?)',a.org,p.eventId,p.asset,p.observedAt,p.metric,p.value,p.unit,source,hash);accepted++;
   }
   if(accepted)store.audit(a,'industrial.telemetry.ingest',normalized[0].eventId);
   return {accepted,duplicates,source,control:false};
  });
 }
 function snapshot(a,b){authorizeIndustrial(a,b);const rows=all('SELECT event_id,asset,observed_at,metric,value,unit,source FROM industrial_telemetry WHERE org=? ORDER BY observed_at DESC,event_id LIMIT 200',a.org);
  const latest=new Map();for(const r of rows){const key=r.asset+'|'+r.metric;if(!latest.has(key))latest.set(key,r);}
  return {events:rows,latest:[...latest.values()],bounded:true,control:false};
 }
 function enqueue(a,b){authorizeIndustrial(a,b);requireThat(demoId(b.ref)&&['maintenance','coldchain','safety','energy'].includes(b.kind),400,'Invalid review request');return atomic(()=>{requireThat(!get('SELECT ref FROM industrial_review_queue WHERE org=? AND ref=?',a.org,b.ref),409,'Duplicate review reference');run("INSERT INTO industrial_review_queue VALUES(?,?,?,'pending',?,NULL)",a.org,b.ref,b.kind,a.id);store.audit(a,'industrial.review.request',b.ref);return {ref:b.ref,state:'pending'};});}
 function review(a,b){authorizeIndustrial(a,b);requireThat(a.role==='admin'&&demoId(b.ref),403,'Administrator review required');return atomic(()=>{const row=get('SELECT * FROM industrial_review_queue WHERE org=? AND ref=?',a.org,b.ref);requireThat(row,404,'Review not found');requireThat(row.creator!==a.id&&row.state==='pending',409,'Independent pending review required');run("UPDATE industrial_review_queue SET state='reviewed',reviewer=? WHERE org=? AND ref=?",a.id,a.org,b.ref);store.audit(a,'industrial.review.complete',b.ref);return {ref:b.ref,state:'reviewed',control:false};});}
 function queue(a,b){authorizeIndustrial(a,b);return {items:all('SELECT ref,kind,state FROM industrial_review_queue WHERE org=? ORDER BY ref LIMIT 100',a.org)};}
 return {register,revoke,ingest,snapshot,enqueue,review,queue};
}
