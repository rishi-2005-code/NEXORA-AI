// Run only with an isolated fictional MQTT broker. mosquitto_sub supplies topic and body on stdin.
// No network credentials or device control in this process.
import {createInterface} from 'node:readline';
import {openEdgeSpool} from './durable-edge.mjs';
if(process.env.NEXORA_SYNTHETIC_MQTT!=='1')throw Error('Explicit fictional MQTT opt-in required');
const [path,action]=process.argv.slice(2);const s=openEdgeSpool(path);
try{
 if(action==='receive'){
  for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
   if(line.length>1200)throw Error('Oversized message');const space=line.indexOf(' ');if(space<0)throw Error('Topic and body required');
   s.acceptMqtt(line.slice(0,space),line.slice(space+1));
  }
 }else if(action==='peek')console.log(JSON.stringify({synthetic:true,consent:true,packets:s.peek()}));
 else if(action==='ack'){const ids=process.argv.slice(4);if(!ids.length)throw Error('Explicit confirmed event IDs required');s.acknowledge(ids);}
 else throw Error('Use receive, peek or ack');
}finally{s.close();}
