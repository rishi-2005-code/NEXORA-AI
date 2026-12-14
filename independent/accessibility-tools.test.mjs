import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveCommand,limitMessage,destinations,phrases} from './public/accessibility-tools.mjs';
test('navigation is exact, normalized, allowlisted and never submits arbitrary actions',()=>{
 assert.equal(resolveCommand('  OPEN   CARE PLANNER! ').href,'/app/care-planner');
 assert.equal(resolveCommand('सांकेतिक भाषा।').href,'#sign');
 assert.equal(resolveCommand('open public resources').href,'/community');
 assert.equal(resolveCommand('open appointments').href,'/app/appointments');
 assert.equal(resolveCommand('मेडिकल आईडी').href,'/app/medical-id');
 assert.equal(resolveCommand('interpreter support').href,'/app/community-access');
 for(const input of ['delete account','submit prescription','https://evil.example','javascript:alert(1)','open home and submit',null,'x'.repeat(81)])assert.equal(resolveCommand(input),null);
 assert.ok(destinations.every(d=>d.href.startsWith('/')||d.href.startsWith('#')));
});
test('communication board uses bounded Unicode text and bilingual preset phrases',()=>{
 assert.equal(limitMessage('  नमस्ते  '),'नमस्ते');
 assert.equal(Array.from(limitMessage('😀'.repeat(400))).length,300);
 assert.equal(limitMessage(null),'');
 assert.equal(phrases['en-IN'].length,phrases['hi-IN'].length);
 assert.ok(phrases['en-IN'].includes('Please arrange a qualified interpreter.'));
});
