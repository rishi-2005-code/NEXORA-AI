import { readFile,writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { requireThat } from './core.mjs';
import { validate } from './personal-records.mjs';
const supported=['Household','MedicalID','Appointment','Vital','CareLink','BloodDonor','Responder','Order','AyushRecord'];
const metadata=new Set(['id','created_date','updated_date','created_by','created_by_id','is_sample']);
const safeId=(kind,id)=>'demo-'+createHash('sha256').update(kind+':'+id).digest('hex').slice(0,32);
export function convertLegacyFixture(input){
 requireThat(input?.schema==='nexora.base44.synthetic.export.v1'&&input.synthetic===true&&typeof input.owner==='string'&&input.owner.startsWith('demo-')&&input.entities&&typeof input.entities==='object'&&!Array.isArray(input.entities),400,'Explicit fictional single-owner export required');
 const records=[],issues=[],counts={},seen=new Set();
 for(const [kind,rows] of Object.entries(input.entities)){
  requireThat(Array.isArray(rows),400,'Entity arrays required');
  counts[kind]={source:rows.length,converted:0,blocked:0};
  for(let index=0;index<rows.length;index++){
   const row=rows[index];
   try{
    requireThat(supported.includes(kind),400,'Entity not mapped');
    requireThat(row&&typeof row==='object'&&!Array.isArray(row)&&typeof row.id==='string'&&row.id.startsWith('demo-')&&row.created_by_id===input.owner,400,'Fictional source ID and matching explicit owner required');
    const sourceId=safeId(kind,row.id), key=kind+':'+sourceId;
    requireThat(!seen.has(key),400,'Duplicate source row');
    requireThat(typeof row.created_date==='string'&&Number.isFinite(Date.parse(row.created_date)),400,'Missing source timestamp');
    const data=Object.fromEntries(Object.entries(row).filter(([k])=>!metadata.has(k)));
    // Never silently downgrade confirmed appointments, actual orders, uploaded prescriptions or hospital-scoped rows.
    validate(kind,data);
    records.push({kind,sourceId,data,createdAt:new Date(row.created_date).toISOString()});seen.add(key);counts[kind].converted++;
   }catch(e){counts[kind].blocked++;issues.push({kind,index,reason:e.message});}
  }
 }
 return {fixture:{schema:'nexora.personal.synthetic.v1',synthetic:true,records},report:{counts,issues,sourceTotal:Object.values(counts).reduce((s,x)=>s+x.source,0),converted:records.length,blocked:issues.length}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [source,target]=process.argv.slice(2);
 if(!source||!target)throw Error('Usage: node independent/legacy-fixture.mjs fictional-export.json output.json');
 const result=convertLegacyFixture(JSON.parse(await readFile(source,'utf8')));
 console.log(JSON.stringify(result.report,null,2));
 if(result.report.blocked){process.exitCode=2;console.error('No fixture written: reconcile blocked rows first.');}
 else if(result.fixture.records.length>100){process.exitCode=2;console.error('No fixture written: split into batches of at most 100 records.');}
 else await writeFile(target,JSON.stringify(result.fixture,null,2)+'\n',{flag:'wx',mode:0o600});
}
