import test from "node:test";
import assert from "node:assert/strict";
import { buildPatientDataExport } from "../src/lib/patientDataExport.mjs";

const patient = {
  id: "p-1", organization_id: "org-1", mrn: "MRN-1", patient_name: "Asha Rao",
  date_of_birth: "1994-05-13", allergies: "Penicillin", access_token: "must-not-export"
};
const request = { id: "req-1", request_type: "export", status: "in_review", requested_at: "2026-12-01T00:00:00.000Z", requester_contact: "private-contact" };

test("builds a bounded, patient-scoped export with linked records", () => {
  const result = buildPatientDataExport({
    organizationId: "org-1", patient, request,
    appointments: [{ id: "a-1", patient_record_id: "p-1", patient_name: "Asha Rao", join_url: "https://secret.invalid" }],
    telehealth_sessions: [{ id: "t-1", status: "ready", join_url: "https://secret.invalid", provider_session_id: "secret-session" }],
    vitals: [{ id: "v-1", type: "heart_rate", value: 72, unit: "bpm" }],
    encounters: [{ id: "enc-1", encounter_number: "ENC-1", chief_complaint: "Fever", internal_secret: "do not export" }],
    clinical_notes: [{ id: "note-1", status: "signed", assessment: "Clinician assessment", author_email: "private" }],
    lab_results: [{ id: "lab-1", analyte: "Hemoglobin", value: "13.2", unit: "g/dL", analyzer_token: "private" }],
    radiology_reports: [{ id: "rad-1", impression: "No acute finding", status: "final", viewer_url: "private" }],
    hospital_invoices: [{ id: "inv-1", invoice_number: "INV-1", total: 1000, internal_note: "private" }],
    invoice_payments: [{ id: "pay-1", payment_reference: "PAY-1", amount: 500, card_token: "private" }],
    insurance_claims: [{ id: "claim-1", insurer_name: "Example Health", status: "submitted", secret: "private" }],
    stock_movements: [{ id: "move-1", stock_item_id: "stock-1", movement_type: "dispense", quantity: 1, patient_record_id: "p-1" }],
    clinical_resources: [{ resource_type: "Observation", external_id: "src|Observation/1", source_system: "EHR", resource: { resourceType: "Observation", id: "1" } }],
    generatedAt: "2026-12-14T12:00:00.000Z"
  });
  assert.equal(result.patient.mrn, "MRN-1");
  assert.equal(result.records.appointments.length, 1);
  assert.equal(Object.hasOwn(result.patient, "access_token"), false);
  assert.equal(Object.hasOwn(result.privacy_request, "requester_contact"), false);
  assert.equal(Object.hasOwn(result.records.appointments[0], "join_url"), false);
  assert.equal(result.records.telehealth_sessions[0].status, "ready");
  assert.equal(Object.hasOwn(result.records.telehealth_sessions[0], "join_url"), false);
  assert.equal(Object.hasOwn(result.records.telehealth_sessions[0], "provider_session_id"), false);
  assert.equal(result.records.clinical_resources[0].resource.resourceType, "Observation");
  assert.equal(result.records.encounters[0].encounter_number, "ENC-1");
  assert.equal(Object.hasOwn(result.records.encounters[0], "internal_secret"), false);
  assert.equal(result.records.clinical_notes[0].assessment, "Clinician assessment");
  assert.equal(Object.hasOwn(result.records.clinical_notes[0], "author_email"), false);
  assert.equal(result.records.lab_results[0].value, "13.2");
  assert.equal(Object.hasOwn(result.records.lab_results[0], "analyzer_token"), false);
  assert.equal(result.records.radiology_reports[0].impression, "No acute finding");
  assert.equal(Object.hasOwn(result.records.radiology_reports[0], "viewer_url"), false);
  assert.equal(result.records.hospital_invoices[0].total, 1000);
  assert.equal(Object.hasOwn(result.records.invoice_payments[0], "card_token"), false);
  assert.equal(Object.hasOwn(result.records.insurance_claims[0], "secret"), false);
  assert.equal(result.records.stock_movements[0].movement_type, "dispense");
  assert.equal(result.record_counts.appointments, 1);
  assert.equal(result.record_counts.encounters, 1);
  assert.equal(result.record_counts.clinical_notes, 1);
  assert.equal(result.record_counts.lab_results, 1);
  assert.equal(result.record_counts.hospital_invoices, 1);
  assert.deepEqual(result.possibly_truncated_categories, []);
  assert.equal(result.record_limit_per_category, 250);
  assert.match(result.delivery_notice, /does not itself establish statutory fulfilment/);
});

test("refuses exports without organization scope or an in-review access/export request", () => {
  assert.throws(() => buildPatientDataExport({ patient, request, organizationId: "" }), /Organization context/);
  assert.throws(() => buildPatientDataExport({ patient, request: { ...request, status: "pending" }, organizationId: "org-1" }), /must be in review/);
  assert.throws(() => buildPatientDataExport({ patient, request: { ...request, request_type: "deletion" }, organizationId: "org-1" }), /must be in review/);
});

test("always returns stable empty arrays for missing record groups", () => {
  const result = buildPatientDataExport({ organizationId: "org-1", patient, request });
  for (const value of Object.values(result.records)) assert.deepEqual(value, []);
  assert.deepEqual(result.possibly_truncated_categories, []);
});

test("marks categories at the page cap as potentially truncated", () => {
  const appointments = Array.from({ length: 250 }, (_, index) => ({ id: "a-" + index, patient_name: "Asha Rao" }));
  const result = buildPatientDataExport({ organizationId: "org-1", patient, request, appointments });
  assert.deepEqual(result.possibly_truncated_categories, ["appointments"]);
  assert.equal(result.record_counts.appointments, 250);
});
