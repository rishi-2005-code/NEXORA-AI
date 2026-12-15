import test from 'node:test';import assert from 'node:assert/strict';import {generateKeyPairSync,verify} from 'node:crypto';import {signSerialLine} from './esp32-bridge.mjs';
test('serial bridge signs exact body and namespaces event IDs',()=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const p=signSerialLine('{"synthetic":true,"eventId":"DEMO-1","heartRate":72}','device',privateKey,'session-a');
 assert.equal(JSON.parse(p.raw).eventId,'DEMO-session-a-1');
 assert.equal(verify(null,Buffer.from(p.timestamp+'.'+p.raw),publicKey,Buffer.from(p.signature,'hex')),true);
 assert.throws(()=>signSerialLine('bad','device',privateKey,'session-a'),{status:400});
});
