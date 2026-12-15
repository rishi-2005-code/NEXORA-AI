import test from "node:test";
import assert from "node:assert/strict";
import { normalizeIntegrationHealthEvent, summarizeIntegrationHealth } from "../src/lib/integrationHealth.mjs";

const events = [
  { integration_key: "ehr_fhir", operation: "health_probe", outcome: "success", status_code: 200, duration_ms: 100, checked_at: "2026-12-14T06:00:00.000Z" },
  { integration_key: "ehr_fhir", operation: "health_probe", outcome: "failure", status_code: 503, duration_ms: 300, failure_code: "http_503", checked_at: "2026-12-14T07:00:00.000Z" },
  { integration_key: "pacs", operation: "study_search", outcome: "success", status_code: 200, duration_ms: 500, checked_at: "2026-12-14T08:00:00.000Z" }
];

test("normalizes health telemetry and rejects unsafe duration/outcome values", () => {
  const value = normalizeIntegrationHealthEvent(events[0]);
  assert.equal(value.status_code, 200);
  assert.equal(value.duration_ms, 100);
  assert.throws(() => normalizeIntegrationHealthEvent({ ...events[0], duration_ms: -1 }));
  assert.throws(() => normalizeIntegrationHealthEvent({ ...events[0], outcome: "maybe" }));
});

test("summarizes success rate, latency, per-integration counts and recent order", () => {
  const summary = summarizeIntegrationHealth(events);
  assert.equal(summary.sample_size, 3);
  assert.equal(summary.successes, 2);
  assert.equal(summary.failures, 1);
  assert.equal(summary.success_rate, 66.7);
  assert.equal(summary.average_duration_ms, 300);
  assert.equal(summary.latest_events[0].integration_key, "pacs");
  const ehr = summary.by_integration.find((item) => item.integration_key === "ehr_fhir");
  assert.equal(ehr.attempts, 2);
  assert.equal(ehr.failures, 1);
  assert.equal(ehr.success_rate, 50);
});

test("returns a safe empty summary and ignores malformed stored rows", () => {
  const summary = summarizeIntegrationHealth([{ integration_key: "", outcome: "unknown" }]);
  assert.equal(summary.sample_size, 0);
  assert.equal(summary.success_rate, null);
  assert.equal(summary.average_duration_ms, null);
});

test('missing and nonnumeric latency never becomes a successful zero sample', () => {
  for (const duration_ms of [null, undefined, '', ' ', false, [], '0x10']) {
    assert.throws(() => normalizeIntegrationHealthEvent({ ...events[0], duration_ms }));
  }
  assert.equal(normalizeIntegrationHealthEvent({ ...events[0], duration_ms: 0 }).duration_ms, 0);
  assert.equal(normalizeIntegrationHealthEvent({ ...events[0], duration_ms: '12.5' }).duration_ms, 13);
});
