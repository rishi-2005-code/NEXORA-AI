// Read-only protocol adapters for isolated fictional simulators; no device writes.
import {sign,randomUUID} from 'node:crypto';
import {normalizeTelemetry} from './industrial-telemetry.mjs';
import {demoId} from './industrial-engine.mjs';
export function fromMqtt(topic,body){
 const m=/^nexora\/demo\/(DEMO-[A-Za-z0-9_-]{1,64})$/.exec(topic);
 if(!m||typeof body!=='string'||body.length>1024)throw Error('Unexpected synthetic topic or message');
 const x=JSON.parse(body);if(x.synthetic!==true||x.asset!==m[1])throw Error('Topic asset mismatch');
 return normalizeTelemetry(x);
}
export async function fromModbus(client,{asset,address,scale=1,observedAt=new Date().toISOString(),eventId='DEMO-'+randomUUID()}){
 if(!demoId(asset)||!Number.isInteger(address)||address<0||address>65535||typeof scale!=='number'||!Number.isFinite(scale)||scale<=0)throw Error('Invalid read-only fixture mapping');
 const r=await client.readInputRegisters(address,1);if(!Array.isArray(r?.data)||r.data.length!==1||!Number.isInteger(r.data[0])||r.data[0]<0||r.data[0]>65535)throw Error('Invalid register value');
 return normalizeTelemetry({eventId,asset,observedAt,metric:'power_kw',value:r.data[0]*scale,unit:'kW'});
}
export async function fromOpcUa(session,{asset,nodeId,observedAt=new Date().toISOString(),eventId='DEMO-'+randomUUID()}){
 if(!demoId(asset)||typeof nodeId!=='string'||!/^ns=\d{1,3};s=DEMO-[A-Za-z0-9_-]{1,64}$/.test(nodeId))throw Error('Invalid simulator node');
 const r=await session.read({nodeId,attributeId:13});
 if(r?.statusCode?.isGood?.()!==true)throw Error('Bad OPC UA status');
 return normalizeTelemetry({eventId,asset,observedAt,metric:'temperature_c',value:r.value?.value,unit:'C'});
}
export function signedIndustrialBatch({org,device,protocol,packets,privateKey,timestamp=Date.now()}){
 if(typeof org!=='string'||!org||!demoId(device)||!['mqtt','modbus','opcua','edge'].includes(protocol)||!Array.isArray(packets)||packets.length<1||packets.length>100)throw Error('Invalid fixture scope');
 const raw=JSON.stringify({synthetic:true,org,device,protocol,packets:packets.map(normalizeTelemetry)});
 return {synthetic:true,consent:true,device,raw,timestamp,signature:sign(null,Buffer.from(timestamp+'.'+raw),privateKey).toString('hex')};
}
export function edgeQueue({capacity=100}={}){
 if(!Number.isInteger(capacity)||capacity<1||capacity>1000)throw Error('Invalid queue capacity');
 const entries=new Map();
 return {push(packet){const p=normalizeTelemetry(packet);const old=entries.get(p.eventId);if(old){if(JSON.stringify(old)!==JSON.stringify(p))throw Error('Conflicting replay');return false;}if(entries.size>=capacity)throw Error('Edge queue full');entries.set(p.eventId,p);return true;},
  peek(){return [...entries.values()].slice(0,100).map(p=>({...p}));},
  acknowledge(ids){if(!Array.isArray(ids))throw Error('Expected acknowledged IDs');for(const id of ids)entries.delete(id);},
  size(){return entries.size;}};
}
