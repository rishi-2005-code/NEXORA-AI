import test from "node:test";
import assert from "node:assert/strict";
import { validatePrivacyRequestCompletion } from "../src/lib/privacyRequestWorkflow.mjs";

const request = { request_type: "export", status: "in_review", export_package_generated_at: "2026-12-14T12:00:00.000Z" };

test("requires review status, a generated export and a substantive delivery note", () => {
  assert.throws(() => validatePrivacyRequestCompletion({ ...request, status: "pending" }, "Delivered securely today."), /Move the privacy request to review/);
  assert.throws(() => validatePrivacyRequestCompletion({ ...request, export_package_generated_at: "" }, "Delivered securely by verified portal on Dec 14."), /Prepare the patient-data export/);
  assert.throws(() => validatePrivacyRequestCompletion(request, "Delivered."), /at least 30 characters/);
  assert.equal(
    validatePrivacyRequestCompletion(request, "Delivered to verified requester through the approved secure portal on 14 Dec."),
    "Delivered to verified requester through the approved secure portal on 14 Dec."
  );
});

test("requires a resolution note for non-export request types too", () => {
  assert.throws(() => validatePrivacyRequestCompletion({ request_type: "correction", status: "in_review" }, ""), /actual resolution/);
  assert.equal(validatePrivacyRequestCompletion({ request_type: "correction", status: "in_review" }, "Correction reviewed and entered in the source record."), "Correction reviewed and entered in the source record.");
});

test('invalid export timestamp cannot satisfy completion prerequisite', () => {
  for (const export_package_generated_at of [true, 'invalid', {}, '2026', '2026-99-99T12:00:00Z']) {
    assert.throws(() => validatePrivacyRequestCompletion({...request, export_package_generated_at}, 'Delivered through the verified requester portal.'), /Prepare the patient-data export/);
  }
});
