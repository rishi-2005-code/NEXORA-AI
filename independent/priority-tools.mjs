// Synthetic engineering helpers; no diagnosis, hardware synchronization or dispatch.
import {requireThat} from './core.mjs';
const stamp=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(v)&&Number.isFinite(Date.parse(v));
const sources=['healthkit_fixture','health_connect_fixture'];
export function normalizeWearableFixture(b){
 requireThat(b?.synthetic===true&&b.consent===true&&sources.includes(b.source)&&Array.isArray(b.readings)&&b.readings.length>0&&b.readings.length<=100,400,'Explicit consent and 1–100 fictional readings required');
 const seen=new Set();
 const readings=b.readings.map(r=>{
  requireThat(r&&typeof r.id==='string'&&/^DEMO-[A-Za-z0-9_-]{1,60}$/.test(r.id)&&!seen.has(r.id)&&stamp(r.observedAt),400,'Invalid or duplicate fictional reading');
  const valid=r.type==='heart_rate'&&r.unit==='bpm'&&Number.isInteger(r.value)&&r.value>0&&r.value<=300||r.type==='steps'&&r.unit==='steps'&&Number.isSafeInteger(r.value)&&r.value>=0||r.type==='spo2'&&r.unit==='%'&&typeof r.value==='number'&&r.value>0&&r.value<=100;
  requireThat(valid,400,'Invalid measurement format');seen.add(r.id);
  return {id:r.id,type:r.type,value:r.value,unit:r.unit,observedAt:new Date(r.observedAt).toISOString(),source:b.source};
 });
 return {readings,persisted:false,nativeSync:false};
}
export function emergencyPassport(b){
 requireThat(b?.synthetic===true&&b.consent===true,400,'Explicit fictional-data consent required');
 const out={};
 for(const key of ['alias','allergies','medications','contactNote']){
  const v=b[key]??'';requireThat(typeof v==='string'&&v.length<=240&&!/[\u0000-\u001f\u007f]/.test(v),400,'Invalid passport field');out[key]=v.trim();
 }
 requireThat(/^DEMO-[A-Za-z0-9 _-]{1,50}$/.test(out.alias),400,'A fictional DEMO alias is required');
 return {schema:'nexora.emergency-preview.v1',...out,verified:false,dispatch:false,sharing:'manual copy only'};
}
export function createTenantReadPool(pool){
 // Explicit org predicate plus transaction-local context for future RLS policies.
 return {async counts(actor){
  requireThat(actor&&['admin','operations','clinician'].includes(actor.role)&&typeof actor.org==='string'&&actor.org.length>0,403,'Staff organization required');
  const client=await pool.connect();let discard=false;
  try{
   await client.query('BEGIN READ ONLY');
   await client.query("SELECT set_config('nexora.org', $1, true)",[actor.org]);
   const result=await client.query('SELECT COUNT(*)::integer AS patients FROM patients WHERE org = $1',[actor.org]);
   await client.query('COMMIT');return {patients:Number(result.rows[0].patients)};
  }catch(e){try{await client.query('ROLLBACK');}catch{discard=true;}throw e;}
  finally{client.release(discard);}
 }};
}
