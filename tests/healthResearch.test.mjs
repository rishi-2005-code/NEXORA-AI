import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulateCirculation, validateGraphCandidates, normalizeOpinion } from '../src/lib/healthResearch.mjs';

test('dimensionless circulation model remains finite and responds to parameters',()=>{
  const a=simulateCirculation({resistance:1,compliance:1,inflow:1});
  const b=simulateCirculation({resistance:2,compliance:1,inflow:1});
  assert.equal(a.points.length,201);
  assert.equal(a.tau,1);
  assert.equal(b.tau,2);
  assert.ok(a.points.every(p=>Number.isFinite(p.pressure)&&p.pressure>0));
  assert.notEqual(a.points[200].pressure,b.points[200].pressure);
  assert.throws(()=>simulateCirculation({resistance:0,compliance:1,inflow:1}));
});
test('graph candidate must cite exact source text and a permitted category',()=>{
  const records=[{id:'O1.1',text:'Reported a walk outside.'}];
  const good={record_id:'O1.1',category:'reported_exposure',quote:'walk outside'};
  assert.deepEqual(validateGraphCandidates(records,[good,good,{...good,quote:'invented'},{...good,category:'diagnosis'},{...good,record_id:'O2.1'}]),[good]);
});
test('external opinion preserves unverified attribution and validates date',()=>{
  const a={subjectKey:'["pet","A"]',date:'2026-12-01',clinician:' Clinic ',opinion:' Written note '};
  assert.equal(normalizeOpinion(a).provenance,'user_transcribed_unverified');
  assert.equal(normalizeOpinion(a).clinician,'Clinic');
  assert.throws(()=>normalizeOpinion({...a,date:'2026-02-30'}));
  assert.throws(()=>normalizeOpinion({...a,subjectKey:'["other","A"]'}));
});
