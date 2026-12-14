import {createHash,randomUUID} from 'node:crypto';
import {requireThat,HttpError,normalizeVital} from './core.mjs';
import {parseHl7} from './partner-sandbox.mjs';
const clinical=['admin','clinician'],intake=['admin','clinician','lab','radiology'];
const allowed=(a,roles)=>requireThat(a&&roles.includes(a.role),403,'Interoperability permission denied');
const consent=b=>requireThat(b?.synthetic===true&&b.consent===true,400,'Explicit fictional-data consent required');
const demoId=x=>typeof x==='string'&&/^DEMO-[A-Za-z0-9._-]{1,80}$/.test(x);
const uid=x=>typeof x==='string'&&x.length<=64&&/^\d+(\.\d+)+$/.test(x);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const now=()=>new Date().toISOString();
const codeMap={'8867-4':['heart_rate','/min','bpm'],'2708-6':['spo2','%','%'],'8310-5':['temperature','Cel','C'],'8480-6':['blood_pressure_systolic','mm[Hg]','mmHg'],'8462-4':['blood_pressure_diastolic','mm[Hg]','mmHg']};
export function parseFhirBundle(bundle){
 requireThat(bundle?.resourceType==='Bundle'&&['collection','searchset'].includes(bundle.type)&&demoId(bundle.identifier?.value)&&Array.isArray(bundle.entry)&&bundle.entry.length>=2&&bundle.entry.length<=51,400,'Expected a fictional FHIR collection with DEMO identifier and 1–50 observations');
 const resources=bundle.entry.map(e=>e?.resource),patients=resources.filter(x=>x?.resourceType==='Patient');
 requireThat(patients.length===1&&demoId(patients[0].id),400,'Exactly one fictional Patient with DEMO id required');
 const patient=patients[0], seen=new Set(), observations=[];
 for(const o of resources){
  if(o===patient)continue;
  requireThat(o?.resourceType==='Observation'&&demoId(o.id)&&!seen.has(o.id)&&o.subject?.reference==='Patient/'+patient.id&&['final','preliminary'].includes(o.status),400,'Unsupported or mismatched observation');
  seen.add(o.id);
  const c=Array.isArray(o.code?.coding)?o.code.coding.find(x=>x?.system==='http://loinc.org'&&Object.hasOwn(codeMap,x.code)):null, mapping=c&&codeMap[c.code];
  requireThat(mapping&&o.valueQuantity?.system==='http://unitsofmeasure.org'&&o.valueQuantity.code===mapping[1]&&typeof o.effectiveDateTime==='string'&&Number.isFinite(Date.parse(o.effectiveDateTime))&&!o.component&&!o.dataAbsentReason,400,'Unsupported LOINC observation or UCUM unit');
  const v=normalizeVital(mapping[0],o.valueQuantity.value,mapping[2]);
  observations.push({externalId:o.id,status:o.status,loinc:c.code,observedAt:new Date(o.effectiveDateTime).toISOString(),...v});
 }
 requireThat(observations.length>0,400,'No supported observations');
 return {sourceId:bundle.identifier.value,externalPatientId:patient.id,observations};
}
export function hospitalInbox(store){
 const db=store.db;
 db.exec(`CREATE TABLE IF NOT EXISTS interop_inbox(id TEXT PRIMARY KEY,org TEXT NOT NULL,patient_id TEXT NOT NULL,kind TEXT NOT NULL,source_id TEXT NOT NULL,fingerprint TEXT NOT NULL,payload TEXT NOT NULL,state TEXT NOT NULL,created_by TEXT NOT NULL,created_at TEXT NOT NULL,reviewed_by TEXT,reviewed_at TEXT,UNIQUE(org,kind,source_id),FOREIGN KEY(org,patient_id) REFERENCES patients(org,id));`);
 const get=(s,...a)=>db.prepare(s).get(...a),all=(s,...a)=>db.prepare(s).all(...a),run=(s,...a)=>db.prepare(s).run(...a);
 const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const x=fn();db.exec('COMMIT');return x;}catch(e){db.exec('ROLLBACK');throw e;}};
 const patientConsent=(a,id)=>{
  requireThat(get("SELECT id FROM patients WHERE org=? AND id=? AND subject='human'",a.org,id),404,'Human patient not found');
  requireThat(get("SELECT active FROM consent WHERE org=? AND patient_id=? AND purpose='data_exchange'",a.org,id)?.active===1,403,'Recorded data exchange consent required');
 };
 const ack=id=>['MSH|^~\\&|NEXORA|DEMO|PARTNER|DEMO|'+new Date().toISOString().replace(/[-:T.Z]/g,'').slice(0,14)+'||ACK^R01|'+randomUUID()+'|P|2.5','MSA|AA|'+id].join('\r')+'\r';
 function stage(a,b){
  allowed(a,intake);consent(b);
  requireThat(['fhir','hl7','dicom'].includes(b.kind),400,'Unsupported inbound format');
  if(b.kind==='hl7')allowed(a,['admin','clinician','lab']);
  if(b.kind==='dicom')allowed(a,['admin','clinician','radiology']);
  if(b.kind==='fhir')allowed(a,clinical);
  let value,sourceId;
  if(b.kind==='fhir'){value=parseFhirBundle(b.bundle);sourceId=value.sourceId;}
  if(b.kind==='hl7'){
   const parsed=parseHl7(b.message);sourceId=parsed.messageId;requireThat(demoId(sourceId),400,'Invalid fictional message identifier');
   value={messageId:sourceId,version:parsed.version,observations:parsed.observations.map(o=>{requireThat(o.code.length<=100&&o.value.length<=500&&o.unit.length<=40&&['F','P','C'].includes(o.status),400,'Unsupported HL7 observation');return o;})};
  }
  if(b.kind==='dicom'){
   requireThat(demoId(b.sourceId)&&Array.isArray(b.studies)&&b.studies.length>=1&&b.studies.length<=20,400,'Expected fictional DICOM study list');
   sourceId=b.sourceId;value={studies:b.studies.map(s=>{requireThat(uid(s?.studyInstanceUid)&&Array.isArray(s.modalities)&&s.modalities.length>0&&s.modalities.length<=10&&s.modalities.every(x=>typeof x==='string'&&/^[A-Z0-9]{1,8}$/.test(x)),400,'Invalid study metadata');return {studyInstanceUid:s.studyInstanceUid,modalities:s.modalities};})};
  }
  const fingerprint=hash([b.patientId,b.kind,b.kind==='hl7'?b.message:b.kind==='fhir'?b.bundle:value]);
  return atomic(()=>{
   patientConsent(a,b.patientId);
   const previous=get('SELECT id,state,fingerprint FROM interop_inbox WHERE org=? AND kind=? AND source_id=?',a.org,b.kind,sourceId);
   if(previous){requireThat(previous.fingerprint===fingerprint,409,'Source identifier conflict; reconcile before retrying');return {id:previous.id,state:previous.state,duplicate:true,...(b.kind==='hl7'?{acknowledgement:ack(sourceId)}:{})};}
   const id=randomUUID();run("INSERT INTO interop_inbox VALUES(?,?,?,?,?,?,?,'pending_review',?,?,NULL,NULL)",id,a.org,b.patientId,b.kind,sourceId,fingerprint,JSON.stringify(value),a.id,now());store.audit(a,'interop.stage.'+b.kind,id);
   return {id,state:'pending_review',duplicate:false,...(b.kind==='hl7'?{acknowledgement:ack(sourceId)}:{})};
  });
 }
 function review(a,b){allowed(a,clinical);return atomic(()=>{
  requireThat(['accepted','rejected'].includes(b.decision),400,'Invalid review decision');
  const row=get('SELECT * FROM interop_inbox WHERE org=? AND id=?',a.org,b.id);requireThat(row,404,'Inbox item not found');
  requireThat(row.state==='pending_review'&&row.created_by!==a.id,409,'Separate reviewer required for a pending item');
  if(b.decision==='accepted')patientConsent(a,row.patient_id);
  run('UPDATE interop_inbox SET state=?,reviewed_by=?,reviewed_at=? WHERE org=? AND id=?',b.decision,a.id,now(),a.org,row.id);store.audit(a,'interop.review.'+b.decision,row.id);
  return {state:b.decision,clinicalRecordUpdated:false};
 });}
 function list(a){allowed(a,intake);const rows=all('SELECT id,patient_id,kind,source_id,payload,state,created_by,created_at,reviewed_at FROM interop_inbox WHERE org=? ORDER BY created_at DESC LIMIT 100',a.org);return rows.filter(x=>clinical.includes(a.role)||(a.role==='lab'&&x.kind==='hl7')||(a.role==='radiology'&&x.kind==='dicom')).map(x=>({...x,payload:JSON.parse(x.payload)}));}
 return {stage,review,list};
}
function endpoint(base,token){requireThat(base&&token,503,'Partner sandbox not configured');let u;try{u=new URL(base);}catch{throw new HttpError(503,'Invalid partner URL');}requireThat(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash,503,'Use fixed HTTPS sandbox origin');return u.href.replace(/\/$/,'');}
async function jsonResponse(response){
 requireThat(response.ok,503,'Partner request failed');
 const reader=response.body?.getReader();requireThat(reader,503,'Empty partner response');let size=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;requireThat(size<=1048576,503,'Partner response too large');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new HttpError(503,'Invalid partner JSON');}
}
export function createExchange({fhirBase=process.env.NEXORA_FHIR_SANDBOX_URL,fhirToken=process.env.NEXORA_FHIR_SANDBOX_TOKEN,dicomBase=process.env.NEXORA_DICOM_SANDBOX_URL,dicomToken=process.env.NEXORA_DICOM_SANDBOX_TOKEN,fetcher=fetch}={}){
 async function call(url,options){let response;try{response=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000)});}catch{throw new HttpError(503,'Partner sandbox unavailable');}return jsonResponse(response);}
 async function transaction(a,b){
  allowed(a,clinical);consent(b);requireThat(demoId(b.runId),400,'Use a DEMO run identifier');
  const base=endpoint(fhirBase,fhirToken),system='https://nexora.example.test/sandbox-id',suffix=hash([a.org,b.runId]).slice(0,32),pId='DEMO-P-'+suffix,oId='DEMO-O-'+suffix,pFull='urn:uuid:'+randomUUID(),oFull='urn:uuid:'+randomUUID();
  // The only outbound clinical-shaped data is authored synthetic fixture data; no local patient or user fields.
  const bundle={resourceType:'Bundle',type:'transaction',entry:[
   {fullUrl:pFull,resource:{resourceType:'Patient',identifier:[{system,value:pId}],active:true,name:[{text:'DEMO PATIENT'}]},request:{method:'POST',url:'Patient',ifNoneExist:'identifier='+encodeURIComponent(system+'|'+pId)}},
   {fullUrl:oFull,resource:{resourceType:'Observation',identifier:[{system,value:oId}],status:'preliminary',code:{coding:[{system:'http://loinc.org',code:'8867-4'}]},subject:{reference:pFull},effectiveDateTime:'2026-01-01T00:00:00Z',valueQuantity:{value:70,unit:'beats/minute',system:'http://unitsofmeasure.org',code:'/min'}},request:{method:'POST',url:'Observation',ifNoneExist:'identifier='+encodeURIComponent(system+'|'+oId)}}]};
  const data=await call(base,{method:'POST',headers:{Authorization:'Bearer '+fhirToken,Accept:'application/fhir+json','Content-Type':'application/fhir+json'},body:JSON.stringify(bundle)});
  requireThat(data?.resourceType==='Bundle'&&data.type==='transaction-response'&&Array.isArray(data.entry)&&data.entry.length===2&&data.entry.every(e=>/^20[01](?:\s|$)/.test(e?.response?.status||'')),503,'FHIR transaction response not confirmed');
  return {status:'sandbox_transaction_confirmed',runId:b.runId,resources:2,entryStatuses:data.entry.map(e=>e.response.status.slice(0,3)),clinicalExchange:false};
 }
 async function qido(a,b){
  allowed(a,['admin','clinician','radiology']);consent(b);requireThat(uid(b.studyInstanceUid),400,'Valid StudyInstanceUID required');
  const base=endpoint(dicomBase,dicomToken),u=new URL(base+'/studies');u.searchParams.set('StudyInstanceUID',b.studyInstanceUid);u.searchParams.append('includefield','00080061');u.searchParams.set('limit','5');
  const data=await call(u.href,{headers:{Authorization:'Bearer '+dicomToken,Accept:'application/dicom+json'}});
  requireThat(Array.isArray(data)&&data.length<=5,503,'Unexpected DICOM response');
  const studies=data.map(row=>{const id=row?.['0020000D'],m=row?.['00080061'];requireThat(id?.vr==='UI'&&id.Value?.length===1&&id.Value[0]===b.studyInstanceUid&&m?.vr==='CS'&&Array.isArray(m.Value)&&m.Value.length>0&&m.Value.length<=10&&m.Value.every(x=>typeof x==='string'&&/^[A-Z0-9]{1,8}$/.test(x)),503,'Unexpected study metadata');return {studyInstanceUid:id.Value[0],modalities:m.Value};});
  return {status:'sandbox_metadata_received',studies,clinicalExchange:false};
 }
 return {transaction,qido};
}
