import { Worker,MessageChannel,receiveMessageOnPort } from 'node:worker_threads';
export function openPostgres(connectionString,{allowLocal=false}={}){
 const {port1,port2}=new MessageChannel();
 const worker=new Worker(new URL('./postgres-worker.mjs',import.meta.url),{workerData:{port:port2,connectionString,allowLocal},transferList:[port2]});
 let closed=false;worker.on('error',()=>{closed=true;});
 function call(op,sql,args=[]){
  if(closed)throw Error('Database connection closed');
  const signal=new SharedArrayBuffer(4),flag=new Int32Array(signal);
  port1.postMessage({op,sql,args,signal});
  if(Atomics.wait(flag,0,0,12000)==='timed-out'){closed=true;worker.terminate();throw Error('Database operation timed out; restart and reconcile before retrying');}
  const packet=receiveMessageOnPort(port1)?.message;
  if(!packet?.ok){const e=new Error(packet?.message||'Database response unavailable');e.code=packet?.code?.startsWith('23')?'ERR_SQLITE_CONSTRAINT_PG':packet?.code;throw e;}
  return packet.value;
 }
 try{call('connect');}catch(e){closed=true;worker.terminate();port1.close();throw e;}
 return {exec:sql=>call('exec',sql),prepare:sql=>({get:(...args)=>call('get',sql,args),all:(...args)=>call('all',sql,args),run:(...args)=>call('run',sql,args)}),close:()=>{if(!closed){try{call('close');}finally{closed=true;port1.close();worker.terminate();}}}};
}
