import test from 'node:test';
import assert from 'node:assert/strict';
import { validateNativeConfig, apiEndpoint, decodeHeartRate, isFreshHeartRate } from '../src/lib/mobileRuntime.mjs';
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

test('only the current displayed reading from the active device can be saved',()=>{
  const r={bpm:75,deviceId:'watch-a',at:1000};
  assert.equal(isFreshHeartRate(r,75,'watch-a',16000),true);
  for(const [reading,bpm,id,time] of [[r,75,'watch-a',16001],[r,75,'watch-a',999],[r,74,'watch-a',1000],[r,75,'watch-b',1000],[r,75,null,1000],[null,75,'watch-a',1000],[r,75,'watch-a',NaN]])
    assert.equal(isFreshHeartRate(reading,bpm,id,time),false);
});

test('reserved heart rate flags and fractional stored values are rejected',()=>{
  for(const flags of [32,64,128,224])
    assert.equal(decodeHeartRate(data(flags,75)),null);
  const r={bpm:75.5,deviceId:'watch',at:100};
  assert.equal(isFreshHeartRate(r,75.5,'watch',100),false);
  assert.equal(decodeHeartRate(data(6,75)),75);
});

test('API endpoint rejects path normalization escapes and preserves query values', () => {
  for (const path of ['/api/../login', '/api/%2e%2e/login', '/api/a/.%2e/login', '/api/%2fother', '/api/a%5cb', '/api/a#fragment']) {
    assert.throws(() => apiEndpoint(path));
  }
  assert.equal(apiEndpoint('/api/search?q=a%2Fb'), '/api/search?q=a%2Fb');
});
