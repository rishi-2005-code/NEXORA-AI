import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from './core.mjs';
import {communityAccess} from './community-access.mjs';
test('community consent, data minimization, ownership, tenant scope, withdrawal and closure',()=>{
 const s=openStore(),q=communityAccess(s);
 const user=(org,name,role)=>{const email=name+'@example.test';s.createUser({org,email,role,password:'synthetic-only-password'});return s.actor(s.login(email,'synthetic-only-password'));};
 try{const m=user('A','member','member'),m2=user('A','other','member'),a=user('A','staff','operations'),b=user('B','outside','admin');
 const input={category:'transport_barrier',synthetic:true,consent:true};
 assert.throws(()=>q.create(m,{...input,consent:false}),{status:400});
 assert.throws(()=>q.create(m,{...input,phone:'123'}),{status:400});
 assert.throws(()=>q.create(a,input),{status:403});
 const r=q.create(m,input);assert.equal(r.state,'requested');
 assert.throws(()=>q.create(m,input),{status:409});
 assert.equal(q.list(m2).length,0);assert.equal(q.queue(b).length,0);
 assert.equal(Object.hasOwn(q.queue(a)[0],'owner'),false);
 assert.throws(()=>q.queue(m),{status:403});
 assert.throws(()=>q.respond(b,{id:r.id,version:1,guidance:'ask_about_transport'}),{status:404});
 assert.throws(()=>q.withdraw(m2,{id:r.id,version:1}),{status:404});
 assert.throws(()=>q.respond(a,{id:r.id,version:1,guidance:'invalid'}),{status:400});
 const next=q.respond(a,{id:r.id,version:1,guidance:'ask_about_transport'});assert.equal(next.state,'guidance_ready');
 assert.throws(()=>q.withdraw(m,{id:r.id,version:1}),{status:409});
 assert.equal(q.complete(m,{id:r.id,version:2}).state,'completed');
 const second=q.create(m,input);assert.equal(q.withdraw(m,{id:second.id,version:1}).state,'withdrawn');
 assert.throws(()=>q.respond(a,{id:second.id,version:1,guidance:'ask_about_transport'}),{status:409});
 assert.equal(q.queue(a).length,0);assert.equal(s.verifyAudit(user('A','auditor','admin')),true);
 }finally{s.db.close();}
});
