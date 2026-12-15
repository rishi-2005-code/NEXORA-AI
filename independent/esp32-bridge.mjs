import {parseEsp32Line} from './next-platform.mjs';
import {signedFixture} from './device-fixture.mjs';
import {createPrivateKey,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createInterface} from 'node:readline';
export function signSerialLine(line,deviceId,privateKey,sessionId){
 const packet=parseEsp32Line(line);
 if(typeof sessionId!=='string'||!/^[a-z0-9-]{1,40}$/.test(sessionId))throw Error('Invalid bridge session');
 return signedFixture({deviceId,privateKey,eventId:'DEMO-'+sessionId+'-'+packet.eventId.slice(5),readings:packet.readings});
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 if(process.env.NEXORA_SYNTHETIC_DEVICE!=='1')throw Error('Fictional opt-in required');
 const [keyPath,deviceId]=process.argv.slice(2),origin=new URL(process.env.NEXORA_DEVICE_ORIGIN||'http://127.0.0.1:8080');
 if(origin.username||origin.password||origin.search||origin.hash||origin.pathname!=='/'||!(origin.protocol==='https:'||origin.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(origin.hostname)))throw Error('Use authorized HTTPS staging or loopback');
 const privateKey=createPrivateKey(await readFile(keyPath)),sessionId=randomUUID();
 for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  const p=signSerialLine(line,deviceId,privateKey,sessionId);
  const r=await fetch(new URL('/api/device/readings',origin),{method:'POST',headers:{'Content-Type':'application/json','x-nexora-timestamp':p.timestamp,'x-nexora-signature':p.signature},body:p.raw,redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('Synthetic gateway rejected packet: '+r.status);
  console.log(JSON.stringify(await r.json()));
 }
}
