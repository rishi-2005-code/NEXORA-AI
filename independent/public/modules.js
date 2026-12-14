const $=id=>document.getElementById(id);
const status=t=>{$('status').textContent=t;};
const api=async(path,body)=>{const r=await fetch('/api/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d;};
let epoch=0,busy=false,latest=null;
const query=new URLSearchParams(location.search), initial=query.get('mode');
if(['ayush','snakebite','review'].includes(initial))$('mode').value=initial;
if(query.get('reviewMode')==='graph')$('reviewMode').value='graph';
function clear(){epoch++;latest=null;$('output').textContent='';$('result').hidden=true;$('download').hidden=true;$('consent').checked=false;}
function mode(){const current=$('mode').value;for(const x of ['ayush','snakebite','review'])$(x).hidden=x!==current;$('emergency').hidden=current!=='snakebite';clear();}
function reset(){clear();for(const id of ['concern','description','records'])$(id).value='';}
async function check(){await api('me');$('login').hidden=true;$('workspace').hidden=false;}
$('signin').addEventListener('submit',async e=>{e.preventDefault();try{await api('login',Object.fromEntries(new FormData(e.target)));e.target.reset();await check();status('Signed in.');}catch(e){status(e.message);}});
$('signout').addEventListener('click',async()=>{try{await api('logout',{});reset();$('workspace').hidden=true;$('login').hidden=false;status('Signed out.');}catch(e){status(e.message);}});
$('mode').addEventListener('change',mode);$('clear').addEventListener('click',reset);
$('download').addEventListener('click',()=>{if(!latest)return;const u=URL.createObjectURL(new Blob([JSON.stringify(latest,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='nexora-fictional-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});
$('request').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!$('consent').checked)return;
 const current=$('mode').value;let body={consent:true,synthetic:true},path=current;
 try{
  if(current==='ayush')Object.assign(body,{system:$('system').value,concern:$('concern').value});
  if(current==='snakebite')body.description=$('description').value;
  if(current==='review'){path='health-review';let records=JSON.parse($('records').value);if(!Array.isArray(records)&&records?.records){if(!['human','pet'].includes(records.subject))throw Error('Invalid subject in imported review');$('subject').value=records.subject;records=records.records;}Object.assign(body,{subject:$('subject').value,mode:$('reviewMode').value,records});}
 }catch(e){status('Invalid fictional records: '+e.message);return;}
 clear();const requestEpoch=epoch;busy=true;$('submit').disabled=true;status('Requesting OpenAI…');
 try{const data=await api(path,body);if(epoch!==requestEpoch)return;latest=current==='review'?data:null;$('output').textContent=data.answer||JSON.stringify(data,null,2);$('result').hidden=false;$('download').hidden=!latest;status('Completed; verify the output.');}
 catch(e){if(epoch===requestEpoch)status(e.message);}
 finally{busy=false;$('submit').disabled=false;}
});
mode();check().catch(()=>{});
