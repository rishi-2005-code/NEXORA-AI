import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {openEdgeSpool} from './durable-edge.mjs';
test('spool survives reopening, rejects conflicts, retains unacknowledged data',()=>{
 const dir=mkdtempSync(join(tmpdir(),'nexora-spool-')),path=join(dir,'edge.db'),p={eventId:'DEMO-1',asset:'DEMO-PUMP',observedAt:'2026-01-01T00:00:00Z',metric:'power_kw',value:3,unit:'kW'};let s;
 try{s=openEdgeSpool(path,{capacity:1});assert.equal(s.acceptMqtt('nexora/demo/DEMO-PUMP',JSON.stringify({...p,synthetic:true})),true);s.close();s=openEdgeSpool(path,{capacity:1});assert.equal(s.size(),1);assert.equal(s.push(p),false);assert.throws(()=>s.push({...p,value:4}));assert.throws(()=>s.push({...p,eventId:'DEMO-2'}));assert.equal(s.peek()[0].value,3);s.acknowledge(['DEMO-1']);assert.equal(s.size(),0);}
 finally{s?.close();rmSync(dir,{recursive:true,force:true});}
});
