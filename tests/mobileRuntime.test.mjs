import test from 'node:test';
import assert from 'node:assert/strict';
import { validateNativeConfig, apiEndpoint, decodeHeartRate } from '../src/lib/mobileRuntime.mjs';
const data = (...bytes) => new DataView(Uint8Array.from(bytes).buffer);
test('native origin and app ID validation',()=>{
  const id='1234567890abcdef12345678';
  assert.deepEqual(validateNativeConfig('https://example.test/',id),{origin:'https://example.test',appId:id});
  for(const url of ['http://example.test','https://example.test/path','https://a:b@example.test','https://example.test/?token=x'])
    assert.throws(()=>validateNativeConfig(url,id));
  assert.throws(()=>validateNativeConfig('https://example.test','bad'));
  assert.equal(apiEndpoint('/api/apps/public','https://example.test'),'https://example.test/api/apps/public');
  assert.throws(()=>apiEndpoint('//other.test/api'));
});
test('BLE heart rate validates payload length, flags and value',()=>{
  assert.equal(decodeHeartRate(data(0,72)),72);
  assert.equal(decodeHeartRate(data(1,4,1)),260);
  assert.equal(decodeHeartRate(data(6,75)),75);
  for(const v of [data(1,80),data(4,80),data(0,0),data(1,255,255),null])
    assert.equal(decodeHeartRate(v),null);
});
test('BLE optional energy and RR intervals must be complete',()=>{
  assert.equal(decodeHeartRate(data(8,75,0,0)),75);
  assert.equal(decodeHeartRate(data(16,75,0,4,0,4)),75);
  assert.equal(decodeHeartRate(data(24,75,0,0,0,4)),75);
  for(const v of [data(8,75),data(8,75,0),data(16,75),data(16,75,0),data(0,75,0)])
    assert.equal(decodeHeartRate(v),null);
});
