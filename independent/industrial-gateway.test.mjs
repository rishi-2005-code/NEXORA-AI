import test from 'node:test';import assert from 'node:assert/strict';import {generateKeyPairSync,verify} from 'node:crypto';import {fromMqtt,fromModbus,fromOpcUa,signedIndustrialBatch,edgeQueue} from './industrial-gateway.mjs';
const packet={eventId:'DEMO-E',asset:'DEMO-A',observedAt:'2026-01-01T00:00:00Z',metric:'power_kw',value:3,unit:'kW'};
test('protocol adapters call only read operations and reject malformed data',async()=>{
 assert.equal(fromMqtt('nexora/demo/DEMO-A',JSON.stringify({...packet,synthetic:true})).value,3);
 assert.throws(()=>fromMqtt('nexora/demo/DEMO-B',JSON.stringify({...packet,synthetic:true})));
 const m=await fromModbus({readInputRegisters:async(a,n)=>{assert.equal(a,1);assert.equal(n,1);return {data:[30]};}},{asset:'DEMO-A',address:1,scale:.1});assert.equal(m.value,3);
 const o=await fromOpcUa({read:async x=>{assert.equal(x.attributeId,13);return {statusCode:{isGood:()=>true},value:{value:5}};}},{asset:'DEMO-A',nodeId:'ns=1;s=DEMO-T'});assert.equal(o.value,5);
 await assert.rejects(fromOpcUa({read:async()=>({statusCode:{isGood:()=>false}})},{asset:'DEMO-A',nodeId:'ns=1;s=DEMO-T'}));
});
test('edge buffering retains data until acknowledgement and signs exact scoped body',()=>{
 const q=edgeQueue({capacity:1});assert.equal(q.push(packet),true);assert.equal(q.push(packet),false);assert.throws(()=>q.push({...packet,eventId:'DEMO-X'}));assert.equal(q.size(),1);
 const {privateKey,publicKey}=generateKeyPairSync('ed25519'),b=signedIndustrialBatch({org:'A',device:'DEMO-G',protocol:'edge',packets:q.peek(),privateKey});
 assert.equal(verify(null,Buffer.from(b.timestamp+'.'+b.raw),publicKey,Buffer.from(b.signature,'hex')),true);q.acknowledge(['DEMO-E']);assert.equal(q.size(),0);
});
