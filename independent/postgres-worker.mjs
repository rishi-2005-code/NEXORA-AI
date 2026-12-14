import { workerData } from 'node:worker_threads';
import pg from 'pg';
import { translateSql } from './postgres-sql.mjs';
const {port,connectionString,allowLocal}=workerData;
pg.types.setTypeParser(20,x=>{const n=Number(x);if(!Number.isSafeInteger(n))throw Error('Integer exceeds safe precision');return n;});
pg.types.setTypeParser(1700,x=>{const n=Number(x);if(!Number.isSafeInteger(n))throw Error('Numeric exceeds safe integer precision');return n;});
const url=new URL(connectionString);
if(!['postgres:','postgresql:'].includes(url.protocol)||url.search)throw Error('Use a PostgreSQL URL without query parameters');
if(allowLocal&&!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('Insecure PostgreSQL is restricted to loopback');
const client=new pg.Client({connectionString,ssl:allowLocal?false:{rejectUnauthorized:true},connectionTimeoutMillis:5000,statement_timeout:7000,query_timeout:8000,idle_in_transaction_session_timeout:10000});
let ready=false;
client.on('error',()=>{ready=false;});
port.on('message',async ({op,sql,args,signal})=>{
 const flag=new Int32Array(signal);let response;
 try{
  if(op==='connect'){
   await client.connect();
   // Transitional synchronous service: one instance per database, no horizontal scaling.
   const lock=await client.query('SELECT pg_try_advisory_lock(721530018) AS acquired');
   if(!lock.rows[0].acquired)throw Error('Database already has a NEXORA instance');
   ready=true;response={ok:true};
  }else if(op==='close'){await client.end();ready=false;response={ok:true};}
  else {
   if(!ready)throw Error('PostgreSQL unavailable; restart service');
   const query=translateSql(sql);
   if(!query)response={ok:true,value:null};
   else {const result=await client.query(query,args?.length?args:undefined);response={ok:true,value:op==='get'?result.rows[0]:op==='all'?result.rows:op==='run'?{changes:result.rowCount}:null};}
  }
 }catch(e){response={ok:false,code:String(e.code||''),message:op==='connect'?'PostgreSQL connection or instance lock failed':'PostgreSQL operation failed'};}
 port.postMessage(response);Atomics.store(flag,0,1);Atomics.notify(flag,0);
});
