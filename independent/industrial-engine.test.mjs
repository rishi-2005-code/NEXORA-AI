import test from 'node:test';import assert from 'node:assert/strict';
import {energyAnalysis,microgrid,maintenance,coldChain,hospitalTwin,robotSimulation,safetyReview,traceability,hilSimulation,maintenanceCard,orchestrateIndustrial,authorizeIndustrial} from './industrial-engine.mjs';
test('energy balances and microgrid critical load priority',()=>{
 assert.equal(energyAnalysis({hours:[{kw:10,solarKw:4},{kw:2,solarKw:8}],tariff:5,carbonFactor:.5}).gridKwh,6);
 const r=microgrid({hours:[{criticalKw:8,otherKw:4,solarKw:0,gridLimitKw:2}],capacityKwh:10,initialKwh:4,maxBatteryKw:4,efficiency:1});
 assert.equal(r.totalUnservedCriticalKwh,2);assert.equal(r.hours[0].unservedOtherKwh,4);assert.equal(r.hours[0].socKwh,0);
 const c=microgrid({hours:[{criticalKw:0,otherKw:0,solarKw:10,gridLimitKw:0}],capacityKwh:5,initialKwh:0,maxBatteryKw:10,efficiency:.8});assert.equal(c.hours[0].socKwh,5);
 assert.throws(()=>energyAnalysis({hours:[{kw:'10',solarKw:4}],tariff:5,carbonFactor:.5}),{status:400});
});
test('maintenance abstains on flat trends and labels uncertainty',()=>{
 assert.equal(maintenance({samples:Array(8).fill(2),threshold:10}).thresholdCrossingSamples,null);
 const r=maintenance({samples:[1,2,3,4,5,6,7,8],threshold:12});assert.equal(r.thresholdCrossingSamples,4);assert.equal(r.validatedRul,false);
 assert.equal(coldChain({minC:2,maxC:8,intervalMinutes:5,samples:[2,8,9]}).estimatedExcursionMinutes,5);
});
test('digital twin capacity and robot obstacle paths',()=>{
 assert.equal(hospitalTwin({zones:[{id:'DEMO-ICU',capacity:10,occupied:9,incoming:3}]}).projectedOverflow,2);
 const r=robotSimulation({width:3,height:3,start:[0,0],goal:[2,0],obstacles:[[1,0]]});assert.equal(r.steps,4);assert.ok(!r.route.some(p=>p.join()==='1,0'));
 assert.equal(robotSimulation({width:2,height:2,start:[0,0],goal:[1,1],obstacles:[[0,1],[1,0]]}).reachable,false);
});
test('traceability, safety and simulation fail closed',()=>{
 const event={id:'DEMO-1',site:'DEMO-A',action:'recall_hold',at:'2026-01-01T00:00:00Z'};
 assert.equal(traceability({batch:'DEMO-B',events:[event]}).recallHold,true);assert.throws(()=>traceability({batch:'DEMO-B',events:[event,event]}),{status:400});
 assert.equal(safetyReview({events:[{id:'DEMO-X',kind:'near_miss',state:'open'}]}).open,1);
 assert.equal(hilSimulation({steps:[{input:100,sensorFault:true}],initial:10,alpha:.5}).points[0].plantState,10);
 assert.equal(maintenanceCard({asset:'DEMO-X',task:'inspection'}).control,false);
 assert.throws(()=>authorizeIndustrial({role:'member',org:'A'},{synthetic:true,consent:true}),{status:403});
 assert.equal(orchestrateIndustrial({tasks:[{kind:'card',input:{asset:'DEMO-X',task:'inspection'}}]}).externalActions,false);
 assert.throws(()=>orchestrateIndustrial({tasks:[{kind:'orchestrator',input:{}}]}),{status:400});
});
