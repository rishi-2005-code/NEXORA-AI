import test from 'node:test';import assert from 'node:assert/strict';import {createPilotHistorian} from './pilot-historian.mjs';
test('historian queries only session tenant and releases connection',async()=>{
 const calls=[];let released=false;const h=createPilotHistorian({connect:async()=>({query:async(sql,args)=>{calls.push([sql,args]);return {rows:[]};},release:()=>{released=true;}})});
 const a={role:'operations',org:'DEMO-A'},b={synthetic:true,consent:true,org:'DEMO-B',asset:'DEMO-PUMP',metric:'power_kw'};
 assert.deepEqual((await h.history(a,b)).events,[]);assert.deepEqual(calls.find(x=>x[0].startsWith('SELECT event_id'))[1],['DEMO-A','DEMO-PUMP','power_kw',100]);assert.equal(released,true);
 await assert.rejects(h.history({...a,role:'member'},b),{status:403});
});
