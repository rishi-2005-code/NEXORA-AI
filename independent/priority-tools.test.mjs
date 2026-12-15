import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeWearableFixture,emergencyPassport,createTenantReadPool} from './priority-tools.mjs';
const yes={synthetic:true,consent:true};
const reading={id:'DEMO-1',type:'heart_rate',value:72,unit:'bpm',observedAt:'2026-01-01T12:00:00Z'};
test('fixture preview preserves provenance and rejects duplicate or malformed data',()=>{
 const b={...yes,source:'healthkit_fixture',readings:[reading]};
 assert.equal(normalizeWearableFixture(b).readings[0].source,'healthkit_fixture');
 assert.equal(normalizeWearableFixture(b).persisted,false);
 assert.throws(()=>normalizeWearableFixture({...b,readings:[reading,reading]}),{status:400});
 assert.throws(()=>normalizeWearableFixture({...b,consent:false}),{status:400});
 assert.throws(()=>normalizeWearableFixture({...b,readings:[{...reading,value:'72'}]}),{status:400});
 assert.equal(normalizeWearableFixture({...b,source:'health_connect_fixture'}).nativeSync,false);
});
test('passport is fictional, allowlisted and never dispatches',()=>{
 const p=emergencyPassport({...yes,alias:'DEMO-Person',allergies:'Unknown',privateToken:'secret'});
 assert.equal(p.dispatch,false);assert.equal(p.verified,false);assert.equal(Object.hasOwn(p,'privateToken'),false);
 assert.throws(()=>emergencyPassport({...yes,alias:'Real Person'}),{status:400});
 assert.throws(()=>emergencyPassport({...yes,alias:'DEMO-Person',consent:false}),{status:400});
});
test('pooled read is tenant scoped and rollback releases client',async()=>{
 const calls=[];let fail=false;
 const client={query:async(sql,args)=>{calls.push([sql,args]);if(sql.startsWith('SELECT COUNT')){if(fail)throw Error('failed');return {rows:[{patients:2}]};}},release:discard=>calls.push(['release',discard])};
 const reader=createTenantReadPool({connect:async()=>client});
 await assert.rejects(reader.counts({role:'member',org:'A'}),{status:403});
 assert.deepEqual(await reader.counts({role:'admin',org:'A'}),{patients:2});
 assert.deepEqual(calls[2][1],['A']);assert.match(calls[2][0],/WHERE org = \$1/);
 fail=true;await assert.rejects(reader.counts({role:'admin',org:'B'}),/failed/);
 assert.deepEqual(calls.slice(-2),[['ROLLBACK',undefined],['release',false]]);
});
