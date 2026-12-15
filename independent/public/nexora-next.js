'use strict';
const $=id=>document.getElementById(id);
const entries=[
 ['agent','AI agent: evidence',{task:'evidence',query:'walking'},'Curated evidence only; configured OpenAI needed.'],
 ['document','Document extraction',{task:'document',text:'Medication: DEMO-MED\nResult: fictional result'},'Source-linked exact text extraction; not OCR or clinical interpretation.'],
 ['guardian','Guardian check-ins',{today:'2026-01-03',checkins:[{id:'DEMO-A',due:'2026-01-01',state:'pending'}]},'Review missed check-ins; no actual alerts or fall detection.'],
 ['gramcare','GramCare task queue',{households:[{id:'DEMO-H',barrier:'transport',followUp:'2026-01-04'}]},'Sort fictional access tasks by follow-up date.'],
 ['ecohealth','EcoHealth exposure summary',{samples:[{date:'2026-01-01',pm25:20,temperatureC:25}]},'User-supplied fictional measurements only.'],
 ['equipment','Equipment twin',{asset:'DEMO-PUMP',samples:[1,1,1,2,2,2]},'Staff only; descriptive trend, not RUL.',['admin','operations','clinician']],
 ['pharmacy','Pharmacy forecast',{sku:'DEMO-SKU',dailyUse:[2,2,2,2,2,2,2],stock:3,leadDays:4},'Staff only; trailing mean for review.',['admin','operations','clinician']],
 ['saas','SaaS configuration draft',{facility:'DEMO-FACILITY',edition:'standard',features:['guardian','gramcare']},'Admin only; does not create a tenant or charge.',['admin']],
 ['saas-save','Save encrypted SaaS draft',{facility:'DEMO-FACILITY',edition:'standard',features:['guardian']},'Admin only; requires configured PostgreSQL and encryption key.',['admin']],
 ['saas-list','Read encrypted SaaS drafts',{},'Admin only; organization-scoped read.',['admin']]
];
let actor,busy=false;
function selected(){return entries.find(e=>e[0]===$('tool').value);}
function sync(){$('run').disabled=!actor||busy||!$('consent').checked||!selected();$('example').disabled=busy;$('clear').disabled=busy;}
function example(){const e=selected();if(e){$('payload').value=JSON.stringify(e[2],null,2);$('description').textContent=e[3];}}
$('tool').addEventListener('change',example);$('example').addEventListener('click',example);$('consent').addEventListener('change',sync);
$('clear').addEventListener('click',()=>{$('payload').value='';$('result').textContent='';$('status').textContent='';$('consent').checked=false;sync();});
$('run').addEventListener('click',async()=>{
 if(!actor||busy||!$('consent').checked)return;let b;try{b=JSON.parse($('payload').value);if(!b||typeof b!=='object'||Array.isArray(b))throw Error();}catch{$('status').textContent='Enter a JSON object.';return;}
 const name=selected()[0];busy=true;sync();$('result').textContent='';$('status').textContent='Processing fictional input…';
 try{const r=await fetch('/api/next/'+(name==='document'?'agent':name),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...b,...(name==='document'?{task:'document'}:{}),synthetic:true,consent:true})});const data=await r.json();if(!r.ok)throw Error(data.error||'Unavailable');$('result').textContent=JSON.stringify(data,null,2);$('status').textContent='Preview ready for review.';}catch(e){$('status').textContent=e.message||'Unavailable';}finally{busy=false;sync();}
});
(async()=>{try{const r=await fetch('/api/me',{cache:'no-store'});if(!r.ok)throw Error();actor=await r.json();for(const e of entries.filter(x=>!x[4]||x[4].includes(actor.role))){const opt=document.createElement('option');opt.value=e[0];opt.textContent=e[1];$('tool').append(opt);}$('identity').textContent='Signed in to fictional workspace.';example();}catch{$('identity').textContent='Sign in first to use these tools.';}sync();})();
