import test from 'node:test';import assert from 'node:assert/strict';import {powerQuality,forecastBacktest,spareParts} from './pilot-analytics.mjs';
test('power factor, voltage deviations and physically impossible inputs',()=>{
 const x=powerQuality({samples:[{voltage:230,current:2,watts:368},{voltage:200,current:0,watts:0}],nominalVoltage:230,allowedDeviationPct:10});
 assert.equal(x.samples[0].powerFactor,.8);assert.equal(x.samples[1].powerFactor,null);assert.equal(x.outsideVoltageBand,1);
 assert.throws(()=>powerQuality({samples:[{voltage:10,current:2,watts:50}],nominalVoltage:10,allowedDeviationPct:10}),{status:400});
});
test('time ordered benchmark and spare parts estimates remain advisory',()=>{
 const r=forecastBacktest({samples:Array(15).fill(3)});assert.equal(r.persistenceMae,0);assert.equal(r.movingMeanMae,0);assert.equal(r.trainCount+r.testCount,15);
 assert.equal(spareParts({dailyUse:Array(7).fill(2),stock:3,leadDays:4}).reviewQuantity,5);
});
