import {requireThat,clean} from './core.mjs';
import {createHash} from 'node:crypto';
const yes=b=>requireThat(b?.synthetic===true&&b.consent===true,400,'Explicit fictional consent required');
const staff=a=>requireThat(['admin','operations','clinician'].includes(a?.role),403,'Staff access required');
const number=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const demo=v=>typeof v==='string'&&/^DEMO-[A-Za-z0-9_-]{1,48}$/.test(v);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const list=(v,max=100)=>Array.isArray(v)&&v.length>0&&v.length<=max;
const round=v=>Math.round(v*100)/100;
export function documentDraft(b){
 yes(b);requireThat(typeof b.text==='string'&&b.text.length<=12000&&b.text.trim(),400,'Fictional plain text required');
 const lines=b.text.split(/\r?\n/);requireThat(lines.length<=100&&lines.every(x=>x.length<=500),400,'Up to 100 short lines');
 const fields=lines.flatMap((line,i)=>{const m=/^\s*(allergy|medication|test|result|date|concern|follow-up)\s*:\s*(.+)$/i.exec(line);return m?[{line:i+1,category:m[1].toLowerCase(),quote:line}]:[];});
 return {fields,sourceDigest:createHash('sha256').update(b.text).digest('hex'),requiresReview:true,chartUpdated:false};
}
export async function coordinateAgents(actor,b,evidenceReview){
 yes(b);requireThat(['evidence','document','scribe'].includes(b.task),400,'Unknown agent task');
 if(b.task==='document')return {agent:'document-extraction',result:documentDraft(b),requiresReview:true};
 if(b.task==='scribe')return {agent:'clinician-scribe',result:await evidenceReview.scribe(actor,b),requiresReview:true};
 return {agent:'curated-evidence',result:await evidenceReview.evidence(actor,{...b,subject:'human'}),requiresReview:true};
}
export function guardian(b){
 yes(b);requireThat(date(b.today)&&list(b.checkins,50),400,'Fictional check-ins and review date required');
 const seen=new Set();
 const items=b.checkins.map(r=>{requireThat(demo(r?.id)&&!seen.has(r.id)&&date(r.due)&&['pending','completed'].includes(r.state),400,'Invalid check-in');seen.add(r.id);return {id:r.id,due:r.due,state:r.state,overdue:r.state==='pending'&&r.due<b.today};});
 return {items,overdue:items.filter(x=>x.overdue).length,notificationSent:false,emergencyMonitoring:false};
}
export function gramCare(b){
 yes(b);requireThat(list(b.households,50),400,'Fictional household list required');
 const seen=new Set(),allowed=['transport','language','cost','appointment','follow_up'];
 const tasks=b.households.map(r=>{requireThat(demo(r?.id)&&!seen.has(r.id)&&allowed.includes(r.barrier)&&date(r.followUp),400,'Invalid household task');seen.add(r.id);return {id:r.id,barrier:r.barrier,followUp:r.followUp};});
 return {tasks:tasks.sort((a,b)=>a.followUp.localeCompare(b.followUp)||a.id.localeCompare(b.id)),clinicalPriority:false,contacted:false};
}
export function equipmentTwin(a,b){
 staff(a);yes(b);requireThat(demo(b.asset)&&list(b.samples)&&b.samples.length>=6&&b.samples.every(v=>number(v,0,1000000)),400,'Fictional equipment samples required');
 const mid=Math.floor(b.samples.length/2),mean=x=>x.reduce((s,v)=>s+v,0)/x.length,baseline=mean(b.samples.slice(0,mid)),recent=mean(b.samples.slice(mid));
 return {asset:b.asset,baseline:round(baseline),recent:round(recent),change:round(recent-baseline),changePercent:baseline?round((recent-baseline)/baseline*100):null,maintenanceDecision:false,remainingLife:null};
}
export function pharmacyForecast(a,b){
 staff(a);yes(b);requireThat(demo(b.sku)&&list(b.dailyUse,90)&&b.dailyUse.length>=7&&b.dailyUse.every(v=>number(v,0,1000000))&&number(b.stock,0,100000000)&&Number.isInteger(b.leadDays)&&number(b.leadDays,1,90),400,'Invalid fictional stock inputs');
 const window=b.dailyUse.slice(-7),daily=window.reduce((s,v)=>s+v,0)/7;
 return {sku:b.sku,dailyEstimate:round(daily),leadTimeDemand:Math.ceil(daily*b.leadDays),suggestedReviewQuantity:Math.max(0,Math.ceil(daily*b.leadDays-b.stock)),automaticOrder:false,method:'trailing-7-day mean'};
}
export function ecoHealth(b){
 yes(b);requireThat(list(b.samples)&&b.samples.every(x=>date(x?.date)&&number(x.pm25,0,2000)&&number(x.temperatureC,-50,65)),400,'Invalid fictional environmental samples');
 const mean=k=>round(b.samples.reduce((n,x)=>n+x[k],0)/b.samples.length);
 return {count:b.samples.length,averagePm25:mean('pm25'),averageTemperatureC:mean('temperatureC'),source:'user_supplied_fixture',clinicalRisk:null,liveFeed:false};
}
export function saasDraft(a,b){
 requireThat(a?.role==='admin',403,'Administrator required');yes(b);
 requireThat(demo(b.facility)&&['standard','enterprise'].includes(b.edition)&&Array.isArray(b.features)&&b.features.length<=8&&b.features.every(x=>['guardian','gramcare','ecohealth','equipment','pharmacy','document'].includes(x)),400,'Invalid fictional configuration');
 return {facility:b.facility,edition:b.edition,features:[...new Set(b.features)].sort(),billingActive:false,tenantCreated:false};
}
export function parseEsp32Line(line){
 requireThat(typeof line==='string'&&line.length<=1024,400,'Invalid serial line');
 let b;try{b=JSON.parse(line);}catch{requireThat(false,400,'Invalid serial JSON');}
 requireThat(b?.synthetic===true&&demo(b.eventId)&&Number.isInteger(b.heartRate)&&number(b.heartRate,1,300),400,'Invalid synthetic serial packet');
 return {eventId:b.eventId,readings:[{type:'heart_rate',value:b.heartRate,unit:'bpm'}]};
}
