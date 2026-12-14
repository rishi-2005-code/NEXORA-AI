import {randomUUID} from 'node:crypto';
import {requireThat,clean} from './core.mjs';
const now=()=>new Date().toISOString(), day=86400000;
const role=(a,roles)=>requireThat(a&&roles.includes(a.role),403,'Permission denied');
const num=(v,min,max)=>{requireThat(typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max,400,'Invalid numeric value');return v;};
const demo=v=>{requireThat(typeof v==='string'&&/^DEMO-[A-Za-z0-9_-]{1,80}$/.test(v),400,'Use DEMO-prefixed identifiers');return v;};
const date=v=>{requireThat(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v,400,'Invalid date');return v;};
const ops=['admin','operations'],clinical=['admin','clinician','nurse'],pharmacy=['admin','pharmacist'];
export function equipmentTrend(samples){
 requireThat(Array.isArray(samples)&&samples.length>=6&&samples.length<=200,400,'Supply 6–200 ordered readings');
 const x=samples.map(v=>num(v,0,1e6)),baseline=x.slice(0,Math.floor(x.length/2)),recent=x.slice(-3);
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length,m=mean(baseline),sd=Math.sqrt(mean(baseline.map(v=>(v-m)**2))),last=mean(recent),change=m===0?null:(last-m)/m;
 return {baselineMean:m,recentMean:last,standardDeviation:sd,relativeChange:change,inspectionFlag:change!==null&&change>0.25&&last>m+3*sd,method:'illustrative relative change and 3-sigma screen; no remaining-life estimate or equipment control'};
}
export function advancedOperations(store){
 const db=store.db;
 db.exec(`CREATE TABLE IF NOT EXISTS advanced_records(id TEXT PRIMARY KEY,org TEXT NOT NULL,owner TEXT NOT NULL,kind TEXT NOT NULL,ref TEXT NOT NULL,data TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(org,kind,ref));`);
 const get=(s,...a)=>db.prepare(s).get(...a),all=(s,...a)=>db.prepare(s).all(...a),run=(s,...a)=>db.prepare(s).run(...a);
 const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}};
 const policies={equipment:ops,pharmacy_batch:pharmacy,exposure:ops,occupational:ops,emergency_drill:ops,organization:['admin'],wearable:clinical};
 const rows=(a,kind)=>all('SELECT id,ref,data,created_at FROM advanced_records WHERE org=? AND kind=? ORDER BY created_at DESC,id DESC LIMIT 100',a.org,kind).map(r=>({...r,data:JSON.parse(r.data)}));
 function patient(a,id){const p=get('SELECT id,subject FROM patients WHERE org=? AND id=?',a.org,id);requireThat(p,404,'Patient not found');return p;}
 function save(a,b){requireThat(b?.synthetic===true&&Object.hasOwn(policies,b.kind),400,'Synthetic records only');role(a,policies[b.kind]);const ref=demo(b.ref),x=b.data;requireThat(x&&typeof x==='object'&&!Array.isArray(x),400,'Invalid data');let data;
  switch(b.kind){
   case 'equipment':data={asset:demo(x.asset),metric:clean(x.metric,40),unit:clean(x.unit,20),analysis:equipmentTrend(x.samples),samples:x.samples};break;
   case 'pharmacy_batch':data={sku:demo(x.sku),batch:demo(x.batch),expiry:date(x.expiry),quantity:num(x.quantity,0,1e6),dailyUse:num(x.dailyUse,0,1e6),recall:x.recall===true};requireThat(Number.isInteger(data.quantity),400,'Quantity must be integer');break;
   case 'exposure':data={site:demo(x.site),date:date(x.date),pm25:num(x.pm25,0,5000),temperatureC:num(x.temperatureC,-50,70),humidity:num(x.humidity,0,100),subject:['human','pet','environment'].includes(x.subject)?x.subject:'environment'};break;
   case 'occupational':data={site:demo(x.site),worker:demo(x.worker),date:date(x.date),category:clean(x.category,80),status:'recorded_for_review'};break;
   case 'emergency_drill':data={site:demo(x.site),state:'pending',channels:['email','sms','push'],simulation:true,dueAt:new Date(Date.now()+60000).toISOString(),events:[{state:'pending',at:now()}]};break;
   case 'organization':requireThat(['personal','family','veterinary','enterprise','industrial','government'].includes(x.edition),400,'Invalid edition');data={name:demo(x.name),edition:x.edition,branch:demo(x.branch),billing:'not_enabled'};break;
   case 'wearable':{patient(a,x.patientId);requireThat(get("SELECT active FROM consent WHERE org=? AND patient_id=? AND purpose='remote_monitoring'",a.org,x.patientId)?.active===1,403,'Monitoring consent required');requireThat(['healthkit_fixture','health_connect_fixture','ble_fixture','esp32_fixture'].includes(x.source),400,'Unsupported fixture source');data={patientId:x.patientId,source:x.source,observedAt:date(x.date),quality:num(x.quality,0,1),samples:num(x.samples,0,100000),status:'synthetic_provenance_only'};break;}
  }
  return atomic(()=>{const old=get('SELECT id FROM advanced_records WHERE org=? AND kind=? AND ref=?',a.org,b.kind,ref);requireThat(!old,409,'Duplicate reference');const id=randomUUID();run('INSERT INTO advanced_records VALUES(?,?,?,?,?,?,?)',id,a.org,a.id,b.kind,ref,JSON.stringify(data),now());store.audit(a,'advanced.'+b.kind,id);return {id,data};});
 }
 function drill(a,b){role(a,ops);return atomic(()=>{const row=get("SELECT * FROM advanced_records WHERE org=? AND kind='emergency_drill' AND id=?",a.org,b.id);requireThat(row,404,'Drill not found');const d=JSON.parse(row.data);const transitions={pending:['cancelled','acknowledged','escalated'],escalated:['acknowledged','cancelled'],acknowledged:['closed']};requireThat(transitions[d.state]?.includes(b.state),409,'Invalid drill transition');if(b.state==='escalated')requireThat(Date.now()>=Date.parse(d.dueAt),409,'Escalation window not reached');d.state=b.state;d.events.push({state:b.state,at:now()});run('UPDATE advanced_records SET data=? WHERE org=? AND id=?',JSON.stringify(d),a.org,row.id);store.audit(a,'drill.'+b.state,row.id);return {state:d.state,dispatch:false,notificationsSent:false};});}
 function dashboard(a){role(a,ops);const count=(sql,...args)=>Number(get(sql,...args).n);const beds=count('SELECT COUNT(*) AS n FROM beds WHERE org=?',a.org),occupied=count('SELECT COUNT(*) AS n FROM admissions WHERE org=? AND discharged_at IS NULL',a.org),waiting=count("SELECT COUNT(*) AS n FROM queue_tickets WHERE org=? AND state='waiting'",a.org);return {beds,occupied,occupancy:beds?occupied/beds:null,waiting,equipmentFlags:rows(a,'equipment').filter(x=>x.data.analysis.inspectionFlag).length,openDrills:rows(a,'emergency_drill').filter(x=>['pending','escalated','acknowledged'].includes(x.data.state)).length,limitedRecentRecords:100};}
 function timeline(a,b){role(a,clinical);patient(a,b.patientId);requireThat(get("SELECT active FROM consent WHERE org=? AND patient_id=? AND purpose='remote_monitoring'",a.org,b.patientId)?.active===1,403,'Monitoring consent required');const readings=all('SELECT type,value,unit,observed_at,source FROM vitals WHERE org=? AND patient_id=? ORDER BY observed_at DESC LIMIT 200',a.org,b.patientId);return {readings,method:'historical visualization only; no clinical prediction'};}
 function recallBatch(a,b){role(a,pharmacy);return atomic(()=>{const row=get("SELECT * FROM advanced_records WHERE org=? AND kind='pharmacy_batch' AND id=?",a.org,b.id);requireThat(row,404,'Batch not found');const d=JSON.parse(row.data);requireThat(!d.recall,409,'Batch already held');d.recall=true;d.recallReason=clean(b.reason,300);d.recalledAt=now();run('UPDATE advanced_records SET data=? WHERE org=? AND id=?',JSON.stringify(d),a.org,row.id);store.audit(a,'pharmacy.batch.recall',row.id);return {hold:true};});}
 function list(a,b){requireThat(Object.hasOwn(policies,b.kind),400,'Unknown record category');role(a,policies[b.kind]);const out=rows(a,b.kind);if(b.kind==='pharmacy_batch')return out.map(x=>{const d=x.data;return {...x,planning:{daysUntilExpiry:Math.floor((Date.parse(d.expiry)-Date.now())/day),daysOfStock:d.dailyUse?d.quantity/d.dailyUse:null,hold:d.recall||Date.parse(d.expiry)<=Date.now()}};});return out;}
 return {save,drill,dashboard,timeline,list,recallBatch};
}
