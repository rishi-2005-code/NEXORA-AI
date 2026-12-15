'use strict';
const $=id=>document.getElementById(id);
const entries=[
 ['energy','Energy and sustainability',{hours:[{kw:10,solarKw:4},{kw:8,solarKw:2}],tariff:7,carbonFactor:.7},'Hourly load, solar, cost and carbon assumptions.'],
 ['microgrid','Microgrid continuity',{hours:[{criticalKw:8,otherKw:4,solarKw:0,gridLimitKw:2}],capacityKwh:10,initialKwh:4,maxBatteryKw:4,efficiency:1},'Simulate critical-load prioritization; no switching commands.'],
 ['maintenance','Predictive maintenance trend',{samples:[1,2,3,4,5,6,7,8],threshold:12},'Linear threshold extrapolation, not validated RUL.'],
 ['coldchain','Cold-chain review',{minC:2,maxC:8,intervalMinutes:5,samples:[3,4,9,6]},'Review excursions against supplied bounds; no release authorization.'],
 ['twin','Hospital digital twin',{zones:[{id:'DEMO-ICU',capacity:10,occupied:9,incoming:3},{id:'DEMO-OPD',capacity:20,occupied:12,incoming:4}]},'Isometric-style zone capacity cards; no real facility model.'],
 ['robot','Robot route simulation',{width:5,height:5,start:[0,0],goal:[4,4],obstacles:[[1,0],[1,1]]},'Grid path planner; no ROS control commands.'],
 ['safety','Worker safety review',{events:[{id:'DEMO-X',kind:'near_miss',state:'open'}]},'Anonymous fictional safety events; no employee surveillance.'],
 ['trace','Batch traceability',{batch:'DEMO-B',events:[{id:'DEMO-1',site:'DEMO-A',action:'recall_hold',at:'2026-01-01T00:00:00Z'}]},'Ordered custody events and recall review.'],
 ['hil','Plant fault-injection simulation',{initial:10,alpha:.5,steps:[{input:20,sensorFault:false},{input:100,sensorFault:true}]},'First-order simulated plant, not physical HIL.'],
 ['card','Equipment maintenance checklist',{asset:'DEMO-PUMP',task:'inspection'},'Text-based technician checklist; no AR tracking.'],
 ['orchestrator','Multi-agent engineering review',{tasks:[{kind:'card',input:{asset:'DEMO-PUMP',task:'inspection'}},{kind:'safety',input:{events:[{id:'DEMO-X',kind:'near_miss',state:'open'}]}}]},'Deterministic task coordination with human review.'],
 ['ingest','Telemetry fixture import',{packets:[{eventId:'DEMO-E1',asset:'DEMO-PUMP',observedAt:'2026-01-01T00:00:00Z',metric:'power_kw',value:4,unit:'kW'}]},'Tenant-scoped storage, duplicate detection and signed gateway envelope support.'],
 ['snapshot','SCADA-style telemetry snapshot',{},'Read-only bounded latest sensor events.'],
 ['enqueue','Request human review',{ref:'DEMO-REVIEW-1',kind:'maintenance'},'Persistent fictional work queue.'],
 ['queue','Review queue',{},'Read-only organization review list.'],
 ['review','Complete independent review',{ref:'DEMO-REVIEW-1'},'Different administrator required; no equipment action.'],
 ['register','Register synthetic gateway',{device:'DEMO-GW',publicKey:''},'Administrator; Ed25519 public key only.'],
 ['revoke','Revoke synthetic gateway',{device:'DEMO-GW'},'Administrator; disable further signed ingestion.']
];
let authorized=false,busy=false;
const selection=()=>entries.find(e=>e[0]===$('tool').value);
function sync(){$('run').disabled=!authorized||busy||!selection()||!$('consent').checked;$('clear').disabled=busy;$('example').disabled=busy;$('tool').disabled=busy;}
function example(){const e=selection();if(e){$('payload').value=JSON.stringify(e[2],null,2);$('description').textContent=e[3];}}
function tile(title,value,detail,ratio){const a=document.createElement('article'),h=document.createElement('strong'),v=document.createElement('span'),d=document.createElement('span');h.textContent=title;v.className='value';v.textContent=value;d.textContent=detail;a.append(h,v,d);if(Number.isFinite(ratio)){const p=document.createElement('progress');p.max=1;p.value=ratio;p.setAttribute('aria-label',title+' occupancy');a.append(p);}return a;}
function visualize(data){const v=$('visual');v.replaceChildren();if(Array.isArray(data.zones)){for(const z of data.zones){const a=tile(z.id,z.occupied+' / '+z.capacity,'Projected overflow: '+z.projectedOverflow,z.capacity?z.occupied/z.capacity:0);a.className='zone';v.append(a);}}
 else if(Array.isArray(data.latest)){for(const r of data.latest)v.append(tile(r.asset,r.value+' '+r.unit,r.metric+' · '+r.source));}
 else if('gridKwh'in data){v.append(tile('Grid energy',data.gridKwh+' kWh','Fictional hourly total'),tile('Carbon estimate',data.estimatedKgCo2e+' kg','Supplied carbon factor'),tile('Peak load',data.peakKw+' kW','Observed simulation input'));}
 else if('totalUnservedCriticalKwh'in data)v.append(tile('Unserved critical load',data.totalUnservedCriticalKwh+' kWh','Simulation only'));
}
$('tool').addEventListener('change',example);$('example').addEventListener('click',example);$('consent').addEventListener('change',sync);
$('clear').addEventListener('click',()=>{$('payload').value='';$('result').textContent='';$('visual').replaceChildren();$('status').textContent='';$('consent').checked=false;sync();});
$('run').addEventListener('click',async()=>{if(!authorized||busy||!$('consent').checked)return;let b;try{b=JSON.parse($('payload').value);if(!b||typeof b!=='object'||Array.isArray(b))throw Error();}catch{$('status').textContent='Enter a JSON object.';return;}const tool=selection()[0];busy=true;sync();$('status').textContent='Running fictional scenario…';$('result').textContent='';$('visual').replaceChildren();try{const r=await fetch('/api/industrial3/'+tool,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...b,synthetic:true,consent:true})});const data=await r.json();if(!r.ok)throw Error(data.error||'Unavailable');$('result').textContent=JSON.stringify(data,null,2);visualize(data);$('status').textContent='Preview ready for engineering review.';}catch(e){$('status').textContent=e.message||'Unavailable';}finally{busy=false;sync();}});
(async()=>{try{const r=await fetch('/api/me',{cache:'no-store'});if(!r.ok)throw Error();const a=await r.json();if(!['admin','operations'].includes(a.role)){$('identity').textContent='Industrial operations access required.';return;}authorized=true;for(const e of entries.filter(e=>a.role==='admin'||!['register','revoke','review'].includes(e[0]))){const o=document.createElement('option');o.value=e[0];o.textContent=e[1];$('tool').append(o);}$('identity').textContent='Signed in to fictional industrial workspace.';example();}catch{$('identity').textContent='Sign in first to use industrial tools.';}finally{sync();}})();
