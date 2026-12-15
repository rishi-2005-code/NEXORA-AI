import test from 'node:test';import assert from 'node:assert/strict';import {preflightIndiaDocument} from './india-interop.mjs';
test('ABDM structural preflight fails malformed profiles and unresolved section references',()=>{
 const root='https://nrces.in/ndhm/fhir/r4/StructureDefinition/',a={role:'clinician'},b={synthetic:true,consent:true,bundle:{resourceType:'Bundle',type:'document',meta:{profile:[root+'DocumentBundle']},identifier:{system:'urn:demo',value:'DEMO-X'},timestamp:'2026-01-01T00:00:00Z',entry:[{fullUrl:'urn:uuid:comp',resource:{resourceType:'Composition',meta:{profile:[root+'OPConsultRecord']},subject:{reference:'urn:uuid:patient'},author:[{reference:'urn:uuid:author'}],section:[{entry:[{reference:'urn:uuid:patient'}]}]}},{fullUrl:'urn:uuid:patient',resource:{resourceType:'Patient'}},{fullUrl:'urn:uuid:author',resource:{resourceType:'Practitioner'}}]}};
 assert.equal(preflightIndiaDocument(a,b).status,'preflight_passed');
 b.bundle.entry[0].resource.section[0].entry[0].reference='urn:uuid:missing';assert.equal(preflightIndiaDocument(a,b).status,'preflight_failed');
 b.bundle.meta.profile={};assert.equal(preflightIndiaDocument(a,b).profileConformance,false);
});
