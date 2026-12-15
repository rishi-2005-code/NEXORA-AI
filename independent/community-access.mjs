import {randomUUID} from 'node:crypto';
import {requireThat} from './core.mjs';
export const categories=['affordable_care','medicine_access','transport_barrier','language_support','sign_language_interpreter','disability_access','caregiver_support'];
export const guidance=['check_public_scheme','contact_primary_care','contact_pharmacy','ask_about_accessibility','ask_about_transport','ask_about_language_support','ask_about_sign_language_interpreter','ask_about_caregiver_services'];
export function communityAccess(store,{clock=()=>new Date()}={}){
 const db=store.db;
 db.exec(`CREATE TABLE IF NOT EXISTS community_requests(id TEXT PRIMARY KEY,org TEXT NOT NULL,owner TEXT NOT NULL REFERENCES users(id),category TEXT NOT NULL,state TEXT NOT NULL,guidance TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,version INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS community_owner ON community_requests(owner,created_at);
 CREATE INDEX IF NOT EXISTS community_org_state ON community_requests(org,state,created_at);`);
 const get=(s,...p)=>db.prepare(s).get(...p),all=(s,...p)=>db.prepare(s).all(...p),run=(s,...p)=>db.prepare(s).run(...p);
 const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const out=fn();db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}};
 const now=()=>clock().toISOString();
 const member=a=>requireThat(a?.id&&a.role==='member',403,'Member account required');
 const staff=a=>requireThat(a?.id&&['admin','operations'].includes(a.role),403,'Authorized navigator required');
 const shape=r=>({id:r.id,category:r.category,state:r.state,guidance:r.guidance,created_at:r.created_at,updated_at:r.updated_at,version:r.version});
 const mine=(a,b)=>{const r=get('SELECT * FROM community_requests WHERE org=? AND owner=? AND id=?',a.org,a.id,b.id);requireThat(r,404,'Request not found');return r;};
 const change=(a,r,state,code)=>{const result=run('UPDATE community_requests SET state=?,guidance=?,updated_at=?,version=? WHERE org=? AND id=? AND version=?',state,code,now(),r.version+1,a.org,r.id,r.version);requireThat(result.changes===1,409,'Request changed; refresh');store.audit(a,'community.'+state,r.id);return shape(get('SELECT * FROM community_requests WHERE org=? AND id=?',a.org,r.id));};
 const create=(a,b)=>{member(a);requireThat(b?.synthetic===true&&b.consent===true&&categories.includes(b.category)&&Object.keys(b).every(k=>['synthetic','consent','category'].includes(k)),400,'Explicit fictional category and consent required; no personal details');return atomic(()=>{requireThat(!get("SELECT id FROM community_requests WHERE org=? AND owner=? AND category=? AND state IN ('requested','guidance_ready')",a.org,a.id,b.category),409,'Active request exists');const id=randomUUID(),at=now();run("INSERT INTO community_requests VALUES(?,?,?,?,'requested',NULL,?,?,1)",id,a.org,a.id,b.category,at,at);store.audit(a,'community.requested',id);return shape(mine(a,{id}));});};
 const list=a=>{member(a);return all('SELECT * FROM community_requests WHERE org=? AND owner=? ORDER BY created_at DESC,id DESC LIMIT 100',a.org,a.id).map(shape);};
 const withdraw=(a,b)=>{member(a);return atomic(()=>{const r=mine(a,b);requireThat(r.version===b.version&&['requested','guidance_ready'].includes(r.state),409,'Request changed or closed');return change(a,r,'withdrawn',null);});};
 const queue=a=>{staff(a);return all("SELECT * FROM community_requests WHERE org=? AND state='requested' ORDER BY created_at,id LIMIT 100",a.org).map(shape);};
 const respond=(a,b)=>{staff(a);requireThat(guidance.includes(b.guidance),400,'Choose a predefined navigation action');return atomic(()=>{const r=get('SELECT * FROM community_requests WHERE org=? AND id=?',a.org,b.id);requireThat(r,404,'Request not found');requireThat(r.state==='requested'&&r.version===b.version,409,'Request changed or closed');return change(a,r,'guidance_ready',b.guidance);});};
 const complete=(a,b)=>{member(a);return atomic(()=>{const r=mine(a,b);requireThat(r.state==='guidance_ready'&&r.version===b.version,409,'Guidance not ready or request changed');return change(a,r,'completed',r.guidance);});};
 return {create,list,withdraw,queue,respond,complete};
}
