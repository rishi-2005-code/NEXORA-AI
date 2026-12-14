import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openPostgres} from './postgres.mjs';
import {openStore} from './core.mjs';
import {personalRecords} from './personal-records.mjs';
import {hospitalWorkflows} from './hospital-workflows.mjs';
assert.ok(process.env.DATABASE_URL,'Dedicated test DATABASE_URL required');
const db=openPostgres(process.env.DATABASE_URL,{allowLocal:true}),s=openStore(':memory:',db);
try{
 const p=personalRecords(db),h=hospitalWorkflows(s),org=randomUUID(),email=org+'@example.test';
 s.createUser({org,email,password:'synthetic-only-password',role:'admin'});
 const a=s.actor(s.login(email,'synthetic-only-password'));
 const patient=s.addPatient(a,{alias:'DEMO-P',subject:'human'}),bed=s.addBed(a,{label:'DEMO-BED'});
 const ad=s.admit(a,{patientId:patient.id,bedId:bed.id});
 assert.throws(()=>s.admit(a,{patientId:patient.id,bedId:bed.id}),{status:409});
 s.setConsent(a,{patientId:patient.id,purpose:'remote_monitoring',active:true});
 assert.equal(s.addVital(a,{patientId:patient.id,type:'heart_rate',value:80,unit:'bpm'}).value,80);
 p.create(a,{kind:'Vital',data:{subject:'human',type:'heart_rate',value:80,unit:'bpm',source:'manual'}});
 assert.equal(p.list(a,{kind:'Vital',filter:{subject:'human'}}).length,1);
 assert.equal(p.list(a,{kind:'Vital'}).length,1);
 const invoice=h.createInvoice(a,{patientId:patient.id,label:'Demo',amountPaise:3000000000});
 h.pay(a,{invoiceId:invoice.id,amountPaise:100,reference:'DEMO-PAY'});
 assert.equal(h.snapshot(a).invoices[0].paid_paise,100);
 s.discharge(a,ad);assert.equal(s.verifyAudit(a),true);
 console.log('PostgreSQL end-to-end store integration passed');
}finally{db.close();}
