const $=id=>document.getElementById(id);
const status=s=>{$('status').textContent=s;};
const api=async(path,body)=>{
  const r=await fetch('/api/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await r.json();if(!r.ok)throw Error(data.error||'Request failed');return data;
};
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
const choice=(name,options)=>{const input=el('select');input.name=name;input.required=true;for(const [value,label] of options){const o=el('option',label);o.value=value;input.append(o);}return input;};
const field=(name,type='text')=>{const x=el('input');x.name=name;x.type=type;x.required=true;if(type==='number')x.step='any';return x;};
function form(title,path,fields,convert=x=>x,showResult=false){
  const f=el('form');f.append(el('h3',title));
  for(const [label,input] of fields){const l=el('label',label);l.append(input);f.append(l);}
  f.append(el('button','Save'));f.addEventListener('submit',async e=>{e.preventDefault();try{const result=await api(path,convert(Object.fromEntries(new FormData(f))));if(showResult){f.querySelector('pre')?.remove();f.append(el('pre',JSON.stringify(result,null,2)));status('Completed.');}else{status('Saved.');await refresh();}}catch(e){status(e.message);}});$('forms').append(f);
}
let me;
async function refresh(){
  me=await api('me');const d=await api('workspace');
  $('login').hidden=true;$('workspace').hidden=false;$('identity').textContent=me.org+' · '+me.role;
  $('metrics').replaceChildren();$('forms').replaceChildren();$('records').replaceChildren();
  for(const [label,value] of [['Visible people/pets',d.patients.length],['Occupied beds (visible)',d.beds.filter(x=>x.admission_id).length],['Recorded incidents (visible)',d.incidents.length],['Stock plans (visible)',d.inventory.length]]){const a=el('article');a.append(el('h3',label),el('strong',String(value)));$('metrics').append(a);}
  const is=(...roles)=>roles.includes(me.role);
  const patients=()=>choice('patientId',d.patients.map(p=>[p.id,p.alias+' ('+p.subject+')']));
  if(is('admin','clinician','nurse')){
    form('Create synthetic patient','patients',[['Alias',field('alias')],['Subject',choice('subject',[['human','Human'],['pet','Pet']])]]);
    form('Record monitoring consent','consent',[['Patient',patients()],['Consent',choice('active',[['true','Recorded as active'],['false','Withdrawn']])]],x=>({...x,purpose:'remote_monitoring',active:x.active==='true'}));
    form('Manual demo reading','vitals',[['Patient',patients()],['Type',choice('type',[['heart_rate','Heart rate'],['spo2','SpO2'],['glucose','Glucose'],['temperature','Temperature']])],['Value',field('value','number')],['Unit',choice('unit',[['bpm','bpm'],['%','%'],['mg/dL','mg/dL'],['mmol/L','mmol/L'],['C','C']])]],x=>({...x,value:Number(x.value)}));
  }
  if(is('admin','clinician')){
    form('Record data exchange consent','consent',[['Patient',patients()],['Consent',choice('active',[['true','Recorded as active'],['false','Withdrawn']])]],x=>({...x,purpose:'data_exchange',active:x.active==='true'}));
    form('FHIR export preview','fhir/export',[['Human patient',choice('patientId',d.patients.filter(p=>p.subject==='human').map(p=>[p.id,p.alias]))]],x=>x,true);
  }
  if(is('admin')){
    const fixture=Object.assign(el('textarea'),{name:'fixture',required:true,rows:5,placeholder:'Paste synthetic fixture JSON from independent/fixtures/demo.json'});
    form('Synthetic migration dry-run / import','migration/fixture',[['Fixture JSON',fixture],['Mode',choice('dryRun',[['true','Dry run'],['false','Commit fixture']])]],x=>({...JSON.parse(x.fixture),dryRun:x.dryRun==='true'}),true);
    form('Register synthetic device','devices',[['Patient',patients()],['Ed25519 public key PEM',Object.assign(el('textarea'),{name:'publicKey',required:true,rows:4})]]);
    form('Disable device','devices/disable',[['Device',choice('id',d.devices.filter(x=>x.enabled).map(x=>[x.id,x.id]))]]);
  }
  form('Operational knowledge search (no medical advice)','knowledge',[['Synthetic question',field('query')]],x=>x,true);
  if(is('admin','operations'))form('Create bed','beds',[['Label',field('label')]]);
  if(is('admin','operations','nurse')){
    form('Register OPD queue ticket','queue',[['Patient',choice('patientId',d.patients.filter(p=>p.subject==='human').map(p=>[p.id,p.alias]))],['Department',field('department')]]);
    const tickets=d.queue.filter(q=>q.state!=='completed');
    form('Advance queue ticket','queue/advance',[['Ticket',choice('id',tickets.map(q=>[q.id,q.department+' · '+q.state+' · '+q.id.slice(0,8)]))]],x=>({...x,state:tickets.find(q=>q.id===x.id)?.state==='waiting'?'in_service':'completed'}));
    form('Admit human patient','admissions',[['Patient',choice('patientId',d.patients.filter(p=>p.subject==='human').map(p=>[p.id,p.alias]))],['Available bed',choice('bedId',d.beds.filter(b=>!b.admission_id).map(b=>[b.id,b.label]))]]);
    form('Discharge','discharge',[['Active admission',choice('id',d.beds.filter(b=>b.admission_id).map(b=>[b.admission_id,b.label]))]]);
    form('Record incident (no dispatch)','incidents',[['Label',field('label')],['Category',choice('category',['workplace','household','environment','emergency_drill'].map(x=>[x,x]))]]);
    const open=d.incidents.filter(i=>i.state!=='closed');
    form('Advance incident','incidents/advance',[['Incident',choice('id',open.map(i=>[i.id,i.label+' · '+i.state]))]],x=>({...x,state:open.find(i=>i.id===x.id)?.state==='recorded'?'acknowledged':'closed'}));
  }
  if(is('admin','pharmacist'))form('Inventory planning','inventory',[['SKU',field('sku')],['Quantity',field('quantity','number')],['Daily use',field('dailyUse','number')],['Lead days',field('leadDays','number')]],x=>({...x,quantity:Number(x.quantity),dailyUse:Number(x.dailyUse),leadDays:Number(x.leadDays)}));
  for(const [key,value] of Object.entries(d)){const a=el('article');a.append(el('h3',key),el('pre',JSON.stringify(value,null,2)));$('records').append(a);}
}
$('signin').addEventListener('submit',async e=>{e.preventDefault();try{await api('login',Object.fromEntries(new FormData(e.target)));e.target.reset();await refresh();status('Signed in.');}catch(e){status(e.message);}});
$('signout').addEventListener('click',async()=>{try{await api('logout',{});$('workspace').hidden=true;$('records').replaceChildren();$('forms').replaceChildren();$('metrics').replaceChildren();$('identity').textContent='';$('login').hidden=false;status('Signed out.');}catch(e){status(e.message);}});
refresh().catch(()=>{});
