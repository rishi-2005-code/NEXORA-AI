import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {requireThat} from './core.mjs';
import {saasDraft} from './next-platform.mjs';
const allowed=a=>requireThat(a?.role==='admin'&&typeof a.org==='string'&&a.org.length>0,403,'Administrator organization required');
function keyFor(hex){requireThat(typeof hex==='string'&&/^[0-9a-f]{64}$/i.test(hex),503,'Encrypted staging store key not configured');return Buffer.from(hex,'hex');}
const aad=(org,facility)=>Buffer.from(JSON.stringify(['nexora-facility-v1',org,facility]));
export function encryptDraft(key,org,facility,draft){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',keyFor(key),iv);cipher.setAAD(aad(org,facility));
 const data=Buffer.concat([cipher.update(JSON.stringify(draft),'utf8'),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64');
}
export function decryptDraft(key,org,facility,value){
 const raw=Buffer.from(value,'base64');if(raw.length<29)throw Error('Invalid encrypted draft');
 const d=createDecipheriv('aes-256-gcm',keyFor(key),raw.subarray(0,12));d.setAAD(aad(org,facility));d.setAuthTag(raw.subarray(12,28));
 return JSON.parse(Buffer.concat([d.update(raw.subarray(28)),d.final()]).toString('utf8'));
}
export function createNextStore(pool,key){
 let initialized;
 async function initialize(){
  const client=await pool.connect();let discard=false;
  try{
   await client.query('BEGIN');
   await client.query('SELECT pg_advisory_xact_lock(721530019)');
   await client.query('CREATE TABLE IF NOT EXISTS nexora_facility_drafts (org text NOT NULL, facility text NOT NULL, encrypted text NOT NULL, PRIMARY KEY(org,facility))');
   await client.query('ALTER TABLE nexora_facility_drafts ENABLE ROW LEVEL SECURITY');
   await client.query('ALTER TABLE nexora_facility_drafts FORCE ROW LEVEL SECURITY');
   await client.query("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname=current_schema() AND tablename='nexora_facility_drafts' AND policyname='tenant_scope') THEN CREATE POLICY tenant_scope ON nexora_facility_drafts USING (org = current_setting('nexora.org', true)) WITH CHECK (org = current_setting('nexora.org', true)); END IF; END $$");
   await client.query('COMMIT');
  }catch(e){try{await client.query('ROLLBACK');}catch{discard=true;}throw e;}finally{client.release(discard);}
 }
 async function transaction(actor,fn){
  allowed(actor);keyFor(key);
  if(!initialized)initialized=initialize().catch(e=>{initialized=null;throw e;});
  await initialized;const client=await pool.connect();let discard=false;
  try{await client.query('BEGIN');await client.query("SELECT set_config('nexora.org', $1, true)",[actor.org]);const value=await fn(client);await client.query('COMMIT');return value;}
  catch(e){try{await client.query('ROLLBACK');}catch{discard=true;}throw e;}finally{client.release(discard);}
 }
 return {
  async save(actor,b){allowed(actor);const draft=saasDraft(actor,b);return transaction(actor,async c=>{
   await c.query('INSERT INTO nexora_facility_drafts(org,facility,encrypted) VALUES($1,$2,$3) ON CONFLICT(org,facility) DO UPDATE SET encrypted=EXCLUDED.encrypted',[actor.org,draft.facility,encryptDraft(key,actor.org,draft.facility,draft)]);
   return {...draft,persisted:true};});},
  async list(actor){return transaction(actor,async c=>{const r=await c.query('SELECT facility,encrypted FROM nexora_facility_drafts WHERE org=$1 ORDER BY facility LIMIT 100',[actor.org]);return r.rows.map(x=>decryptDraft(key,actor.org,x.facility,x.encrypted));});}
 };
}
