import { normalizeIncident } from './oneHealth.mjs';
import { normalizeVital } from './vitalHistory.mjs';

export const MAX_RECORDS = 500;
export const MAX_JOURNALS = 30;
export const emptyWorkspace = () => ({ version: 1, journals: [], readings: [] });
export const personKey = (kind, alias) => JSON.stringify([kind, alias.trim()]);
const text = (v, max) => {
  if (typeof v !== 'string' || !v.trim() || v.trim().length > max) throw new Error('Invalid text field.');
  return v.trim();
};
export function normalizeReading(r) {
  if (!r || !['human','pet'].includes(r.kind)) throw new Error('Invalid subject.');
  const metric = normalizeVital(r.type, r.value);
  if (!metric || !['heart_rate','spo2'].includes(metric.type)) throw new Error('Invalid measurement.');
  if (typeof r.time !== 'string' || !Number.isFinite(Date.parse(r.time)) || new Date(r.time).toISOString() !== r.time) throw new Error('Invalid measurement time.');
  return { kind:r.kind, alias:text(r.alias,80), time:r.time, ...metric };
}
export function normalizeWorkspace(w) {
  if (!w || w.version !== 1 || !Array.isArray(w.journals) || !Array.isArray(w.readings) || w.journals.length > MAX_JOURNALS || w.readings.length > MAX_RECORDS) throw new Error('Invalid or oversized workspace.');
  return { version:1, journals:w.journals.map(normalizeIncident), readings:w.readings.map(normalizeReading) };
}
export function addJournal(w, raw) {
  const journal = normalizeIncident(raw);
  const valid = normalizeWorkspace(w);
  if (valid.journals.some(j => JSON.stringify(j) === JSON.stringify(journal))) throw new Error('Journal already imported.');
  return normalizeWorkspace({...valid,journals:[...valid.journals,journal]});
}
export function buildGraph(w) {
  const data = normalizeWorkspace(w);
  const nodes = new Map(), edges = [];
  const node = (id, type, label) => { if (!nodes.has(id)) nodes.set(id,{id,type,label}); };
  const subject = (kind,alias) => { const id='subject:'+personKey(kind,alias); node(id,kind,alias); return id; };
  data.journals.forEach((journal,i) => {
    const event='event:'+i;
    node(event,'event',journal.title);
    journal.observations.forEach((o,k) => {
      const id='observation:'+i+':'+k;
      node(id,'observation',o.note);
      edges.push({from:subject(o.kind,o.alias),to:id,relation:'reported',time:o.time},{from:id,to:event,relation:'recorded in',time:o.time});
    });
  });
  data.readings.forEach((r,i)=>{
    const id='reading:'+i;
    node(id,'measurement',r.type+' '+r.value+' '+r.unit);
    edges.push({from:subject(r.kind,r.alias),to:id,relation:'measured',time:r.time});
  });
  return {nodes:[...nodes.values()],edges};
}
export function subjects(w) {
  const valid=normalizeWorkspace(w), found=new Map();
  for(const r of [...valid.journals.flatMap(j=>j.observations),...valid.readings]){
    const key=personKey(r.kind,r.alias);
    if(!found.has(key)) found.set(key,{key,kind:r.kind,alias:r.alias});
  }
  return [...found.values()].sort((a,b)=>a.alias.localeCompare(b.alias)||a.kind.localeCompare(b.kind));
}
export function memory(w,key,query='') {
  const valid=normalizeWorkspace(w), rows=[];
  valid.journals.forEach((j,i)=>j.observations.forEach((o,k)=>{
    if(personKey(o.kind,o.alias)===key) rows.push({id:'O'+(i+1)+'.'+(k+1),time:o.time,text:o.note,event:j.title});
  }));
  valid.readings.forEach((r,i)=>{
    if(personKey(r.kind,r.alias)===key) rows.push({id:'M'+(i+1),time:r.time,text:r.type+' '+r.value+' '+r.unit,event:'Manual measurement'});
  });
  const q=query.trim().toLowerCase();
  return rows.filter(r=>!q||(r.text+' '+r.event).toLowerCase().includes(q)).sort((a,b)=>b.time.localeCompare(a.time)||a.id.localeCompare(b.id));
}
// Descriptive personal baseline only: never a physiological simulator or clinical threshold.
export function baseline(w,key,type) {
  const data=normalizeWorkspace(w).readings.filter(r=>personKey(r.kind,r.alias)===key&&r.type===type).sort((a,b)=>a.time.localeCompare(b.time));
  if(!data.length) return null;
  const latest=data[data.length-1], history=data.filter(r=>r.time<latest.time);
  const values=history.map(r=>r.value).sort((a,b)=>a-b), n=values.length;
  const median=n>=3?(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2:null;
  return {count:data.length,priorCount:n,latest:latest.value,unit:latest.unit,median,delta:median===null?null:latest.value-median,points:data.map(r=>({time:r.time,value:r.value}))};
}
// Counts and temporal proximity of logged observations, never exposure attribution.
export function environmental(w) {
  return normalizeWorkspace(w).journals.map((j,i)=>{
    const human=j.observations.filter(o=>o.kind==='human'),pet=j.observations.filter(o=>o.kind==='pet');
    let nearest=null;
    for(const a of human) for(const b of pet){
      const hours=Math.abs(Date.parse(a.time)-Date.parse(b.time))/3600000;
      if(nearest===null||hours<nearest) nearest=hours;
    }
    return {id:i,title:j.title,human:human.length,pet:pet.length,nearestHours:nearest===null?null:Math.round(nearest*100)/100};
  });
}
export function makePassport(w,key,selectedIds) {
  const person=subjects(w).find(s=>s.key===key);
  if(!person) throw new Error('Select a subject.');
  const ids=new Set(selectedIds);
  const records=memory(w,key).filter(r=>ids.has(r.id));
  if(!records.length) throw new Error('Select at least one record.');
  return {version:1,kind:person.kind,alias:person.alias,records:records.map(({id,time,text})=>({id,time,text})),notice:'Self-reported records only; not a verified medical record.'};
}
export function reviewPayload(w,key,selectedIds) {
  const passport=makePassport(w,key,selectedIds);
  if(passport.records.length>20) throw new Error('Select at most 20 records for AI review.');
  return {subject:passport.kind,records:passport.records.map(({id,time,text})=>({id,time,text}))};
}
