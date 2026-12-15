import {requireThat} from './core.mjs';
import {demoId} from './industrial-engine.mjs';
const kinds=Object.freeze(['care_navigation','accessibility','medicine_donation','equipment_sharing','waste_review','worker_support','disaster_preparedness']);
const districts=Object.freeze(['DEMO-NORTH','DEMO-SOUTH','DEMO-EAST','DEMO-WEST']);
const staff=a=>['admin','operations'].includes(a?.role);
const check=(v,m)=>requireThat(v,400,m);
const authorize=(a,b)=>{requireThat(a?.id&&a?.org&&(staff(a)||a.role==='member'),403,'Authorized community account required');check(b?.synthetic===true&&b.consent===true,'Explicit fictional consent required');};
export function createImpactOperations(store,{clock=()=>new Date()}={}){
 const db=store.db;
 db.exec(`CREATE TABLE IF NOT EXISTS impact_requests(org TEXT NOT NULL,ref TEXT NOT NULL,owner TEXT NOT NULL,kind TEXT NOT NULL,district TEXT NOT NULL,state TEXT NOT NULL,version INTEGER NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,reviewer TEXT,PRIMARY KEY(org,ref));
 CREATE INDEX IF NOT EXISTS impact_owner ON impact_requests(org,owner,created_at);
 CREATE INDEX IF NOT EXISTS impact_state ON impact_requests(org,state,created_at);`);
 const get=(sql,...v)=>db.prepare(sql).get(...v),all=(sql,...v)=>db.prepare(sql).all(...v),run=(sql,...v)=>db.prepare(sql).run(...v);
 const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}};
 const find=(a,ref)=>get('SELECT * FROM impact_requests WHERE org=? AND ref=?',a.org,ref);
 const publicRow=r=>({ref:r.ref,kind:r.kind,district:r.district,state:r.state,version:r.version,updatedAt:r.updated_at});
 const stamp=()=>clock().toISOString();
 function create(a,b){authorize(a,b);check(demoId(b.ref)&&kinds.includes(b.kind)&&districts.includes(b.district),'Invalid fictional request');
  return atomic(()=>{const old=find(a,b.ref);if(old){requireThat(old.owner===a.id&&old.kind===b.kind&&old.district===b.district,409,'Conflicting reference');return {...publicRow(old),duplicate:true};}
  const t=stamp();run("INSERT INTO impact_requests VALUES(?,?,?,?,?,'submitted',1,?,?,NULL)",a.org,b.ref,a.id,b.kind,b.district,t,t);store.audit(a,'impact.submitted',b.ref);return {...publicRow(find(a,b.ref)),duplicate:false};});}
 function transition(a,b){authorize(a,b);check(demoId(b.ref)&&Number.isSafeInteger(b.version)&&b.version>=1,'Reference and expected version required');
  return atomic(()=>{const old=find(a,b.ref);requireThat(old&&(staff(a)||old.owner===a.id),404,'Request not found');requireThat(old.version===b.version,409,'Stale request; refresh');
   const withdraw=b.state==='withdrawn'&&old.owner===a.id&&['submitted','reviewed'].includes(old.state);
   const review=b.state==='reviewed'&&old.state==='submitted'&&staff(a)&&old.owner!==a.id;
   const complete=b.state==='closed'&&old.state==='reviewed'&&staff(a)&&old.owner!==a.id&&old.reviewer!==a.id;
   requireThat(withdraw||review||complete,403,'Transition requires owner withdrawal or independent staff review');
   const changed=run('UPDATE impact_requests SET state=?,version=?,updated_at=?,reviewer=? WHERE org=? AND ref=? AND version=?',b.state,old.version+1,stamp(),review?a.id:old.reviewer,a.org,b.ref,old.version);
   requireThat(changed.changes===1,409,'Concurrent change');store.audit(a,'impact.'+b.state,b.ref);return publicRow(find(a,b.ref));});}
 function list(a,b){authorize(a,b);const limit=b.limit??50;check(Number.isSafeInteger(limit)&&limit>=1&&limit<=100,'Invalid limit');
  const rows=staff(a)?all('SELECT * FROM impact_requests WHERE org=? ORDER BY updated_at DESC,ref LIMIT ?',a.org,limit):all('SELECT * FROM impact_requests WHERE org=? AND owner=? ORDER BY updated_at DESC,ref LIMIT ?',a.org,a.id,limit);return {items:rows.map(publicRow),dispatch:false};}
 function aggregate(a,b){authorize(a,b);requireThat(staff(a),403,'Staff required');
  // Count distinct contributors, not merely requests. No small-cell or total disclosure.
  const rows=all("SELECT kind,COUNT(DISTINCT owner) AS contributors FROM impact_requests WHERE org=? AND state<>'withdrawn' GROUP BY kind ORDER BY kind",a.org);
  return {groups:rows.filter(r=>Number(r.contributors)>=5).map(r=>({kind:r.kind,contributors:Number(r.contributors)})),minimumContributors:5,synthetic:true,privacyNote:'Threshold suppression only; not a formal anonymization guarantee'};}
 return {create,transition,list,aggregate};
}
