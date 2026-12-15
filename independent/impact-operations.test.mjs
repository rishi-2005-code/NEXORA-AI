import test from 'node:test';import assert from 'node:assert/strict';import {openStore} from './core.mjs';import {createImpactOperations} from './impact-operations.mjs';
const y={synthetic:true,consent:true},a={org:'A',id:'DEMO-M',role:'member'},s1={org:'A',id:'DEMO-STAFF1',role:'operations'},s2={org:'A',id:'DEMO-STAFF2',role:'admin'},b={...y,ref:'DEMO-R1',kind:'equipment_sharing',district:'DEMO-NORTH'};
test('community requests support idempotent offline replay, independent review, and scope isolation',()=>{
 const s=openStore();try{const q=createImpactOperations(s);assert.equal(q.create(a,b).duplicate,false);assert.equal(q.create(a,b).duplicate,true);
 assert.throws(()=>q.create(a,{...b,kind:'medicine_donation'}),{status:409});assert.throws(()=>q.create({...a,id:'OTHER'},b),{status:409});
 assert.equal(q.list({...a,id:'OTHER'},y).items.length,0);assert.equal(q.list({...s1,org:'B'},y).items.length,0);
 assert.throws(()=>q.transition(a,{...y,ref:b.ref,version:1,state:'reviewed'}),{status:403});
 assert.equal(q.transition(s1,{...y,ref:b.ref,version:1,state:'reviewed'}).version,2);
 assert.throws(()=>q.transition(s1,{...y,ref:b.ref,version:2,state:'closed'}),{status:403});
 assert.throws(()=>q.transition(s2,{...y,ref:b.ref,version:1,state:'closed'}),{status:409});
 assert.equal(q.transition(s2,{...y,ref:b.ref,version:2,state:'closed'}).state,'closed');
 assert.equal(q.aggregate(s1,y).groups.length,0);
 for(let i=0;i<4;i++)q.create({...a,id:'DEMO-M'+i},{...b,ref:'DEMO-OTHER'+i});
 assert.equal(q.aggregate(s1,y).groups[0].contributors,5);
 assert.throws(()=>q.aggregate(a,y),{status:403});assert.equal(s.verifyAudit(s2),true);
 }finally{s.db.close();}
});
