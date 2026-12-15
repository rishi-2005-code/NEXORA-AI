'use strict';
const $=id=>document.getElementById(id);
const buttons=['evidence','scribe','fixture','passport'];
let actor=null,busy=false;
function sync(){for(const id of buttons)$(id).disabled=!actor||busy||!$('consent').checked;}
$('consent').addEventListener('change',sync);sync();
(async()=>{try{const r=await fetch('/api/me',{cache:'no-store'});if(!r.ok)throw Error();actor=await r.json();$('identity').textContent='Signed in to fictional workspace.';$('scribe-panel').hidden=!['admin','clinician'].includes(actor.role);sync();}catch{$('identity').textContent='Sign in to use these tools.';}})();
async function run(path,body){
 if(!actor||busy||!$('consent').checked)return;
 busy=true;sync();$('result').textContent='';$('status').textContent='Processing fictional request…';
 try{const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,synthetic:true,consent:true})});const data=await r.json();if(!r.ok)throw Error(data.error||'Request unavailable');$('result').textContent=JSON.stringify(data,null,2);$('status').textContent='Preview ready. Review before use.';}
 catch(e){$('status').textContent=e.message||'Request unavailable';}finally{busy=false;sync();}
}
$('evidence').addEventListener('click',()=>run('advanced/evidence',{subject:'human',query:$('question').value}));
$('scribe').addEventListener('click',()=>run('advanced/scribe',{lines:$('transcript').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)}));
$('fixture').addEventListener('click',()=>{try{run('priority/wearable',JSON.parse($('wearable').value));}catch{$('status').textContent='Invalid JSON fixture';}});
$('passport').addEventListener('click',()=>run('priority/passport',Object.fromEntries(['alias','allergies','medications','contactNote'].map(k=>[k,$(k).value]))));
$('clear').addEventListener('click',()=>{if(busy)return;for(const id of ['question','transcript','wearable','alias','allergies','medications','contactNote','result','status']){const el=$(id);if('value'in el)el.value='';else el.textContent='';}$('consent').checked=false;sync();});
