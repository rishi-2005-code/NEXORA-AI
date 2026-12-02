import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIncident, normalizeObservation, timeline, buildHandoff } from '../src/lib/oneHealth.mjs';

const fixture = {
  "version": 1,
  "title": "Park visit",
  "context": "Outdoor activity",
  "observations": [
    {
      "kind": "pet",
      "alias": "Dog A",
      "time": "2026-12-02T09:00:00.000Z",
      "note": "Pet observation"
    },
    {
      "kind": "human",
      "alias": "Adult A",
      "time": "2026-12-02T10:00:00.000Z",
      "note": "Human observation"
    },
    {
      "kind": "human",
      "alias": "Adult B",
      "time": "2026-12-02T08:00:00.000Z",
      "note": "Earlier note"
    }
  ]
};

test("normalizes the versioned journal and discards extra fields", function(){const result=normalizeIncident({...fixture,secret:'discard',title:' Park visit '});assert.equal(result.title,'Park visit');assert.equal('secret' in result,false);});

test("sorts entries without changing original insertion order", function(){assert.deepEqual(timeline(fixture).map(x=>x.index),[2,0,1]);assert.deepEqual(timeline(fixture,'human').map(x=>x.index),[2,1]);assert.equal(fixture.observations[0].kind,'pet');});

test("human handoff excludes pet identities and notes", function(){const report=buildHandoff(fixture,'human');assert.equal(report.includes('Human observation'),true);assert.equal(report.includes('Dog A'),false);assert.equal(report.includes('Pet observation'),false);assert.equal(report.includes('details omitted'),true);});

test("vet handoff excludes human identities and notes", function(){const report=buildHandoff(fixture,'pet');assert.equal(report.includes('Pet observation'),true);assert.equal(report.includes('Adult A'),false);assert.equal(report.includes('Human observation'),false);});

test("rejects malformed import, invalid timestamps, empty notes and oversized journals", function(){assert.throws(()=>normalizeIncident({...fixture,version:2}));assert.throws(()=>normalizeIncident({...fixture,observations:Array(101).fill(fixture.observations[0])}));assert.throws(()=>normalizeObservation({...fixture.observations[0],time:'2026-02-30T10:00:00.000Z'}));assert.throws(()=>normalizeObservation({...fixture.observations[0],note:' '}));assert.throws(()=>normalizeObservation({...fixture.observations[0],kind:'unknown'}));assert.throws(()=>buildHandoff(fixture,'all'));});

test("empty reports state zero observations without inventing findings", function(){const report=buildHandoff({...fixture,observations:[]},'human');assert.equal(report.includes('Observations for this audience: 0'),true);assert.equal(report.includes('does not establish a shared cause'),true);});
