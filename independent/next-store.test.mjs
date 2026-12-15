import test from 'node:test';import assert from 'node:assert/strict';import {encryptDraft,decryptDraft,createNextStore} from './next-store.mjs';
const key='ab'.repeat(32),a={org:'A',role:'admin'},b={synthetic:true,consent:true,facility:'DEMO-X',edition:'standard',features:['guardian']};
test('authenticated encryption binds draft to tenant and facility',()=>{
 const x=encryptDraft(key,'A','DEMO-X',b);
 assert.notEqual(x,encryptDraft(key,'A','DEMO-X',b));assert.deepEqual(decryptDraft(key,'A','DEMO-X',x),b);
 assert.throws(()=>decryptDraft(key,'B','DEMO-X',x));assert.throws(()=>decryptDraft(key,'A','DEMO-Y',x));assert.throws(()=>encryptDraft('', 'A','DEMO-X',b),{status:503});
});
test('async store uses parameterized tenant transaction and role checks',async()=>{
 const calls=[];const client={query:async(sql,args)=>{calls.push([sql,args]);return {rows:[]};},release:()=>{}};
 const store=createNextStore({connect:async()=>client},key);
 await assert.rejects(store.save({...a,role:'member'},b),{status:403});
 assert.equal((await store.save(a,b)).persisted,true);
 const ins=calls.find(x=>x[0].startsWith('INSERT'));assert.deepEqual(ins[1].slice(0,2),['A','DEMO-X']);assert.equal(decryptDraft(key,'A','DEMO-X',ins[1][2]).facility,'DEMO-X');
 assert.deepEqual(await store.list(a),[]);
 assert.ok(calls.some(x=>x[0].includes('FORCE ROW LEVEL SECURITY')));
 assert.ok(calls.some(x=>x[0].startsWith('SELECT set_config')&&x[1][0]==='A'));
});
