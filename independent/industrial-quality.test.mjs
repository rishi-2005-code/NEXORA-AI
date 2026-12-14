import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from './core.mjs';
import {industrialQuality} from './industrial-quality.mjs';
test('industrial work lifecycle, SLA, maker-checker, tenant isolation and audit',()=>{
 const s=openStore();let time=new Date('2026-01-01T00:00:00Z');const q=industrialQuality(s,{clock:()=>time});
 const user=(org,name,role)=>{const email=name+'@example.test';s.createUser({org,email,role,password:'synthetic-only-password'});return s.actor(s.login(email,'synthetic-only-password'));};
 try{
 const a=user('A','creator','admin'),op=user('A','operator','operations'),review=user('A','reviewer','admin'),outsider=user('B','outside','admin'),member=user('A','member','member');
 const input={synthetic:true,ref:'DEMO-WO-1',title:'Inspect pump vibration',kind:'equipment_maintenance',priority:'urgent'};
 assert.throws(()=>q.create(member,input),{status:403});
 assert.throws(()=>q.create(a,{...input,synthetic:false}),{status:400});
 const w=q.create(a,input);assert.equal(w.due_at,'2026-01-01T04:00:00.000Z');
 assert.throws(()=>q.create(a,input),{status:409});
 assert.equal(q.list(outsider).items.length,0);assert.throws(()=>q.history(outsider,{id:w.id}),{status:404});
 assert.equal(q.operators(a).length,3);
 const advance=(actor,version,state,extra={})=>q.advance(actor,{id:w.id,version,state,note:'Synthetic action note',synthetic:true,...extra});
 assert.throws(()=>advance(a,1,'closed'),{status:409});
 assert.throws(()=>advance(a,1,'assigned',{assignee:outsider.id}),{status:400});
 assert.equal(advance(a,1,'assigned',{assignee:op.id}).version,2);
 assert.throws(()=>advance(op,1,'in_progress'),{status:409});
 assert.throws(()=>advance(a,2,'in_progress'),{status:403});
 advance(op,2,'in_progress');advance(op,3,'pending_review');
 assert.throws(()=>advance(op,4,'closed'),{status:403});
 assert.throws(()=>advance(a,4,'closed'),{status:403});
 advance(review,4,'in_progress');advance(op,5,'pending_review');
 time=new Date('2026-01-01T05:00:00Z');
 assert.equal(q.dashboard(a).overdue,1);
 assert.equal(advance(review,6,'closed').state,'closed');
 assert.equal(q.dashboard(a).closedOnTime,0);assert.equal(q.dashboard(a).open,0);
 assert.equal(q.history(a,{id:w.id}).length,7);
 assert.equal(q.list(a,{state:'closed',limit:1}).items.length,1);
 assert.throws(()=>q.list(a,{limit:101}),{status:400});assert.equal(s.verifyAudit(a),true);
 }finally{s.db.close();}
});
