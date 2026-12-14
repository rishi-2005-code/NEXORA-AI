import {createPrivateKey,sign,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
export function signedFixture({deviceId,readings,privateKey,observedAt=new Date().toISOString(),eventId='DEMO-'+randomUUID(),timestamp=String(Math.floor(Date.now()/1000))}){
 if(typeof deviceId!=='string'||!deviceId||!Array.isArray(readings)||!readings.length||readings.length>20||!eventId.startsWith('DEMO-'))throw Error('Invalid synthetic device fixture');
 const raw=JSON.stringify({deviceId,eventId,observedAt,readings});
 return {raw,timestamp,signature:sign(null,Buffer.from(timestamp+'.'+raw),privateKey).toString('hex')};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 if(process.env.NEXORA_SYNTHETIC_DEVICE!=='1')throw Error('Explicit synthetic device opt-in required');
 const [keyPath,deviceId,fixturePath]=process.argv.slice(2),u=new URL(process.env.NEXORA_DEVICE_ORIGIN||'http://127.0.0.1:8080');
 if(u.username||u.password||u.hash||u.search||u.pathname!=='/'||!(u.protocol==='https:'||u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)))throw Error('Use authorized HTTPS staging origin or loopback');
 const fixture=JSON.parse(await readFile(fixturePath,'utf8'));if(fixture.synthetic!==true)throw Error('Fictional fixture required');
 const payload=signedFixture({deviceId,readings:fixture.readings,privateKey:createPrivateKey(await readFile(keyPath))});
 const response=await fetch(new URL('/api/device/readings',u),{method:'POST',headers:{'Content-Type':'application/json','x-nexora-timestamp':payload.timestamp,'x-nexora-signature':payload.signature},body:payload.raw,redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Device gateway rejected fixture: '+response.status);
 console.log(JSON.stringify(await response.json()));
}
