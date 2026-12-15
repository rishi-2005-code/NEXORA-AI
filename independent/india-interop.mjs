import {requireThat,HttpError} from './core.mjs';
const profiles=['DocumentBundle','HealthDocumentRecord','OPConsultRecord','DiagnosticReportRecord','DischargeSummaryRecord','PrescriptionRecord','InvoiceRecord'];
const root='https://nrces.in/ndhm/fhir/r4/StructureDefinition/';
export function preflightIndiaDocument(a,b){
 requireThat(['admin','clinician'].includes(a?.role),403,'Clinical role required');
 requireThat(b?.synthetic===true&&b.consent===true,400,'Fictional consent required');
 const doc=b.bundle,issues=[];
 if(doc?.resourceType!=='Bundle'||doc.type!=='document')issues.push('Expected document Bundle');
 if(!Array.isArray(doc?.meta?.profile)||!doc.meta.profile.includes(root+'DocumentBundle'))issues.push('DocumentBundle profile declaration missing');
 if(typeof doc?.identifier?.system!=='string'||!/^DEMO-/.test(doc?.identifier?.value||''))issues.push('Synthetic document identifier required');
 if(typeof doc?.timestamp!=='string'||!Number.isFinite(Date.parse(doc.timestamp)))issues.push('Bundle timestamp required');
 const entries=Array.isArray(doc?.entry)?doc.entry:[];
 if(entries.length<2||entries.length>50)issues.push('Expected 2–50 document entries');
 const comp=entries[0]?.resource;
 if(comp?.resourceType!=='Composition')issues.push('Composition must be first');
 if(!profiles.slice(1).some(p=>Array.isArray(comp?.meta?.profile)&&comp.meta.profile.includes(root+p)))issues.push('Supported Composition profile declaration missing');
 const urls=new Set();
 for(const e of entries){if(typeof e?.fullUrl!=='string'||!e.fullUrl.startsWith('urn:uuid:')||urls.has(e.fullUrl))issues.push('Each entry needs unique local urn:uuid fullUrl');else urls.add(e.fullUrl);}
 if(!Array.isArray(comp?.author)||comp.author.length===0)issues.push('Composition author required');
 for(const ref of [comp?.subject?.reference,...(Array.isArray(comp?.author)?comp.author.map(x=>x?.reference):[]),...(Array.isArray(comp?.section)?comp.section.flatMap(x=>Array.isArray(x?.entry)?x.entry.map(y=>y?.reference):[]):[])])if(!urls.has(ref))issues.push('Composition reference must resolve inside bundle');
 return {status:issues.length?'preflight_failed':'preflight_passed',issues,profileConformance:false,transmitted:false,guide:'https://www.nrces.in/ndhm/fhir/r4/profiles.html'};
}
export async function smartDiscovery(a,b,{base=process.env.NEXORA_FHIR_SANDBOX_URL,fetcher=fetch}={}){
 requireThat(['admin','clinician'].includes(a?.role)&&b?.synthetic===true&&b.consent===true,403,'Authorized fictional discovery required');
 let u;try{u=new URL(base);}catch{throw new HttpError(503,'FHIR sandbox not configured');}requireThat(u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&!u.search,503,'Fixed HTTPS sandbox required');
 let response;try{response=await fetcher(u.href.replace(/\/$/,'')+'/.well-known/smart-configuration',{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});}catch{throw new HttpError(503,'Discovery unavailable');}
 requireThat(response.ok,503,'Discovery unavailable');const reader=response.body?.getReader();requireThat(reader,503,'Missing discovery body');let size=0;const parts=[];try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;requireThat(size<=65536,503,'Discovery too large');parts.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
 let x;try{x=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw new HttpError(503,'Invalid discovery JSON');}
 const safe=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.hash?u.href:null;}catch{return null;}};
 requireThat(safe(x.authorization_endpoint)&&safe(x.token_endpoint),503,'Missing HTTPS OAuth endpoints');return {authorizationEndpoint:safe(x.authorization_endpoint),tokenEndpoint:safe(x.token_endpoint),capabilities:Array.isArray(x.capabilities)?x.capabilities.filter(v=>typeof v==='string').slice(0,50):[],authorized:false};
}
