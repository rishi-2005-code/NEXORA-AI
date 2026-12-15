import test from 'node:test';import assert from 'node:assert/strict';import {documentDraft,coordinateAgents,guardian,gramCare,equipmentTwin,pharmacyForecast,ecoHealth,saasDraft,parseEsp32Line} from './next-platform.mjs';
const y={synthetic:true,consent:true},a={role:'admin',org:'DEMO-A'},m={role:'member',org:'DEMO-A'};
test('document agent preserves exact lines and never updates chart',async()=>{
 const body={...y,task:'document',text:'Medication: DEMO-MED\nUnknown: ignored\nResult: fictional'};
 const r=await coordinateAgents(m,body,{});assert.equal(r.result.fields.length,2);assert.equal(r.result.fields[0].quote,'Medication: DEMO-MED');assert.equal(r.result.chartUpdated,false);assert.throws(()=>documentDraft({...body,consent:false}),{status:400});
 const selected=await coordinateAgents(m,{...y,task:'evidence',query:'test'},{evidence:async(actor,b)=>({role:actor.role,subject:b.subject})});assert.deepEqual(selected.result,{role:'member',subject:'human'});
 await assert.rejects(coordinateAgents(m,{...y,task:'unknown'},{}),{status:400});
});
test('guardian and village coordination preserve dates and reject duplicates',()=>{
 const checkins=[{id:'DEMO-A',due:'2026-01-01',state:'pending'},{id:'DEMO-B',due:'2026-01-02',state:'completed'}];
 assert.equal(guardian({...y,today:'2026-01-03',checkins}).overdue,1);
 assert.throws(()=>guardian({...y,today:'2026-02-30',checkins}),{status:400});
 assert.throws(()=>guardian({...y,today:'2026-01-03',checkins:[checkins[0],checkins[0]]}),{status:400});
 assert.equal(gramCare({...y,households:[{id:'DEMO-H',barrier:'transport',followUp:'2026-01-04'}]}).contacted,false);
});
test('equipment, pharmacy and exposure analytics do not take automatic action',()=>{
 assert.equal(equipmentTwin(a,{...y,asset:'DEMO-PUMP',samples:[1,1,1,2,2,2]}).changePercent,100);
 assert.throws(()=>equipmentTwin(m,{...y,asset:'DEMO-PUMP',samples:[1,1,1,2,2,2]}),{status:403});
 assert.equal(pharmacyForecast(a,{...y,sku:'DEMO-SKU',dailyUse:[2,2,2,2,2,2,2],stock:3,leadDays:4}).suggestedReviewQuantity,5);
 assert.equal(ecoHealth({...y,samples:[{date:'2026-01-01',pm25:20,temperatureC:25}]}).clinicalRisk,null);
 assert.throws(()=>ecoHealth({...y,samples:[null]}),{status:400});
});
test('SaaS draft and serial fixtures reject unauthorized or malformed input',()=>{
 const b={...y,facility:'DEMO-H',edition:'standard',features:['guardian','guardian']};
 assert.deepEqual(saasDraft(a,b).features,['guardian']);assert.throws(()=>saasDraft(m,b),{status:403});
 assert.deepEqual(parseEsp32Line('{"synthetic":true,"eventId":"DEMO-1","heartRate":72}').readings,[{type:'heart_rate',value:72,unit:'bpm'}]);
 assert.throws(()=>parseEsp32Line('{"synthetic":false,"eventId":"DEMO-1","heartRate":72}'),{status:400});
});
