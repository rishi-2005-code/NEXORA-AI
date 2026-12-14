import { randomUUID, createHash } from 'node:crypto';
import { requireThat, clean } from './core.mjs';
const now=()=>new Date().toISOString();
const str=(max=500)=>x=>typeof x==='string'&&x.length<=max;
const one=(...v)=>x=>v.includes(x);
const num=(a,b)=>x=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
const bool=x=>typeof x==='boolean';
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x));
const subject=one('human','pet');
const schemas={
 Household:{required:['name','kind'],fields:{name:str(120),kind:subject,relation:str(),blood_type:str(20),conditions:str(2000),medications:str(2000),emergency_contact:str(100)}},
 MedicalID:{required:['full_name'],fields:{full_name:str(120),blood_type:str(20),allergies:str(2000),conditions:str(2000),emergency_contact:str(100),pet_breed:str(120),pet_meds:str(2000),vet_contact:str(100)}},
 Appointment:{required:['patient_name','subject','type','date','time','status'],fields:{patient_name:str(120),subject,type:one('in-person','video'),specialty:str(120),date,time:str(40),status:one('requested')}},
 Vital:{required:['subject','type','value','unit','source'],fields:{subject,type:one('heart_rate','spo2','steps','fall'),value:num(0,1000000),unit:str(15),source:one('manual','watch')}},
 CareLink:{required:['ward_name'],fields:{ward_name:str(120),relation:str(),phone:str(100),city:str(120),upi_id:str(100),medication_adherence:num(0,100),last_vitals_checkin:date,sos_triggered:one(false)}},
 BloodDonor:{required:['name','blood_type'],fields:{name:str(120),blood_type:one('A+','A-','B+','B-','AB+','AB-','O+','O-'),city:str(120),phone:str(100),available:bool}},
 Responder:{required:['name','profession'],fields:{name:str(120),profession:str(120),certifications:str(),city:str(120),phone:str(100),available:bool}},
 Order:{required:['subject','medicine','quantity','status'],fields:{subject,medicine:str(120),quantity:x=>Number.isSafeInteger(x)&&x>=1&&x<=100,status:one('draft'),address:str(500)}},
 AyushRecord:{required:['system','concern'],fields:{system:one('ayurveda','yoga','unani','siddha','homeopathy'),concern:str(1500),remedy:str(1500),practitioner:str(120),notes:str(2000),date}}
};
export function validate(kind,data,partial=false){
 requireThat(Object.hasOwn(schemas,kind)&&data&&typeof data==='object'&&!Array.isArray(data),400,'Unsupported personal record.');
 const s=schemas[kind];for(const [k,v] of Object.entries(data))requireThat(Object.hasOwn(s.fields,k)&&s.fields[k](v),400,'Invalid field: '+k);
 if(!partial)for(const k of s.required)requireThat(Object.hasOwn(data,k)&&(typeof data[k]!=='string'||data[k].trim()),400,'Required field: '+k);
 if(kind==='Vital'&&!partial){const units={heart_rate:'bpm',spo2:'%',steps:'steps',fall:''};requireThat(data.unit===units[data.type]&&(data.type==='heart_rate'?Number.isSafeInteger(data.value)&&data.value>0:data.type==='spo2'?data.value>0&&data.value<=100:data.type==='steps'?Number.isSafeInteger(data.value):data.value===1),400,'Invalid reading format');}
 return data;
}
export function personalRecords(db){
 db.exec(`CREATE TABLE IF NOT EXISTS personal_records(id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS personal_owner_kind ON personal_records(owner,kind,created_at);
 CREATE TABLE IF NOT EXISTS personal_imports(owner TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL, source_id TEXT NOT NULL, target_id TEXT NOT NULL REFERENCES personal_records(id) ON DELETE CASCADE, fingerprint TEXT NOT NULL, PRIMARY KEY(owner,kind,source_id));`);
 const get=(s,...a)=>db.prepare(s).get(...a),all=(s,...a)=>db.prepare(s).all(...a),run=(s,...a)=>db.prepare(s).run(...a);
 const shape=r=>({...JSON.parse(r.data),id:r.id,created_date:r.created_at,updated_date:r.updated_at});
 const check=(a,k)=>requireThat(a?.id&&Object.hasOwn(schemas,k),400,'Unsupported record type');
 const list=(a,b)=>{check(a,b.kind);const limit=b.limit??100,filter=b.filter??{};requireThat(Number.isInteger(limit)&&limit>=1&&limit<=200,400,'Invalid limit');requireThat(filter&&typeof filter==='object'&&!Array.isArray(filter)&&Object.keys(filter).every(k=>k==='subject')&&(!Object.hasOwn(filter,'subject')||subject(filter.subject)),400,'Unsupported filter');return all("SELECT * FROM personal_records WHERE owner=? AND kind=? AND (? IS NULL OR json_extract(data,'$.subject')=?) ORDER BY created_at DESC,id DESC LIMIT ?",a.id,b.kind,filter.subject??null,filter.subject??null,limit).map(shape);};
 const create=(a,b)=>{check(a,b.kind);const data=validate(b.kind,b.data),id=randomUUID(),t=now();run('INSERT INTO personal_records VALUES(?,?,?,?,?,?)',id,a.id,b.kind,JSON.stringify(data),t,t);return shape(get('SELECT * FROM personal_records WHERE id=?',id));};
 const update=(a,b)=>{check(a,b.kind);const row=get('SELECT * FROM personal_records WHERE owner=? AND kind=? AND id=?',a.id,b.kind,b.id);requireThat(row,404,'Record not found');validate(b.kind,b.data,true);const data=validate(b.kind,{...JSON.parse(row.data),...b.data});run('UPDATE personal_records SET data=?,updated_at=? WHERE owner=? AND id=?',JSON.stringify(data),now(),a.id,b.id);return shape(get('SELECT * FROM personal_records WHERE owner=? AND id=?',a.id,b.id));};
 const remove=(a,b)=>{check(a,b.kind);requireThat(run('DELETE FROM personal_records WHERE owner=? AND kind=? AND id=?',a.id,b.kind,b.id).changes===1,404,'Record not found');return {ok:true};};
 const exportMine=a=>({schema:'nexora.personal.synthetic.v1',synthetic:true,records:all('SELECT * FROM personal_records WHERE owner=? ORDER BY kind,created_at,id',a.id).map(r=>({kind:r.kind,sourceId:'demo-'+r.id,data:JSON.parse(r.data),createdAt:r.created_at}))});
 const importMine=(a,b)=>{
  requireThat(b?.schema==='nexora.personal.synthetic.v1'&&b.synthetic===true&&typeof b.dryRun==='boolean'&&Array.isArray(b.records)&&b.records.length<=100,400,'Explicit synthetic fixture of up to 100 rows required');
  db.exec('BEGIN IMMEDIATE');try{let created=0,unchanged=0;const seen=new Set();
   for(const row of b.records){requireThat(row&&Object.keys(row).every(k=>['kind','sourceId','data','createdAt'].includes(k)),400,'Invalid fixture row');check(a,row.kind);const source=clean(row.sourceId,140);requireThat(source.startsWith('demo-')&&!seen.has(row.kind+':'+source),400,'Duplicate or non-demo source ID');seen.add(row.kind+':'+source);const data=validate(row.kind,row.data),createdAt=row.createdAt??null;requireThat(createdAt===null||(typeof createdAt==='string'&&Number.isFinite(Date.parse(createdAt))),400,'Invalid source timestamp');
    const fingerprint=createHash('sha256').update(JSON.stringify([row.kind,Object.entries(data).sort(([a],[b])=>a.localeCompare(b)),createdAt])).digest('hex');
    const previous=get('SELECT * FROM personal_imports WHERE owner=? AND kind=? AND source_id=?',a.id,row.kind,source);
    if(previous){requireThat(previous.fingerprint===fingerprint,409,'Source row changed; reconcile first');unchanged++;continue;}
    created++;if(!b.dryRun){const id=randomUUID(),t=now();run('INSERT INTO personal_records VALUES(?,?,?,?,?,?)',id,a.id,row.kind,JSON.stringify(data),createdAt===null?t:new Date(createdAt).toISOString(),t);run('INSERT INTO personal_imports VALUES(?,?,?,?,?)',a.id,row.kind,source,id,fingerprint);}
   }db.exec('COMMIT');return {created,unchanged,dryRun:b.dryRun};
  }catch(e){db.exec('ROLLBACK');throw e;}
 };
 return {list,create,update,remove,exportMine,importMine};
}
