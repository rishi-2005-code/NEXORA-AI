import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVital, summarizeVitals } from '../src/lib/vitalHistory.mjs';

const record = (type, value, date = '2026-01-01T10:00:00Z', subject = 'human') => ({
  type, value, created_date: date, subject,
});

test('normalizes valid readings with units, including zero steps', () => {
  assert.deepEqual(normalizeVital('heart_rate', '72'), { type: 'heart_rate', value: 72, unit: 'bpm' });
  assert.equal(normalizeVital('spo2', 98.5).value, 98.5);
  assert.equal(normalizeVital('steps', 0).value, 0);
  assert.equal(normalizeVital('fall', 1).value, 1);
});

test('rejects malformed and out-of-domain values', () => {
  for (const value of ['', ' ', null, undefined, true, NaN, Infinity, -1, 'abc', 72.5]) {
    assert.equal(normalizeVital('heart_rate', value), null);
  }
  assert.equal(normalizeVital('heart_rate', 0), null);
  assert.equal(normalizeVital('spo2', 101), null);
  assert.equal(normalizeVital('spo2', 0), null);
  assert.equal(normalizeVital('steps', 1.5), null);
  assert.equal(normalizeVital('fall', 2), null);
  assert.equal(normalizeVital('unknown', 10), null);
  assert.equal(normalizeVital('toString', 10), null);
});

test('summarizes valid readings in chronological order for one subject only', () => {
  const records = [record('heart_rate', 60), record('heart_rate', 80, '2026-01-02T10:00:00Z'),
    record('heart_rate', 100, '2026-01-03T10:00:00Z', 'pet'), record('heart_rate', -1),
    record('spo2', 97), record('spo2', 99, '2026-01-02T10:00:00Z'),
    record('steps', 500), record('steps', 0, '2026-01-02T10:00:00Z'),
    record('fall', 1), record('heart_rate', 200, 'invalid'), null];
  const before = JSON.stringify(records);
  const result = summarizeVitals(records, 'human');
  assert.deepEqual(result.heart_rate, { count: 2, latest: 80, average: 70, min: 60, max: 80 });
  assert.deepEqual(result.spo2, { count: 2, latest: 99, average: 98, min: 97, max: 99 });
  assert.equal(result.latestSteps, 0);
  assert.equal(result.fallCount, 1);
  assert.equal(result.count, 7);
  assert.equal(summarizeVitals(records, 'pet').heart_rate.latest, 100);
  assert.equal(JSON.stringify(records), before);
});

test('empty history has no fabricated averages or step totals', () => {
  assert.deepEqual(summarizeVitals([], 'human'), {
    heart_rate: null, spo2: null, latestSteps: null, fallCount: 0, count: 0,
  });
});

test('rejects hexadecimal and exponent strings and handles missing history', () => {
  for (const value of ['0x48', '0b1001', '7e1']) assert.equal(normalizeVital('heart_rate', value), null);
  assert.equal(normalizeVital('spo2', ' 98.5 ').value, 98.5);
  assert.deepEqual(summarizeVitals(null, 'human'), summarizeVitals([], 'human'));
});
