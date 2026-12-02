export function simulateCirculation({resistance,compliance,inflow}){
  if(![resistance,compliance,inflow].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0.5&&v<=2))throw Error('Simulation inputs must be between 0.5 and 2.');
  // Dimensionless two-element Windkessel analogue; no clinical units or personal calibration.
  const dt=0.05, tau=resistance*compliance, points=[];
  let pressure=1;
  for(let i=0;i<=200;i++){
    const t=i*dt;
    points.push({t:Number(t.toFixed(2)),pressure});
    const q=inflow*(1+0.4*Math.sin(2*Math.PI*t));
    const target=resistance*q;
    pressure=target+(pressure-target)*Math.exp(-dt/tau);
  }
  return {tau,points};
}

export function validateGraphCandidates(records,items){
  const byId=new Map(records.map(r=>[r.id,r.text]));
  if(!Array.isArray(items))return [];
  const found=new Set(), out=[];
  for(const item of items.slice(0,30)){
    if(!item||!['reported_observation','reported_exposure','reported_measurement','reported_care'].includes(item.category)||typeof item.quote!=='string'||item.quote.trim()!==item.quote||item.quote.length<3||item.quote.length>240||!byId.has(item.record_id)||typeof byId.get(item.record_id)!=='string'||!byId.get(item.record_id).includes(item.quote))continue;
    const key=JSON.stringify([item.record_id,item.category,item.quote]);
    if(found.has(key))continue;
    found.add(key);out.push({record_id:item.record_id,category:item.category,quote:item.quote});
  }
  return out;
}

export function normalizeOpinion(o){
  if(!o||typeof o.subjectKey!=='string'||o.subjectKey.length>200)throw Error('Select a subject.');
  let identity;try{identity=JSON.parse(o.subjectKey)}catch{throw Error('Invalid subject identity.')}
  if(!Array.isArray(identity)||identity.length!==2||!['human','pet'].includes(identity[0])||typeof identity[1]!=='string'||!identity[1].trim()||identity[1].length>80)throw Error('Invalid subject identity.');
  if(typeof o.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(o.date)||!Number.isFinite(Date.parse(o.date))||new Date(o.date).toISOString().slice(0,10)!==o.date)throw Error('Enter a valid review date.');
  const trim=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw Error('Complete the clinician and opinion fields.');return v.trim();};
  return {subjectKey:JSON.stringify(identity),date:o.date,clinician:trim(o.clinician,160),opinion:trim(o.opinion,4000),provenance:'user_transcribed_unverified'};
}
