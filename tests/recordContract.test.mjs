import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanPayload,unpack,ordered,ENTITY_NAMES} from '../src/api/recordContract.mjs';
test('entity contract includes original health entities',()=>{assert.ok(ENTITY_NAMES.includes('Household'));assert.ok(ENTITY_NAMES.includes('Vital'));assert.ok(ENTITY_NAMES.includes('ChatMessage'));});
test('reserved metadata cannot be set by record payload',()=>{assert.deepEqual(cleanPayload({id:'fake',owner_id:'other',entity:'User',created_date:'fake',name:'Demo'}),{name:'Demo'});});
test('metadata wins over payload',()=>{assert.equal(unpack({id:'real',payload:{id:'fake'}}).id,'real');});
test('filter and descending sort',()=>{const rows=[{id:'1',payload:{subject:'human'},created_date:'2026-01-01'},{id:'2',payload:{subject:'human'},created_date:'2026-02-01'},{id:'3',payload:{subject:'pet'},created_date:'2026-03-01'}];assert.equal(ordered(rows,'-created_date',1,{subject:'human'})[0].id,'2');});
test('oversized records rejected',()=>assert.throws(()=>cleanPayload({note:'a'.repeat(20001)})));
