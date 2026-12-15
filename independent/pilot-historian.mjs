import {authorizeIndustrial,demoId} from './industrial-engine.mjs';
import {requireThat} from './core.mjs';
// Asynchronous, bounded read of the existing synthetic telemetry table.
// Uses the session organization rather than a caller-provided tenant.
export function historianQuery(a,b){
 authorizeIndustrial(a,b);requireThat(demoId(b.asset)&&['power_kw','temperature_c','vibration_mm_s','humidity_pct','voltage_v'].includes(b.metric),400,'Invalid asset or metric');
 const limit=b.limit??100;requireThat(Number.isSafeInteger(limit)&&limit>=1&&limit<=500,400,'Invalid history limit');
 return [a.org,b.asset,b.metric,limit];
}
export function createPilotHistorian(pool){
 return {async history(a,b){const args=historianQuery(a,b);const client=await pool.connect();let discard=false;
 try{await client.query('BEGIN READ ONLY');await client.query("SELECT set_config('nexora.org', $1, true)",[a.org]);const result=await client.query('SELECT event_id,observed_at,value,unit,source FROM industrial_telemetry WHERE org=$1 AND asset=$2 AND metric=$3 ORDER BY observed_at DESC,event_id LIMIT $4',args);await client.query('COMMIT');return {events:result.rows,control:false,source:'pooled_synthetic_history'};}
 catch(e){try{await client.query('ROLLBACK');}catch{discard=true;}throw e;}finally{client.release(discard);}
 }};
}
