import {randomUUID} from 'node:crypto';
import {requireThat,clean} from './core.mjs';
const roles=['admin','operations'];
const kinds=['equipment_maintenance','quality_incident','supplier_issue','facility_safety','service_improvement'];
const priorities={urgent:4,high:24,normal:72,low:168};
const states=['open','assigned','in_progress','pending_review','closed'];
const authorize=a=>requireThat(a&&roles.includes(a.role),403,'Operations role required');
const synthetic=b=>requireThat(b?.synthetic===true,400,'Fictional operational records only');
const ref=v=>{requireThat(typeof v==='string'&&/^DEMO-[A-Za-z0-9_-]{1,80}$/.test(v),400,'Use a DEMO reference');return v;};
export function industrialQuality(store,{clock=()=>new Date()}={}){
 const db=store.db;
 db.exec(`CREATE TABLE IF NOT EXISTS quality_work(id TEXT PRIMARY KEY,org TEXT NOT NULL,ref TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,priority TEXT NOT NULL,state TEXT NOT NULL,creator TEXT NOT NULL,assignee TEXT,reviewer TEXT,resolution TEXT,created_at TEXT NOT NULL,due_at TEXT NOT NULL,closed_at TEXT,version INTEGER NOT NULL,UNIQUE(org,ref));
 CREATE INDEX IF NOT EXISTS quality_work_org_state ON quality_work(org,state,due_at);
 CREATE TABLE IF NOT EXISTS quality_events(id TEXT PRIMARY KEY,org TEXT NOT NULL,work_id TEXT NOT NULL,actor TEXT NOT NULL,state TEXT NOT NULL,note TEXT NOT NULL,at TEXT NOT NULL,version INTEGER NOT NULL,UNIQUE(work_id,version));`);
 const get=(sql,...v)=>db.prepare(sql).get(...v),all=(sql,...v)=>db.prepare(sql).all(...v),run=(sql,...v)=>db.prepare(sql).run(...v);
 const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value;}catch(e){db.exec('ROLLBACK');throw e;}};
 const stamp=()=>clock().toISOString();
 const find=(a,id)=>{const w=get('SELECT * FROM quality_work WHERE org=? AND id=?',a.org,id);requireThat(w,404,'Work item not found');return w;};
 const event=(a,w,state,note,version,at)=>{run('INSERT INTO quality_events VALUES(?,?,?,?,?,?,?,?)',randomUUID(),a.org,w.id,a.id,state,note,at,version);store.audit(a,'quality.'+state,w.id);};
 const create=(a,b)=>{authorize(a);synthetic(b);const reference=ref(b.ref);requireThat(kinds.includes(b.kind)&&Object.hasOwn(priorities,b.priority),400,'Invalid kind or priority');const title=clean(b.title,160);return atomic(()=>{requireThat(!get('SELECT id FROM quality_work WHERE org=? AND ref=?',a.org,reference),409,'Reference already exists');const id=randomUUID(),at=stamp(),due=new Date(Date.parse(at)+priorities[b.priority]*3600000).toISOString();run("INSERT INTO quality_work VALUES(?,?,?,?,?,?,'open',?,NULL,NULL,NULL,?,?,NULL,1)",id,a.org,reference,b.kind,title,b.priority,a.id,at,due);event(a,{id},'open','Created',1,at);return find(a,id);});};
 const advance=(a,b)=>{authorize(a);synthetic(b);requireThat(Number.isSafeInteger(b.version)&&b.version>0,400,'Expected version required');return atomic(()=>{const w=find(a,b.id);requireThat(w.version===b.version,409,'Stale work item; refresh');const next={open:'assigned',assigned:'in_progress',in_progress:'pending_review',pending_review:'closed'}[w.state];requireThat(next&&(next===b.state||(w.state==='pending_review'&&b.state==='in_progress')),409,'Invalid transition');
 let assignee=w.assignee,reviewer=w.reviewer,resolution=w.resolution,closedAt=null,note=clean(b.note,500),at=stamp();
 if(b.state==='assigned'){const u=get('SELECT id,role FROM users WHERE org=? AND id=?',a.org,b.assignee);requireThat(u&&roles.includes(u.role),400,'Assign an authorized organization operator');assignee=u.id;}
 if(w.state==='assigned'||w.state==='in_progress'){requireThat(a.id===assignee,403,'Assigned operator required');if(b.state==='pending_review')resolution=note;}
 if(w.state==='pending_review'){requireThat(a.id!==assignee&&a.id!==w.creator,403,'Independent reviewer required');reviewer=a.id;if(b.state==='closed')closedAt=at;else{resolution=null;reviewer=null;}}
 const version=w.version+1;const updated=run('UPDATE quality_work SET state=?,assignee=?,reviewer=?,resolution=?,closed_at=?,version=? WHERE org=? AND id=? AND version=?',b.state,assignee,reviewer,resolution,closedAt,version,a.org,w.id,w.version);requireThat(updated.changes===1,409,'Concurrent update; refresh');event(a,w,b.state,note,version,at);return find(a,w.id);});};
 const list=(a,b={})=>{authorize(a);const state=b.state??null;requireThat(state===null||states.includes(state),400,'Invalid state');const limit=b.limit??50,offset=b.offset??0;requireThat(Number.isSafeInteger(limit)&&limit>=1&&limit<=100&&Number.isSafeInteger(offset)&&offset>=0&&offset<=100000,400,'Invalid pagination');return {items:state?all('SELECT * FROM quality_work WHERE org=? AND state=? ORDER BY due_at,id LIMIT ? OFFSET ?',a.org,state,limit,offset):all('SELECT * FROM quality_work WHERE org=? ORDER BY due_at,id LIMIT ? OFFSET ?',a.org,limit,offset),limit,offset};};
 const history=(a,b)=>{authorize(a);find(a,b.id);return all('SELECT state,actor,note,at,version FROM quality_events WHERE org=? AND work_id=? ORDER BY version',a.org,b.id);};
 const dashboard=a=>{authorize(a);const at=stamp(),n=(sql,...v)=>Number(get(sql,...v).n);const total=n('SELECT COUNT(*) AS n FROM quality_work WHERE org=?',a.org),open=n("SELECT COUNT(*) AS n FROM quality_work WHERE org=? AND state<>'closed'",a.org),overdue=n("SELECT COUNT(*) AS n FROM quality_work WHERE org=? AND state<>'closed' AND due_at<?",a.org,at),closedOnTime=n("SELECT COUNT(*) AS n FROM quality_work WHERE org=? AND state='closed' AND closed_at<=due_at",a.org);return {total,open,overdue,closed:total-open,closedOnTime,asOf:at,slaHours:priorities};};
 const operators=a=>{authorize(a);return all("SELECT id,email,role FROM users WHERE org=? AND role IN ('admin','operations') ORDER BY email",a.org);};
 return {create,advance,list,history,dashboard,operators};
}
