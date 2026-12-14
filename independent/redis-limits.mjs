import {createHash} from 'node:crypto';
import {requireThat,HttpError} from './core.mjs';
export async function openRedisLimiter(url,{client=null,allowLocal=false}={}){
 const parsed=new URL(url);requireThat(['redis:','rediss:'].includes(parsed.protocol)&&(!parsed.search)&& (parsed.protocol==='rediss:'||(allowLocal&&['localhost','127.0.0.1','[::1]'].includes(parsed.hostname))),503,'Use TLS Redis or explicit loopback staging');
 if(!client){const {createClient}=await import('redis');client=createClient({url,socket:{connectTimeout:3000,reconnectStrategy:false},disableOfflineQueue:true});client.on('error',()=>{});await client.connect();}
 const script="local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return n";
 return {async check(scope,identity,limit,windowMs){
  const key='nexora:rate:'+scope+':'+createHash('sha256').update(identity).digest('hex');let count;
  try{count=await client.eval(script,{keys:[key],arguments:[String(windowMs)]});}catch{throw new HttpError(503,'Rate limiter unavailable');}
  requireThat(typeof count==='number'&&count<=limit,429,'Request limit reached');
 },close:()=>client.quit()};
}
