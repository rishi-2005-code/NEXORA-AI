import {timingSafeEqual,createHash} from 'node:crypto';
import {createTenantReadPool} from './priority-tools.mjs';
import {createNextStore} from './next-store.mjs';
import {createPilotHistorian} from './pilot-historian.mjs';
export function createMetrics(){
 const counts=new Map(),start=Date.now();
 function observe(status,ms){if(!Number.isInteger(status)||status<100||status>599||!Number.isFinite(ms)||ms<0)return;const group=String(Math.floor(status/100))+'xx',old=counts.get(group)||{count:0,sum:0};old.count++;old.sum+=Math.max(0,ms/1000);counts.set(group,old);}
 function render(){let result='# TYPE nexora_http_responses_total counter\n';for(const [group,v] of counts)result+='nexora_http_responses_total{status_class="'+group+'"} '+v.count+'\n';result+='# TYPE nexora_http_response_duration_seconds_sum counter\n';for(const [group,v] of counts)result+='nexora_http_response_duration_seconds_sum{status_class="'+group+'"} '+v.sum+'\n';return result+'# TYPE nexora_uptime_seconds gauge\nnexora_uptime_seconds '+Math.floor((Date.now()-start)/1000)+'\n';}
 return {observe,render};
}
export function metricsAuthorized(header,token){if(typeof token!=='string'||token.length<32||typeof header!=='string')return false;const h=x=>createHash('sha256').update(x).digest();return timingSafeEqual(h(header),h('Bearer '+token));}
export async function openReadinessPool(connectionString,{allowLocal=false,draftKey=process.env.NEXORA_DRAFT_KEY}={}){
 const url=new URL(connectionString);if(!['postgres:','postgresql:'].includes(url.protocol)||url.search||(allowLocal&&!['127.0.0.1','localhost','[::1]'].includes(url.hostname)))throw Error('Invalid readiness database URL');
 const {Pool}=await import('pg');const pool=new Pool({connectionString,ssl:allowLocal?false:{rejectUnauthorized:true},max:4,connectionTimeoutMillis:3000,statement_timeout:3000,idleTimeoutMillis:10000});pool.on('error',()=>{});
 return {...createTenantReadPool(pool),pilotHistorian:createPilotHistorian(pool),...(draftKey?{nextStore:createNextStore(pool,draftKey)}:{}),check:async()=>{const x=await pool.query('SELECT 1 AS ready');return x.rows[0].ready===1;},close:()=>pool.end()};
}
