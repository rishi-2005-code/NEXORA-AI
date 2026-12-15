// Fictional engineering simulations. No control commands, medical decisions or dispatch.
import {requireThat} from './core.mjs';
const num=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const integer=(x,min,max)=>Number.isSafeInteger(x)&&num(x,min,max);
const list=(x,min=1,max=500)=>Array.isArray(x)&&x.length>=min&&x.length<=max;
export const demoId=x=>typeof x==='string'&&/^DEMO-[A-Za-z0-9_-]{1,64}$/.test(x);
const mean=x=>x.reduce((s,v)=>s+v,0)/x.length;
const round=x=>Math.round(x*1000)/1000;
const check=(v,m)=>requireThat(v,400,m);
export function authorizeIndustrial(a,b){requireThat(a&&['admin','operations'].includes(a.role)&&typeof a.org==='string'&&a.org.length>0,403,'Industrial operations role required');check(b?.synthetic===true&&b.consent===true,'Explicit fictional simulation consent required');}
export function energyAnalysis(b){
 check(list(b.hours,1,168)&&b.hours.every(x=>x&&num(x.kw,0,100000)&&num(x.solarKw,0,100000))&&num(b.tariff,0,100)&&num(b.carbonFactor,0,10),'Hourly kW and supplied tariff/carbon factor required');
 const load=round(b.hours.reduce((s,x)=>s+x.kw,0)),solar=round(b.hours.reduce((s,x)=>s+x.solarKw,0));
 const grid=round(b.hours.reduce((s,x)=>s+Math.max(0,x.kw-x.solarKw),0));
 return {loadKwh:load,solarKwh:solar,gridKwh:grid,peakKw:Math.max(...b.hours.map(x=>x.kw)),estimatedCost:round(grid*b.tariff),estimatedKgCo2e:round(grid*b.carbonFactor),nextHourBaselineKw:round(mean(b.hours.slice(-3).map(x=>x.kw))),assumption:'One-hour intervals; supplied factors; no export credit',control:false};
}
export function microgrid(b){
 check(list(b.hours,1,168)&&b.hours.every(x=>x&&num(x.criticalKw,0,100000)&&num(x.otherKw,0,100000)&&num(x.solarKw,0,100000)&&num(x.gridLimitKw,0,100000))&&num(b.capacityKwh,0,1000000)&&num(b.initialKwh,0,b.capacityKwh)&&num(b.maxBatteryKw,0,100000)&&num(b.efficiency,0.1,1),'Invalid fictional microgrid parameters');
 let soc=b.initialKwh;const hours=b.hours.map((x,i)=>{
  const demand=x.criticalKw+x.otherKw,solarUsed=Math.min(demand,x.solarKw),remaining=demand-solarUsed,grid=Math.min(remaining,x.gridLimitKw);
  const discharge=Math.min(remaining-grid,b.maxBatteryKw,soc*b.efficiency);soc-=discharge/b.efficiency;
  const charge=Math.min(Math.max(0,x.solarKw-solarUsed),b.maxBatteryKw,(b.capacityKwh-soc)/b.efficiency);soc=Math.min(b.capacityKwh,Math.max(0,soc+charge*b.efficiency));
  const supplied=solarUsed+grid+discharge;
  return {hour:i+1,gridKwh:round(grid),batteryDischargeKwh:round(discharge),batteryChargeKwh:round(charge),socKwh:round(soc),unservedCriticalKwh:round(Math.max(0,x.criticalKw-supplied)),unservedOtherKwh:round(Math.max(0,demand-supplied)-Math.max(0,x.criticalKw-supplied))};
 });return {hours,totalUnservedCriticalKwh:round(hours.reduce((s,x)=>s+x.unservedCriticalKwh,0)),simulationOnly:true,control:false};
}
export function maintenance(b){
 check(list(b.samples,8,500)&&b.samples.every(x=>num(x,0,1000000))&&num(b.threshold,0.001,1000000),'At least eight finite samples and engineering threshold required');
 const n=b.samples.length,cut=Math.floor(n/2),base=b.samples.slice(0,cut),recent=b.samples.slice(cut),avg=mean(base),sd=Math.sqrt(mean(base.map(x=>(x-avg)**2)));
 const mx=(n-1)/2,my=mean(b.samples),den=b.samples.reduce((s,_,i)=>s+(i-mx)**2,0),slope=b.samples.reduce((s,v,i)=>s+(i-mx)*(v-my),0)/den;
 const lastFit=my+slope*mx,residual=Math.sqrt(mean(b.samples.map((v,i)=>(v-(my+slope*(i-mx)))**2)));
 const estimate=(b.threshold-lastFit)/slope,usable=slope>0&&lastFit<b.threshold&&b.samples.at(-1)<b.threshold&&Number.isFinite(estimate)&&estimate<=1000000;
 const z=sd>0?(mean(recent)-avg)/sd:null;
 return {baseline:round(avg),recent:round(mean(recent)),zScore:z===null?null:round(z),anomaly:sd===0?mean(recent)!==avg:Math.abs(z)>=3,slopePerSample:round(slope),residualRmse:round(residual),thresholdCrossingSamples:usable?round(estimate):null,sensitivityRangeSamples:usable?[round(Math.max(0,estimate-residual/slope)),round(Math.min(1000000,estimate+residual/slope))]:null,model:'Linear trend extrapolation; sensitivity band is not a confidence interval',validatedRul:false,automaticMaintenance:false};
}
export function coldChain(b){
 check(num(b.minC,-100,100)&&num(b.maxC,b.minC,100)&&num(b.intervalMinutes,0.01,1440)&&list(b.samples,1,500)&&b.samples.every(v=>num(v,-150,150)),'Fictional temperature samples and declared bounds required');
 const excursions=b.samples.map((v,i)=>({sample:i+1,tempC:v})).filter(x=>x.tempC<b.minC||x.tempC>b.maxC);
 return {excursions,estimatedExcursionMinutes:round(excursions.length*b.intervalMinutes),minObservedC:Math.min(...b.samples),maxObservedC:Math.max(...b.samples),reviewRequired:excursions.length>0,releaseAuthorized:false};
}
export function hospitalTwin(b){
 check(list(b.zones,1,30),'Fictional hospital zones required');
 const ids=new Set(),zones=b.zones.map((z,i)=>{check(z&&demoId(z.id)&&!ids.has(z.id)&&integer(z.capacity,0,10000)&&integer(z.occupied,0,z.capacity)&&integer(z.incoming,0,10000),'Invalid or duplicate zone');ids.add(z.id);return {id:z.id,capacity:z.capacity,occupied:z.occupied,projectedOverflow:Math.max(0,z.occupied+z.incoming-z.capacity),x:i%5,y:Math.floor(i/5)};});
 return {zones,totalCapacity:zones.reduce((s,z)=>s+z.capacity,0),totalOccupied:zones.reduce((s,z)=>s+z.occupied,0),projectedOverflow:zones.reduce((s,z)=>s+z.projectedOverflow,0),allocationPerformed:false};
}
export function robotSimulation(b){
 check(integer(b.width,2,20)&&integer(b.height,2,20)&&Array.isArray(b.obstacles)&&b.obstacles.length<=200,'Invalid simulation grid');
 const pos=p=>Array.isArray(p)&&p.length===2&&integer(p[0],0,b.width-1)&&integer(p[1],0,b.height-1);
 check(pos(b.start)&&pos(b.goal)&&b.obstacles.every(pos),'Invalid simulation positions');const key=p=>p.join(','),blocked=new Set(b.obstacles.map(key));
 check(!blocked.has(key(b.start))&&!blocked.has(key(b.goal)),'Start/goal blocked');
 const q=[b.start],prev=new Map([[key(b.start),null]]);for(let i=0;i<q.length;i++){const p=q[i];if(key(p)===key(b.goal))break;for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){const t=[p[0]+dx,p[1]+dy],k=key(t);if(pos(t)&&!blocked.has(k)&&!prev.has(k)){prev.set(k,p);q.push(t);}}}
 const route=[];if(prev.has(key(b.goal)))for(let p=b.goal;p;p=prev.get(key(p)))route.push(p);
 return {route:route.reverse(),reachable:route.length>0,steps:route.length?route.length-1:null,simulationOnly:true,robotCommandSent:false};
}
export function safetyReview(b){
 check(list(b.events,1,200)&&b.events.every(x=>x&&demoId(x.id)&&['ppe_review','heat_exposure','noise_review','near_miss','ergonomic_review'].includes(x.kind)&&['open','reviewed'].includes(x.state)),'Invalid fictional non-identifying safety events');
 check(new Set(b.events.map(x=>x.id)).size===b.events.length,'Duplicate safety event');
 const categories={};for(const e of b.events)categories[e.kind]=(categories[e.kind]||0)+1;
 return {categories,open:b.events.filter(x=>x.state==='open').length,workerScoring:false,medicalRiskAssessment:false};
}
export function traceability(b){
 check(demoId(b.batch)&&list(b.events,1,100),'Fictional batch history required');const seen=new Set();let previous=-Infinity;
 const events=b.events.map(e=>{const t=typeof e?.at==='string'?Date.parse(e.at):NaN;check(e&&demoId(e.id)&&!seen.has(e.id)&&demoId(e.site)&&['received','stored','transferred','recall_hold'].includes(e.action)&&Number.isFinite(t)&&t>=previous,'Invalid or unordered trace event');seen.add(e.id);previous=t;return {id:e.id,site:e.site,action:e.action,at:new Date(t).toISOString()};});
 return {batch:b.batch,events,recallHold:events.some(e=>e.action==='recall_hold'),verifiedCustody:false,releaseAuthorized:false};
}
export function hilSimulation(b){
 check(list(b.steps,1,500)&&b.steps.every(x=>x&&num(x.input,0,100)&&typeof x.sensorFault==='boolean')&&num(b.initial,0,100)&&num(b.alpha,0.01,1),'Fictional plant inputs required');
 let state=b.initial;const points=b.steps.map((x,i)=>{const accepted=!x.sensorFault;if(accepted)state+=b.alpha*(x.input-state);return {step:i+1,measurement:x.sensorFault?null:round(state),plantState:round(state),simulatedInputInhibited:!accepted};});
 return {points,faults:points.filter(x=>x.simulatedInputInhibited).length,hardwareConnected:false,control:false};
}
export function maintenanceCard(b){
 check(demoId(b.asset)&&['inspection','documentation','calibration_review'].includes(b.task),'Invalid fictional asset/task');
 return {asset:b.asset,steps:['Confirm asset identity and authorized work order','Consult the current manufacturer-approved service procedure','Refer isolation and servicing to qualified staff','Record inspection findings for independent review'],overlay:'text checklist only',control:false};
}
export function orchestrateIndustrial(b){
 check(list(b.tasks,1,6)&&b.tasks.every(x=>x&&Object.hasOwn(engines,x.kind)&&x.kind!=='orchestrator'),'Unsupported simulated agent task');
 return {results:b.tasks.map(x=>({agent:x.kind,result:engines[x.kind](x.input??{})})),requiresHumanReview:true,externalActions:false,modelCalls:0};
}
export const engines={energy:energyAnalysis,microgrid,maintenance,coldchain:coldChain,twin:hospitalTwin,robot:robotSimulation,safety:safetyReview,trace:traceability,hil:hilSimulation,card:maintenanceCard,orchestrator:orchestrateIndustrial};
