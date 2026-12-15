import test from "node:test";
import assert from "node:assert/strict";
import { summarizeAIQualityReviews } from "../src/lib/aiQualityMetrics.mjs";

const reviews = [
  { model_name: "NEXORA Triage", model_version: "1.2", use_case: "Symptom triage", review_outcome: "accepted", reviewed_at: "2026-12-13T10:00:00.000Z" },
  { model_name: "NEXORA Triage", model_version: "1.2", use_case: "Symptom triage", review_outcome: "edited", reviewed_at: "2026-12-12T10:00:00.000Z" },
  { model_name: "NEXORA Triage", model_version: "1.2", use_case: "Symptom triage", review_outcome: "unsafe", reviewed_at: "2026-12-11T10:00:00.000Z" },
  { model_name: "Visit Prep", model_version: "", use_case: "Visit preparation", review_outcome: "rejected", reviewed_at: "2026-12-10T10:00:00.000Z" },
  { model_name: "Old model", review_outcome: "accepted", reviewed_at: "2026-10-01T10:00:00.000Z" },
  { model_name: "Future row", review_outcome: "accepted", reviewed_at: "2026-12-20T10:00:00.000Z" },
  { model_name: "Missing timestamp", review_outcome: "accepted" }
];

test("calculates rates against the observed sample, excluding out-of-window rows", () => {
  const result = summarizeAIQualityReviews(reviews, { windowDays: 30, asOf: "2026-12-14T12:00:00.000Z" });
  assert.equal(result.sample_size, 4);
  assert.deepEqual(result.outcome_counts, { accepted: 1, edited: 1, rejected: 1, unsafe: 1 });
  assert.equal(result.clinician_intervention_count, 3);
  assert.equal(result.clinician_intervention_rate, 75);
  assert.equal(result.rejected_or_unsafe_rate, 50);
  assert.equal(result.unsafe_count, 1);
});

test("groups review outcomes by model, version and use case", () => {
  const result = summarizeAIQualityReviews(reviews, { asOf: "2026-12-14T12:00:00.000Z" });
  const triage = result.by_model.find((row) => row.model_name === "NEXORA Triage");
  assert.equal(triage.sample_size, 3);
  assert.equal(triage.accepted, 1);
  assert.equal(triage.edited, 1);
  assert.equal(triage.unsafe, 1);
  assert.equal(triage.clinician_intervention_rate, 66.7);
});

test("returns null rates for an empty sample and clamps reporting window", () => {
  const result = summarizeAIQualityReviews([], { windowDays: 999, asOf: "2026-12-14T12:00:00.000Z" });
  assert.equal(result.window_days, 365);
  assert.equal(result.sample_size, 0);
  assert.equal(result.clinician_intervention_rate, null);
  assert.equal(result.rejected_or_unsafe_rate, null);
  assert.match(result.interpretation, /not model accuracy/);
});

test('does not count coerced timestamps or date-only reviews as timed observations', () => {
  const sample = [null, 2026, ['2026-12-13'], '2026-12-13', 'invalid', '2026-12-13T10:00:00Z'].map(reviewed_at => ({review_outcome:'accepted',reviewed_at}));
  assert.equal(summarizeAIQualityReviews(sample,{asOf:'2026-12-14T12:00:00Z'}).sample_size,1);
  assert.equal(summarizeAIQualityReviews([],null).sample_size,0);
});
