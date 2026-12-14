import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const token=x=>typeof x==='string'&&x.length>0&&x.length<=512;
const hash=x=>createHash('sha256').update(x).digest('hex');
// Expected manifests contain opaque row identifiers only, no record bodies or credentials.
export function reconcile(source,target){
 if(source?.schema!=='nexora.reconciliation.v1'||target?.schema!=='nexora.reconciliation.v1'||!Array.isArray(source.rows)||!Array.isArray(target.rows))throw Error('Invalid reconciliation manifests');
 const group=rows=>{
  const map=new Map(),counts=new Map();
  for(const row of rows){
   if(!row||Object.keys(row).some(k=>!['entity','sourceId','ownerRef','contentDigest'].includes(k))||!token(row.entity)||!token(row.sourceId)||!token(row.ownerRef)||!/^([a-f0-9]{64})$/.test(row.contentDigest||''))throw Error('Manifest rows must contain opaque IDs and SHA-256 digests only');
   const key=hash(JSON.stringify([row.entity,row.sourceId]));
   if(map.has(key))throw Error('Duplicate source row in manifest');
   map.set(key,row);counts.set(row.entity,(counts.get(row.entity)||0)+1);
  }return {map,counts};
 };
 const a=group(source.rows),b=group(target.rows),totals={missing:0,unexpected:0,ownerMismatch:0,digestMismatch:0,matched:0};
 for(const [key,row] of a.map){const other=b.map.get(key);if(!other){totals.missing++;continue;}const owner=row.ownerRef===other.ownerRef,content=row.contentDigest===other.contentDigest;if(!owner)totals.ownerMismatch++;if(!content)totals.digestMismatch++;if(owner&&content)totals.matched++;}
 for(const key of b.map.keys())if(!a.map.has(key))totals.unexpected++;
 const entities=[...new Set([...a.counts.keys(),...b.counts.keys()])].sort().map(entity=>({entity,source:a.counts.get(entity)||0,target:b.counts.get(entity)||0}));
 return {entities,...totals,pass:totals.matched===source.rows.length&&totals.unexpected===0};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{const [s,t]=process.argv.slice(2);if(!s||!t)throw Error('Two local manifest paths required');for(const p of [s,t])if((await stat(p)).size>50000000)throw Error('Manifest too large');const report=reconcile(JSON.parse(await readFile(s,'utf8')),JSON.parse(await readFile(t,'utf8')));console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=2;}
 catch{console.error('Reconciliation failed: check local manifest format and permissions. No record content emitted.');process.exitCode=2;}
}
