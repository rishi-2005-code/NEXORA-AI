import test from 'node:test';
import assert from 'node:assert/strict';
import {totp,matchStep} from './totp.mjs';
test('TOTP rejects invalid timestamps and accepts epoch and adjacent steps',()=>{
 const secret=Buffer.from('12345678901234567890');
 const code=totp(secret,1);
 for(const now of [NaN,Infinity,-1,null,'30000',1e30])assert.equal(matchStep(secret,code,now),null);
 assert.equal(matchStep(secret,code,30000),1);
 assert.equal(matchStep(secret,code,0),1);
 assert.equal(matchStep(secret,code,60000),1);
 assert.equal(matchStep(secret,code,90000),null);
});
