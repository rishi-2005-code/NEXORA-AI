import { requireThat,HttpError } from './core.mjs';
const role=a=>requireThat(a&&['admin','clinician'].includes(a.role),403,'Clinical integration role required');
function consent(b){requireThat(b?.synthetic===true&&b.consent===true,400,'Explicit fictional-data consent required');}
function config(base,token){
 if(!base||!token)throw new HttpError(503,'Partner sandbox is not configured');
 let u;try{u=new URL(base);}catch{throw new HttpError(503,'Invalid partner sandbox configuration');}
 requireThat(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash,503,'Partner sandbox requires HTTPS and an explicit fixed endpoint');
 return {u,token};
}
export function parseHl7(text){
 requireThat(typeof text==='string'&&text.length<=16000,400,'HL7 message too large');
 const segments=text.split(/\r\n|\r|\n/).filter(Boolean);
 requireThat(segments.length>=2&&segments.length<=100&&segments[0].startsWith('MSH|^~\\&|'),400,'Expected standard HL7 v2 delimiters');
 const msh=segments[0].split('|'),type=msh[8],id=msh[9],version=msh[11];
 requireThat(['ORU^R01','ORU^R01^ORU_R01'].includes(type)&&typeof id==='string'&&id.startsWith('DEMO-')&&/^2\.[3-8](\.\d)?$/.test(version),400,'Only fictional ORU R01 messages accepted');
 const observations=segments.filter(x=>x.startsWith('OBX|')).map(x=>{const a=x.split('|');requireThat(['NM','ST','TX'].includes(a[2])&&a[3]&&a[5]&&a[11],400,'Unsupported observation format');return {code:a[3],value:a[5],unit:a[6]||'',status:a[11]};});
 requireThat(observations.length>0&&observations.length<=50,400,'Expected 1–50 observations');
 return {type,version,messageId:id,observations,status:'preview_only',warnings:['No patient matching, terminology mapping, clinical interpretation or acknowledgement transmission.']};
}
export function parseDicomMetadata(input){
 requireThat(Array.isArray(input)&&input.length<=50,400,'Expected up to 50 DICOM JSON metadata rows');
 const get=(row,tag,vr)=>{const f=row?.[tag];requireThat(f?.vr===vr&&Array.isArray(f.Value)&&f.Value.length===1&&typeof f.Value[0]==='string',400,'Invalid DICOM tag '+tag);return f.Value[0];};
 return input.map(row=>{const study=get(row,'0020000D','UI'),modality=get(row,'00080061','CS');requireThat(/^\d+(\.\d+)+$/.test(study)&&study.length<=64&&/^[A-Z0-9]{2,8}$/.test(modality),400,'Invalid study metadata');return {studyInstanceUid:study,modality};});
}
export function createPartnerSandbox({fhirBase=process.env.NEXORA_FHIR_SANDBOX_URL,fhirToken=process.env.NEXORA_FHIR_SANDBOX_TOKEN,fetcher=fetch}={}){
 async function capability(a,b){
  role(a);consent(b);const {u,token}=config(fhirBase,fhirToken);
  const target=new URL(u.href.replace(/\/$/,'')+'/metadata');
  let response;try{response=await fetcher(target,{headers:{Authorization:'Bearer '+token,Accept:'application/fhir+json'},redirect:'error',signal:AbortSignal.timeout(8000)});}catch{throw new HttpError(503,'FHIR sandbox unavailable');}
  requireThat(response.ok,503,'FHIR sandbox unavailable');
  const reader=response.body?.getReader();requireThat(reader,503,'FHIR sandbox returned no body');let size=0;const chunks=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;requireThat(size<=1048576,503,'FHIR capability response too large');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
  let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new HttpError(503,'Invalid FHIR capability response');}
  requireThat(data.resourceType==='CapabilityStatement'&&typeof data.fhirVersion==='string',503,'Invalid FHIR capability statement');
  return {status:'capability_received',fhirVersion:data.fhirVersion,formats:Array.isArray(data.format)?data.format.filter(x=>typeof x==='string').slice(0,20):[],resources:(Array.isArray(data.rest)?data.rest:[]).flatMap(x=>Array.isArray(x.resource)?x.resource:[]).map(x=>x.type).filter(x=>typeof x==='string').slice(0,100),clinicalExchange:false};
 }
 return {capability,hl7:(a,b)=>{role(a);consent(b);return parseHl7(b.message);},dicom:(a,b)=>{role(a);consent(b);return {studies:parseDicomMetadata(b.metadata),status:'preview_only'};}};
}
