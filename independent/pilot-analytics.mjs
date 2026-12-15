import {requireThat} from './core.mjs';
const check=(x,m)=>requireThat(x,400,m),num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const round=x=>Math.round(x*1000)/1000;
export function powerQuality(b){
 check(Array.isArray(b.samples)&&b.samples.length>=1&&b.samples.length<=500&&b.samples.every(x=>x&&num(x.voltage,0,1000)&&num(x.current,0,1000)&&num(x.watts,-1000000,1000000)&&Math.abs(x.watts)<=x.voltage*x.current+0.001)&&num(b.nominalVoltage,1,1000)&&num(b.allowedDeviationPct,0,100),'Invalid single-phase RMS summaries');
 const samples=b.samples.map(x=>({apparentVA:round(x.voltage*x.current),powerFactor:x.voltage*x.current?round(x.watts/(x.voltage*x.current)):null,deviationPct:round((x.voltage-b.nominalVoltage)/b.nominalVoltage*100)}));
 return {samples,outsideVoltageBand:samples.filter(x=>Math.abs(x.deviationPct)>b.allowedDeviationPct).length,method:'Single-phase supplied RMS and real power; no harmonic measurement',control:false};
}
export function forecastBacktest(b){
 check(Array.isArray(b.samples)&&b.samples.length>=12&&b.samples.length<=500&&b.samples.every(x=>num(x,0,1000000)),'At least 12 finite ordered measurements required');
 const cut=Math.floor(b.samples.length*.7),train=b.samples.slice(0,cut),test=b.samples.slice(cut);
 const mean=x=>x.reduce((s,v)=>s+v,0)/x.length;
 let history=[...train],base=0,moving=0;
 for(const actual of test){base+=Math.abs(actual-history.at(-1));moving+=Math.abs(actual-mean(history.slice(-3)));history.push(actual);}
 return {trainCount:train.length,testCount:test.length,persistenceMae:round(base/test.length),movingMeanMae:round(moving/test.length),nextEstimate:round(mean(history.slice(-3))),method:'Chronological one-step holdout; no future leakage',validatedFailurePrediction:false};
}
export function spareParts(b){
 check(Array.isArray(b.dailyUse)&&b.dailyUse.length>=7&&b.dailyUse.length<=90&&b.dailyUse.every(x=>num(x,0,10000))&&Number.isSafeInteger(b.stock)&&num(b.stock,0,1000000)&&Number.isSafeInteger(b.leadDays)&&num(b.leadDays,1,90),'Invalid fictional spare part inventory');
 const recent=b.dailyUse.slice(-7),mean=recent.reduce((s,v)=>s+v,0)/7;
 return {leadTimeDemand:Math.ceil(mean*b.leadDays),reviewQuantity:Math.max(0,Math.ceil(mean*b.leadDays)-b.stock),purchasePlaced:false};
}
