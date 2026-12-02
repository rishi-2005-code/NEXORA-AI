export const ENTITY_NAMES=Object.freeze(['AntivenomFacility','Appointment','AyushRecord','BloodDonor','CareLink','ChatMessage','Household','MedicalID','Order','Pet','Responder','Vital']);
const reserved=new Set(['id','owner_id','entity','created_date','updated_date','__proto__','constructor','prototype']);
export function cleanPayload(value){
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid record.');
  const data=Object.fromEntries(Object.entries(value).filter(([k])=>!reserved.has(k)));
  if(JSON.stringify(data).length>20000)throw Error('Record too large.');
  return data;
}
export function unpack(row){return {...row.payload,id:row.id,created_date:row.created_date,updated_date:row.updated_date};}
export function ordered(rows,sort='-created_date',limit=100,filters={}){
  const key=sort.replace(/^-/,'');
  const direction=sort.startsWith('-')?-1:1;
  return rows.map(unpack).filter(row=>Object.entries(filters).every(([k,v])=>row[k]===v)).sort((a,b)=>String(a[key]??'').localeCompare(String(b[key]??''))*direction).slice(0,Math.min(1000,Math.max(0,Number(limit)||0)));
}
