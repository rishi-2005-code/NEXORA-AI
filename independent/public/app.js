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
  if(is('admin','clinician','lab','radiology'))d.interoperabilityInbox=await api('interop/inbox');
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
  if(is('admin','clinician')){
    form('FHIR sandbox capability check','partners/fhir/capability',[],()=>({synthetic:true,consent:true}),true);
    form('Fictional HL7 observation preview','partners/hl7/preview',[['Fictional HL7 message',Object.assign(el('textarea'),{name:'message',rows:6,required:true})]],x=>({...x,synthetic:true,consent:true}),true);
    form('Fictional DICOM metadata preview','partners/dicom/preview',[['Fictional DICOM JSON metadata',Object.assign(el('textarea'),{name:'metadata',rows:6,required:true})]],x=>({metadata:JSON.parse(x.metadata),synthetic:true,consent:true}),true);
  }
  if(is('admin','clinician','lab','radiology')){
    const kinds=is('admin','clinician')?['fhir','hl7','dicom']:is('lab')?['hl7']:['dicom'];
    const patientPicker=is('lab','radiology')?field('patientId'):choice('patientId',d.patients.filter(p=>p.subject==='human').map(p=>[p.id,p.alias]));
    const confirmSynthetic=()=>Object.assign(el('input'),{type:'checkbox',name:'confirmSynthetic',required:true});
    form('Stage fictional partner message (data exchange consent required)','interop/stage',[['Patient ID',patientPicker],['Protocol',choice('kind',kinds.map(x=>[x,x]))],['FHIR bundle / HL7 text / DICOM JSON {sourceId,studies}',Object.assign(el('textarea'),{name:'payload',rows:7,required:true})],['I confirm fictional data only and authorized staging',confirmSynthetic()]],x=>({patientId:x.patientId,kind:x.kind,synthetic:x.confirmSynthetic==='on',consent:x.confirmSynthetic==='on',...(x.kind==='hl7'?{message:x.payload}:x.kind==='fhir'?{bundle:JSON.parse(x.payload)}:(()=>{const p=JSON.parse(x.payload);return {sourceId:p.sourceId,studies:p.studies};})())}),true);
    if(is('admin','clinician')){
      const pending=d.interoperabilityInbox.filter(x=>x.state==='pending_review'&&x.created_by!==me.id);
      form('Review staged exchange (not clinical import)','interop/review',[['Message',choice('id',pending.map(x=>[x.id,x.kind+' · '+x.source_id]))],['Decision',choice('decision',[['accepted','Accept staging record'],['rejected','Reject']])]]);
      form('Send authored fictional FHIR transaction to configured sandbox','interop/fhir/transaction',[['DEMO run identifier',field('runId')],['I authorize sending the authored fictional test fixture',confirmSynthetic()]],x=>({runId:x.runId,synthetic:x.confirmSynthetic==='on',consent:x.confirmSynthetic==='on'}),true);
    }
    if(is('admin','clinician','radiology'))form('DICOMweb sandbox study lookup','interop/dicom/qido',[['StudyInstanceUID',field('studyInstanceUid')],['I confirm an authorized synthetic sandbox study',confirmSynthetic()]],x=>({studyInstanceUid:x.studyInstanceUid,synthetic:x.confirmSynthetic==='on',consent:x.confirmSynthetic==='on'}),true);
  }
  const advancedKinds=[...(is('admin','operations')?['equipment','exposure','occupational','emergency_drill']:[]),...(is('admin','pharmacist')?['pharmacy_batch']:[]),...(is('admin')?['organization']:[]),...(is('admin','clinician','nurse')?['wearable']:[])];
  if(advancedKinds.length){
    form('Save advanced fictional record (see docs/advanced-workstreams.md)','advanced/save',[['Kind',choice('kind',advancedKinds.map(k=>[k,k]))],['DEMO reference',field('ref')],['JSON data',Object.assign(el('textarea'),{name:'data',rows:6,required:true})]],x=>({kind:x.kind,ref:x.ref,data:JSON.parse(x.data),synthetic:true}),true);
    form('List advanced records','advanced/list',[['Kind',choice('kind',advancedKinds.map(k=>[k,k]))]],x=>x,true);
  }
  if(is('admin','pharmacist'))form('Place fictional pharmacy batch on recall hold','advanced/pharmacy/recall',[['Batch record ID',field('id')],['Recall reason',field('reason')]],x=>x,true);
  if(is('admin','operations')){
    d.commandCentre=await api('advanced/dashboard');
    d.qualityDashboard=await api('quality/dashboard');
    const work=(await api('quality/list',{limit:50})).items, operators=await api('quality/operators');
    d.qualityWork=work;
    for(const [label,value] of [['Open quality work',d.qualityDashboard.open],['Overdue quality work',d.qualityDashboard.overdue],['Closed within SLA',d.qualityDashboard.closedOnTime]]){const a=el('article');a.append(el('h3',label),el('strong',String(value)));$('metrics').append(a);}
    const workChoice=(rows)=>choice('id',rows.map(w=>[w.id,w.ref+' · '+w.title+' · '+w.state]));
    const note=()=>Object.assign(el('textarea'),{name:'note',rows:3,required:true,maxLength:500});
    const change=(x,state)=>({...x,state,version:work.find(w=>w.id===x.id)?.version,synthetic:true});
    form('Create fictional industrial work order','quality/create',[['DEMO reference',field('ref')],['Title',field('title')],['Category',choice('kind',['equipment_maintenance','quality_incident','supplier_issue','facility_safety','service_improvement'].map(k=>[k,k.replaceAll('_',' ')]))],['Priority',choice('priority',['urgent','high','normal','low'].map(k=>[k,k]))]],x=>({...x,synthetic:true}));
    form('Assign work order','quality/advance',[['Open work',workChoice(work.filter(w=>w.state==='open'))],['Operator',choice('assignee',operators.map(u=>[u.id,u.email]))],['Assignment note',note()]],x=>change(x,'assigned'));
    form('Start assigned work','quality/advance',[['Assigned work',workChoice(work.filter(w=>w.state==='assigned'&&w.assignee===me.id))],['Action note',note()]],x=>change(x,'in_progress'));
    form('Submit corrective action for independent review','quality/advance',[['Work in progress',workChoice(work.filter(w=>w.state==='in_progress'&&w.assignee===me.id))],['Resolution and verification evidence summary',note()]],x=>change(x,'pending_review'));
    form('Independent quality review','quality/advance',[['Pending work',workChoice(work.filter(w=>w.state==='pending_review'&&w.assignee!==me.id&&w.creator!==me.id))],['Decision',choice('state',[['closed','Approve and close'],['in_progress','Return for rework']])],['Review note',note()]],x=>change(x,x.state));
    form('Work order audit history','quality/history',[['Work',workChoice(work)]],x=>x,true);
    form('List quality work (paginated)','quality/list',[['Offset',field('offset','number')]],x=>({limit:50,offset:Number(x.offset)}),true);

    form('Advance emergency drill only (no delivery)','advanced/drill',[['Drill ID',field('id')],['State',choice('state',['cancelled','acknowledged','escalated','closed'].map(x=>[x,x]))]],x=>x,true);
  }
  if(is('admin','clinician','nurse'))form('Historical patient digital twin (no prediction)','advanced/timeline',[['Patient',choice('patientId',d.patients.map(p=>[p.id,p.alias]))]],x=>x,true);
  if(is('admin','clinician','pharmacist'))form('Fictional medication reconciliation (not interaction screening)','advanced/medication-reconcile',[['Reported items, one per line',Object.assign(el('textarea'),{name:'reported',rows:4})],['Recorded items, one per line',Object.assign(el('textarea'),{name:'recorded',rows:4})]],x=>({synthetic:true,reported:x.reported.split('\n').map(s=>s.trim()).filter(Boolean),recorded:x.recorded.split('\n').map(s=>s.trim()).filter(Boolean)}),true);
  const aiConsent=()=>Object.assign(el('input'),{type:'checkbox',name:'confirm',required:true});
  form('Curated human health evidence (fictional question)','advanced/evidence',[['Question',field('query')],['I consent to fictional-data OpenAI processing',aiConsent()]],x=>({subject:'human',query:x.query,synthetic:x.confirm==='on',consent:x.confirm==='on'}),true);
  if(is('admin','clinician'))form('Extract draft from fictional transcript (no audio)','advanced/scribe',[['Transcript, one line per speaker turn',Object.assign(el('textarea'),{name:'lines',rows:8,required:true})],['I consent to fictional-data OpenAI processing',aiConsent()]],x=>({lines:x.lines.split('\n').map(s=>s.trim()).filter(Boolean),synthetic:x.confirm==='on',consent:x.confirm==='on'}),true);
  if(is('admin','clinician')){
    form('ABDM document structural preflight (not profile validation)','interop/india/preflight',[['Fictional bundle JSON',Object.assign(el('textarea'),{name:'bundle',rows:6,required:true})],['Confirm fictional authorized input',aiConsent()]],x=>({bundle:JSON.parse(x.bundle),synthetic:x.confirm==='on',consent:x.confirm==='on'}),true);
    form('SMART on FHIR sandbox discovery','interop/smart/discover',[['Confirm authorized sandbox lookup',aiConsent()]],x=>({synthetic:x.confirm==='on',consent:x.confirm==='on'}),true);
  }
  if(is('admin')){
    form('Generate signed audit checkpoint (save externally)','audit/anchor',[],()=>({}),true);
    form('Verify external audit checkpoint','audit/anchor/verify',[['Checkpoint JSON',Object.assign(el('textarea'),{name:'anchor',rows:6,required:true})]],x=>JSON.parse(x.anchor),true);
  }
  form('Operational knowledge search (no medical advice)','knowledge',[['Synthetic question',field('query')]],x=>x,true);
  if(is('admin','operations'))form('Create bed','beds',[['Label',field('label')]]);
  if(is('admin','operations','nurse')){
    form('Register OPD queue ticket','queue',[['Patient',choice('patientId',d.patients.filter(p=>p.subject==='human').map(p=>[p.id,p.alias]))],['Department',field('department')]]);
    const tickets=d.queue.filter(q=>q.state!=='completed');
    form('Advance queue ticket','queue/advance',[['Ticket',choice('id',tickets.map(q=>[q.id,q.department+' · '+q.state+' · '+q.id.slice(0,8)]))]],x=>({...x,state:tickets.find(q=>q.id===x.id)?.state==='waiting'?'in_service':'completed'}));
    form('Admit human patient','admissions',[['Patient',choice('patientId',d.patients.filter(p=>p.subject==='human').map(p=>[p.id,p.alias]))],['Available bed',choice('bedId',d.beds.filter(b=>!b.admission_id).map(b=>[b.id,b.label]))]]);
    form('Transfer admission','transfer',[['Admission',choice('id',d.beds.filter(b=>b.admission_id).map(b=>[b.admission_id,b.label]))],['Available bed',choice('bedId',d.beds.filter(b=>!b.admission_id).map(b=>[b.id,b.label]))]]);
    form('Discharge','discharge',[['Active admission',choice('id',d.beds.filter(b=>b.admission_id).map(b=>[b.admission_id,b.label]))]]);
    form('Record incident (no dispatch)','incidents',[['Label',field('label')],['Category',choice('category',['workplace','household','environment','emergency_drill'].map(x=>[x,x]))]]);
    const open=d.incidents.filter(i=>i.state!=='closed');
    form('Advance incident','incidents/advance',[['Incident',choice('id',open.map(i=>[i.id,i.label+' · '+i.state]))]],x=>({...x,state:open.find(i=>i.id===x.id)?.state==='recorded'?'acknowledged':'closed'}));
  }
  const humanPatients=()=>choice('patientId',d.patients.filter(p=>p.subject==='human').map(p=>[p.id,p.alias]));
  const textArea=name=>Object.assign(el('textarea'),{name,rows:4,required:true});
  if(is('admin','clinician','nurse'))form('Draft fictional clinical note','hospital/note',[['Patient',humanPatients()],['Note',textArea('body')]]);
  if(is('admin','clinician')){
    form('Sign own draft note','hospital/note/sign',[['Draft',choice('id',d.notes.filter(n=>n.state==='draft'&&n.author===me.id).map(n=>[n.id,n.id.slice(0,8)]))]]);
    form('Order fictional diagnostic','hospital/diagnostic',[['Patient',humanPatients()],['Kind',choice('kind',[['lab','Lab'],['radiology','Radiology']])],['Order label',field('label')]]);
  }
  if(is('admin','clinician','lab','radiology')){
    const pending=d.diagnostics.filter(q=>q.state==='ordered');
    form('Receive specimen / imaging work','hospital/diagnostic/advance',[['Order',choice('id',pending.map(q=>[q.id,q.kind+' · '+q.label]))]],x=>({...x,state:'received'}));
    const received=d.diagnostics.filter(q=>q.state==='received');
    form('Enter fictional diagnostic report','hospital/diagnostic/advance',[['Order',choice('id',received.map(q=>[q.id,q.label]))],['Report',textArea('report')]],x=>({...x,state:'reported'}));
    const review=d.diagnostics.filter(q=>q.state==='reported'&&q.report_author!==me.id&&(is('admin','clinician')||q.kind==='radiology'&&is('radiology')));
    form('Verify report (separate reviewer)','hospital/diagnostic/advance',[['Order',choice('id',review.map(q=>[q.id,q.label]))]],x=>({...x,state:'verified'}));
  }
  if(is('admin','billing','operations')){
    form('Create fictional invoice','hospital/invoice',[['Patient ID',is('billing')?field('patientId'):humanPatients()],['Label',field('label')],['Amount in paise',field('amountPaise','number')]],x=>({...x,amountPaise:Number(x.amountPaise)}));
    const invoices=()=>choice('invoiceId',d.invoices.map(i=>[i.id,i.label+' · '+i.amount_paise+' paise']));
    form('Record fictional payment (no charge)','hospital/payment',[['Invoice',invoices()],['Reference',field('reference')],['Amount in paise',field('amountPaise','number')]],x=>({...x,amountPaise:Number(x.amountPaise)}));
    form('Draft insurance claim (not submitted)','hospital/claim',[['Invoice',invoices()],['Reference',field('reference')]]);
    const claims=d.claims.filter(c=>c.state!=='reviewed');
    form('Advance internal claim review','hospital/claim/advance',[['Claim',choice('id',claims.map(c=>[c.id,c.reference+' · '+c.state]))]],x=>({...x,state:claims.find(c=>c.id===x.id)?.state==='draft'?'ready_for_review':'reviewed'}));
  }
  if(is('admin','pharmacist'))form('Inventory planning','inventory',[['SKU',field('sku')],['Quantity',field('quantity','number')],['Daily use',field('dailyUse','number')],['Lead days',field('leadDays','number')]],x=>({...x,quantity:Number(x.quantity),dailyUse:Number(x.dailyUse),leadDays:Number(x.leadDays)}));
  for(const [key,value] of Object.entries(d)){const a=el('article');a.append(el('h3',key),el('pre',JSON.stringify(value,null,2)));$('records').append(a);}
}
$('signin').addEventListener('submit',async e=>{e.preventDefault();try{await api('login',Object.fromEntries(new FormData(e.target)));e.target.reset();await refresh();status('Signed in.');}catch(e){status(e.message);}});
$('signout').addEventListener('click',async()=>{try{await api('logout',{});$('workspace').hidden=true;$('records').replaceChildren();$('forms').replaceChildren();$('metrics').replaceChildren();$('identity').textContent='';$('login').hidden=false;status('Signed out.');}catch(e){status(e.message);}});
refresh().catch(()=>{});
