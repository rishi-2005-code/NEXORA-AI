import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { emptyWorkspace, addJournal, normalizeReading, normalizeWorkspace, personKey, buildGraph, subjects, memory, baseline, environmental, makePassport, reviewPayload } from '../src/lib/healthIntelligence.mjs';
import { seal, unseal } from '../src/lib/healthVault.mjs';

const time = n => new Date(Date.UTC(2026,0,1,n)).toISOString();
const journal={version:1,title:'Shared trip',context:'Private shared context',observations:[{kind:'human',alias:'A',time:time(1),note:'Human note'},{kind:'pet',alias:'A',time:time(3),note:'Pet note'}]};
const readings=[60,80,70,90].map((value,i)=>normalizeReading({kind:'human',alias:'A',type:'heart_rate',time:time(i),value}));
const w=normalizeWorkspace({...addJournal(emptyWorkspace(),journal),readings:[...readings,normalizeReading({kind:'pet',alias:'A',type:'heart_rate',time:time(4),value:120})]});
const human=personKey('human','A'),pet=personKey('pet','A');

test('graph has separate subject nodes and only recorded relationships',()=>{
  assert.equal(subjects(w).length,2);
  const g=buildGraph(w);
  assert.equal(g.nodes.length,10);
  assert.equal(g.edges.length,9);
  assert.ok(g.edges.every(e=>['reported','recorded in','measured'].includes(e.relation)));
});
test('memory is separated by identity and searchable',()=>{
  assert.equal(memory(w,human).length,5);
  assert.equal(memory(w,pet).length,2);
  assert.equal(memory(w,human,'pet').length,0);
  assert.equal(memory(w,human,'shared trip')[0].id,'O1.1');
});
test('baseline excludes latest and other subject, needs three earlier readings',()=>{
  assert.equal(baseline(w,human,'heart_rate').median,70);
  assert.equal(baseline(w,human,'heart_rate').delta,20);
  assert.equal(baseline(w,pet,'heart_rate').median,null);
  assert.equal(baseline(w,human,'spo2'),null);
});
test('environmental analytics uses time gaps, missing categories stay unknown',()=>{
  assert.equal(environmental(w)[0].nearestHours,2);
  const one=addJournal(emptyWorkspace(),{...journal,observations:[journal.observations[0]]});
  assert.equal(environmental(one)[0].nearestHours,null);
});
test('passport and AI payload exclude unselected subjects and shared context',()=>{
  const p=makePassport(w,human,['O1.1','O1.2']);
  assert.equal(p.records.length,1);
  assert.equal(p.records[0].text,'Human note');
  const payload=reviewPayload(w,human,['O1.1']);
  assert.equal(Object.hasOwn(payload,'alias'),false);
  assert.equal(JSON.stringify(payload).includes('Private shared context'),false);
  assert.throws(()=>makePassport(w,human,['O1.2']));
});
test('invalid readings, duplicate journals and invalid workspaces are rejected',()=>{
  assert.throws(()=>addJournal(w,journal));
  assert.throws(()=>normalizeReading({...readings[0],time:'bad'}));
  assert.throws(()=>normalizeReading({...readings[0],value:-1}));
  assert.throws(()=>normalizeWorkspace({...w,version:2}));
});
test('encrypted passport round trip, randomized encryption, wrong passphrase and tamper rejection',async()=>{
  const p=makePassport(w,human,['O1.1']);
  const pass='long unique passphrase for tests';
  const a=await seal(p,pass,webcrypto), b=await seal(p,pass,webcrypto);
  assert.notEqual(a.iv,b.iv);
  assert.notEqual(a.ciphertext,b.ciphertext);
  assert.deepEqual(await unseal(a,pass,webcrypto),p);
  assert.equal(JSON.stringify(a).includes('Human note'),false);
  await assert.rejects(unseal(a,'incorrect passphrase',webcrypto));
  const c={...a,ciphertext:(a.ciphertext[0]==='a'?'b':'a')+a.ciphertext.slice(1)};
  await assert.rejects(unseal(c,pass,webcrypto));
  await assert.rejects(seal(p,'short',webcrypto));
});
