import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRxNormCandidates, normalizeMedicationSafetyResult, toPharmacistReviewState } from "../src/lib/medicationInterop.mjs";

test("normalizes RxNorm approximate matches without treating them as clinical advice", () => {
  const candidates = normalizeRxNormCandidates({ approximateGroup: { candidate: [
    { rxcui: "1049502", name: "Example medicine 10 MG", score: "82" },
    { name: "incomplete candidate" }
  ] } });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].rxcui, "1049502");
});

test("maps missing or invalid medication safety outputs to indeterminate", () => {
  const result = normalizeMedicationSafetyResult({ allergy_status: "clear", interaction_status: "maybe", alerts: [{ summary: "Review" }] });
  assert.equal(result.allergy_status, "clear");
  assert.equal(result.interaction_status, "indeterminate");
  assert.deepEqual(toPharmacistReviewState(result), { allergy_check_status: "reviewed_no_issue", interaction_check_status: "not_checked" });
});


test("treats contradictory provider alerts as an alert even when summary fields say clear", () => {
  const result = normalizeMedicationSafetyResult({
    allergy_status: "clear",
    interaction_status: "clear",
    alerts: [{ type: "interaction", severity: "high", summary: "Potential serious interaction." }]
  });
  assert.equal(result.overall_status, "alert");
});
