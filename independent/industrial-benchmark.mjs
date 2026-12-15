// Bounded synthetic benchmark: measures this local adapter only, not production capacity.
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {openStore} from './core.mjs';import {createIndustrialTelemetry} from './industrial-telemetry.mjs';
const store=openStore();try{
 const t=createIndustrialTelemetry(store),a={org:'DEMO-BENCH',id:'DEMO-BENCH-OP',role:'admin'},y={synthetic:true,consent:true};
 const latencies=[],start=performance.now();let accepted=0,duplicates=0;
 for(let batch=0;batch<10;batch++){const packets=Array.from({length:100},(_,i)=>({eventId:'DEMO-E'+(100*batch+i),asset:'DEMO-ASSET'+(100*batch+i),observedAt:'2026-01-01T00:00:00Z',metric:'power_kw',value:i,unit:'kW'}));const begin=performance.now();accepted+=t.ingest(a,{...y,packets}).accepted;latencies.push(performance.now()-begin);duplicates+=t.ingest(a,{...y,packets}).duplicates;}
 const ms=performance.now()-start;latencies.sort((x,y)=>x-y);assert.equal(accepted,1000);assert.equal(duplicates,1000);assert.equal(t.snapshot({...a,org:'DEMO-OTHER'},y).events.length,0);
 console.log(JSON.stringify({adapter:'local SQLite',devices:1000,accepted,duplicateReplays:duplicates,elapsedMs:Math.round(ms),acceptedPerSecond:Math.round(accepted/(ms/1000)),p95BatchMs:Math.round(latencies[Math.ceil(.95*latencies.length)-1]),productionTargetVerified:false}));
}finally{store.db.close();}
