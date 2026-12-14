// Synthetic operational knowledge, not clinical guidelines or medical advice.
const records=Object.freeze([
  {id:'OPS-01',title:'Bed admission',tags:'hospital bed admission discharge occupancy',text:'An active admission occupies one bed. Discharge releases the bed. Conflicts must be resolved before retrying.',source:'independent/README.md'},
  {id:'OPS-02',title:'Remote monitoring consent',tags:'wearable device glucose vital consent privacy',text:'Record monitoring consent before accepting readings. Technical validation does not establish clinical validity.',source:'independent/README.md'},
  {id:'OPS-03',title:'Emergency drills',tags:'sos emergency incident ambulance dispatch acknowledgement',text:'Recorded, acknowledged and closed are local workflow states. The preview cannot dispatch an ambulance or verify emergency response.',source:'independent/README.md'},
  {id:'OPS-04',title:'Data migration',tags:'base44 database migration backend export cutover rollback',text:'Migrate synthetic fixtures first; reconcile identities, record counts and consent. Validate backups and rollback before removing the legacy backend.',source:'docs/independent-migration.md'},
  {id:'OPS-05',title:'Inventory planning',tags:'pharmacy inventory stock reorder demand',text:'The stock projection is a deterministic planning estimate, not an approved purchase order or dispensing decision.',source:'independent/README.md'}
]);
export function retrieve(query) {
  if(typeof query!=='string'||query.length>200)throw Error('Enter a short synthetic operational question');
  const terms=[...new Set(query.toLowerCase().match(/[a-z0-9]+/g)||[])].filter(x=>x.length>2);
  return records.map(r=>({r,score:terms.filter(t=>(r.tags+' '+r.title.toLowerCase()).split(/\s+/).includes(t)).length})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.r.id.localeCompare(b.r.id)).slice(0,3).map(x=>x.r);
}
export async function searchKnowledge(query,{model='',fetcher=fetch}={}) {
  const found=retrieve(query);
  if(!found.length)return {status:'insufficient_evidence',source:'local',evidence:[]};
  if(!model)return {status:'retrieved',source:'local',evidence:found};
  // No user query or patient information goes to the model: only the fixed, authored procedure records.
  // The model can only reorder evidence IDs; generated prose is not displayed.
  try{
    const res=await fetcher('http://127.0.0.1:11434/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,prompt:'Return JSON object with ids array containing all supplied record IDs in logical reading order. Do not write advice. Records: '+JSON.stringify(found),stream:false,format:'json'}),signal:AbortSignal.timeout(8000)});
    if(!res.ok)throw Error('Provider error');
    const body=await res.json(), ids=JSON.parse(body.response).ids;
    if(!Array.isArray(ids)||ids.length!==found.length||new Set(ids).size!==ids.length||ids.some(id=>!found.some(r=>r.id===id)))throw Error('Invalid evidence IDs');
    return {status:'retrieved',source:'local_with_ollama_ordering',evidence:ids.map(id=>found.find(r=>r.id===id))};
  }catch{return {status:'retrieved',source:'local_provider_unavailable',evidence:found};}
}
