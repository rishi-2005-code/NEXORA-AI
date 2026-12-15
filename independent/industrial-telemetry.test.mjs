import test from 'node:test';import assert from 'node:assert/strict';import {generateKeyPairSync,sign} from 'node:crypto';
import {openStore} from './core.mjs';import {createIndustrialTelemetry,normalizeTelemetry} from './industrial-telemetry.mjs';
const y={synthetic:true,consent:true},a={id:'DEMO-ADMIN',role:'admin',org:'A'},other={...a,org:'B'},packet={eventId:'DEMO-E1',asset:'DEMO-PUMP',observedAt:'2026-01-01T00:00:00Z',metric:'power_kw',value:4,unit:'kW'};
test('atomic tenant telemetry deduplication, conflicting replay and review separation',()=>{
 const s=openStore();try{const t=createIndustrialTelemetry(s);
 assert.equal(t.ingest(a,{...y,packets:[packet,packet]}).accepted,1);
 assert.equal(t.ingest(a,{...y,packets:[packet]}).duplicates,1);
 assert.throws(()=>t.ingest(a,{...y,packets:[{...packet,eventId:'DEMO-E2'},{...packet,value:5}]}),{status:409});
 assert.equal(t.snapshot(a,y).events.length,1);assert.equal(t.snapshot(other,y).events.length,0);
 assert.throws(()=>t.snapshot({...a,role:'member'},y),{status:403});
 assert.throws(()=>normalizeTelemetry({...packet,observedAt:'2026-02-30T00:00:00Z'}),{status:400});
 t.enqueue(a,{...y,ref:'DEMO-R',kind:'maintenance'});assert.throws(()=>t.review(a,{...y,ref:'DEMO-R'}),{status:409});
 assert.equal(t.review({...a,id:'DEMO-REVIEWER'},{...y,ref:'DEMO-R'}).state,'reviewed');assert.equal(t.queue(other,y).items.length,0);
 assert.equal(s.verifyAudit(a),true);
 }finally{s.db.close();}
});
test('signed protocol fixture binds organization, timestamp and revocable gateway',()=>{
 const s=openStore();try{const t=createIndustrialTelemetry(s),{privateKey,publicKey}=generateKeyPairSync('ed25519'),device='DEMO-GW',timestamp=Date.now();
 t.register(a,{...y,device,publicKey:publicKey.export({type:'spki',format:'pem'})});
 const raw=JSON.stringify({synthetic:true,device,org:'A',protocol:'mqtt',packets:[packet]});
 const b={...y,device,raw,timestamp,signature:sign(null,Buffer.from(timestamp+'.'+raw),privateKey).toString('hex')};
 assert.equal(t.ingest(a,b).source,'mqtt_fixture');assert.throws(()=>t.ingest(other,b),{status:403});
 assert.throws(()=>t.ingest(a,b,{now:timestamp+300001}),{status:400});
 t.revoke(a,{...y,device});assert.throws(()=>t.ingest(a,b),{status:403});
 }finally{s.db.close();}
});
