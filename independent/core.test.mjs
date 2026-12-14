import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, normalizeVital, stockProjection } from './core.mjs';
import { makeServer } from './server.mjs';
import { generateKeyPairSync, sign } from 'node:crypto';
import { searchKnowledge } from './knowledge.mjs';
const setup=()=>{const s=openStore();for(const [org,email,role] of [['A','admin@a.test','admin'],['B','admin@b.test','admin'],['A','pharm@a.test','pharmacist']])s.createUser({org,email,role,password:'synthetic-only-password'});const login=email=>s.actor(s.login(email,'synthetic-only-password'));return {s,a:login('admin@a.test'),b:login('admin@b.test'),p:login('pharm@a.test')};};
test('atomic admission and tenant separation',()=>{const {s,a,b}=setup();const p=s.addPatient(a,{alias:'Demo',subject:'human'}),bed=s.addBed(a,{label:'1'});const admit=s.admit(a,{patientId:p.id,bedId:bed.id});assert.throws(()=>s.admit(a,{patientId:p.id,bedId:bed.id}),{status:409});assert.throws(()=>s.admit(b,{patientId:p.id,bedId:bed.id}),{status:404});assert.equal(s.snapshot(b).patients.length,0);s.discharge(a,admit);assert.equal(s.snapshot(a).beds[0].admission_id,null);assert.equal(s.verifyAudit(a),true);s.db.close();});
test('roles, consent, unit normalization and audit integrity',()=>{const {s,a,p}=setup();const patient=s.addPatient(a,{alias:'Demo',subject:'human'});const v={patientId:patient.id,type:'glucose',value:5.5,unit:'mmol/L'};assert.throws(()=>s.addVital(a,v),{status:403});assert.throws(()=>s.addPatient(p,{alias:'Denied',subject:'human'}),{status:403});s.setConsent(a,{patientId:patient.id,purpose:'remote_monitoring',active:true});assert.equal(s.addVital(a,v).value,99.1);s.setConsent(a,{patientId:patient.id,purpose:'remote_monitoring',active:false});assert.throws(()=>s.addVital(a,v),{status:403});assert.throws(()=>normalizeVital('glucose',100,'mmol/L'),{status:400});s.db.exec("UPDATE audit SET action='changed' WHERE seq=1");assert.equal(s.verifyAudit(a),false);s.db.close();});
test('incident state is local and stock estimate deterministic',()=>{const {s,a,p}=setup();const i=s.addIncident(a,{category:'emergency_drill',label:'Practice'});assert.equal(i.dispatch,false);assert.throws(()=>s.advanceIncident(a,{id:i.id,state:'closed'}),{status:409});s.advanceIncident(a,{id:i.id,state:'acknowledged'});assert.equal(s.advanceIncident(a,{id:i.id,state:'closed'}).dispatch,false);assert.equal(s.saveStock(p,{sku:'DEMO',quantity:20,dailyUse:5,leadDays:7}).reorderQuantity,15);assert.equal(stockProjection(20,0,7).daysRemaining,null);s.db.close();});
test('HTTP origin enforcement, unauthenticated rejection and session logout',async()=>{const {s}=setup();const origin='http://127.0.0.1:8080';const server=makeServer(s,{origin});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port;try{assert.equal((await fetch(url+'/api/workspace')).status,401);const body=JSON.stringify({email:'admin@a.test',password:'synthetic-only-password'});assert.equal((await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body})).status,403);const login=await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json',origin},body});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];assert.equal((await fetch(url+'/api/workspace',{headers:{cookie}})).status,200);await fetch(url+'/api/logout',{method:'POST',headers:{cookie,origin}});assert.equal((await fetch(url+'/api/workspace',{headers:{cookie}})).status,401);}finally{await new Promise(resolve=>server.close(resolve));s.db.close();}});

test('device signature, atomic batch, replay, and revocation',()=>{
  const {s,a,b}=setup();const p=s.addPatient(a,{alias:'Synthetic',subject:'human'});
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');const device=s.registerDevice(a,{patientId:p.id,publicKey:publicKey.export({type:'spki',format:'pem'})});
  assert.throws(()=>s.disableDevice(b,{id:device.id}),{status:404});
  const t=String(Math.floor(Date.now()/1000));
  const payload=(eventId,readings)=>JSON.stringify({deviceId:device.id,eventId,observedAt:new Date().toISOString(),readings});
  const signed=raw=>sign(null,Buffer.from(t+'.'+raw),privateKey).toString('hex');
  const reading={type:'glucose',value:5.5,unit:'mmol/L'},raw=payload('one',[reading]);
  assert.throws(()=>s.ingestDevice(raw,t,signed(raw)),{status:403});
  s.setConsent(a,{patientId:p.id,purpose:'remote_monitoring',active:true});
  assert.throws(()=>s.ingestDevice(raw,t,'00'.repeat(64)),{status:401});
  const invalid=payload('bad',[reading,{type:'spo2',value:1000,unit:'%'}]);
  assert.throws(()=>s.ingestDevice(invalid,t,signed(invalid)),{status:400});
  assert.equal(s.snapshot(a).vitals.length,0);
  assert.deepEqual(s.ingestDevice(raw,t,signed(raw)),{accepted:1,duplicate:false});
  assert.deepEqual(s.ingestDevice(raw,t,signed(raw)),{accepted:0,duplicate:true});
  assert.equal(s.snapshot(a).vitals[0].value,99.1);
  s.disableDevice(a,{id:device.id});assert.throws(()=>s.ingestDevice(raw,t,signed(raw)),{status:401});
  s.db.close();
});
test('FHIR export scoped, explicit consent and valid units',()=>{
  const {s,a,b}=setup();const p=s.addPatient(a,{alias:'Synthetic',subject:'human'});
  assert.throws(()=>s.exportFhir(a,{patientId:p.id}),{status:403});
  assert.throws(()=>s.exportFhir(b,{patientId:p.id}),{status:404});
  s.setConsent(a,{patientId:p.id,purpose:'remote_monitoring',active:true});
  s.addVital(a,{patientId:p.id,type:'heart_rate',value:70,unit:'bpm'});
  s.setConsent(a,{patientId:p.id,purpose:'data_exchange',active:true});
  const result=s.exportFhir(a,{patientId:p.id});
  assert.equal(result.resourceType,'Bundle');assert.equal(result.entry.length,2);assert.equal(result.entry[1].resource.valueQuantity.code,'/min');
  s.db.close();
});
test('local evidence retrieval abstains and rejects fabricated model IDs',async()=>{
  assert.equal((await searchKnowledge('quantum bananas')).status,'insufficient_evidence');
  const offline=await searchKnowledge('bed occupancy');assert.equal(offline.evidence[0].id,'OPS-01');
  const mocked=await searchKnowledge('bed occupancy',{model:'test',fetcher:async()=>({ok:true,json:async()=>({response:JSON.stringify({ids:['made-up']})})})});
  assert.equal(mocked.source,'local_provider_unavailable');assert.equal(mocked.evidence[0].id,'OPS-01');
});

test('synthetic migration is dry-run, idempotent and atomic',()=>{
  const {s,a,b}=setup();
  const fixture={schema:'nexora.synthetic.v1',synthetic:true,dryRun:true,patients:[{sourceId:'demo-p1',alias:'DEMO-P1',subject:'human'}],beds:[{sourceId:'demo-bed1',label:'DEMO-BED1'}]};
  assert.equal(s.importFixture(a,fixture).created,2);assert.equal(s.snapshot(a).patients.length,0);
  assert.equal(s.importFixture(a,{...fixture,dryRun:false}).created,2);
  assert.equal(s.importFixture(a,{...fixture,dryRun:false}).unchanged,2);
  assert.equal(s.snapshot(b).patients.length,0);
  const broken={...fixture,dryRun:false,patients:[{sourceId:'demo-p2',alias:'DEMO-P2',subject:'human'},{sourceId:'demo-p3',alias:'invalid',subject:'human'}],beds:[]};
  assert.throws(()=>s.importFixture(a,broken),{status:400});assert.equal(s.snapshot(a).patients.length,1);
  assert.throws(()=>s.importFixture(a,{...fixture,dryRun:false,patients:[{...fixture.patients[0],alias:'DEMO-CHANGED'}]}),{status:409});
  s.db.close();
});
test('OPD ticket states and tenant-scoped queue metrics',()=>{
  const {s,a,b,p}=setup();const patient=s.addPatient(a,{alias:'DEMO-P',subject:'human'});
  const q=s.createQueue(a,{patientId:patient.id,department:'OPD'});
  assert.throws(()=>s.createQueue(a,{patientId:patient.id,department:'OPD'}),{status:409});
  assert.throws(()=>s.advanceQueue(b,{id:q.id,state:'in_service'}),{status:404});
  assert.throws(()=>s.advanceQueue(p,{id:q.id,state:'in_service'}),{status:403});
  assert.equal(s.snapshot(a).queueMetrics[0].waiting,1);
  s.advanceQueue(a,{id:q.id,state:'in_service'});assert.equal(s.snapshot(a).queueMetrics[0].inService,1);
  s.advanceQueue(a,{id:q.id,state:'completed'});assert.equal(s.snapshot(a).queueMetrics[0].completedWaitSamples,1);
  assert.equal(s.snapshot(b).queue.length,0);s.db.close();
});
