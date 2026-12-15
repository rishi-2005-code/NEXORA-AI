import test from "node:test";
import assert from "node:assert/strict";
import { analyzeFhirBundleQuality } from "../src/lib/fhirQuality.mjs";

const patient = {
  resourceType: "Patient",
  id: "patient-1",
  identifier: [{ system: "urn:nexora:mrn", value: "MRN-1" }],
  name: [{ text: "Asha Rao" }]
};

test("reports resource counts and resolves references using bundle Patient ids", () => {
  const report = analyzeFhirBundleQuality({
    resourceType: "Bundle",
    type: "collection",
    total: 2,
    entry: [
      { fullUrl: "urn:uuid:patient-1", resource: patient },
      { resource: { resourceType: "Observation", id: "obs-1", subject: { reference: "Patient/patient-1" } } }
    ]
  });
  assert.equal(report.valid, true);
  assert.deepEqual(report.counts, {
    total_entries: 2,
    patient_resources: 1,
    clinical_resources: 1,
    resource_types: { Patient: 1, Observation: 1 }
  });
  assert.equal(report.unresolved_patient_reference_count, 0);
});

test("detects duplicate resource ids and patient MRNs as hard errors", () => {
  const report = analyzeFhirBundleQuality({
    resourceType: "Bundle",
    type: "collection",
    entry: [
      { resource: patient },
      { resource: { ...patient, id: "patient-1" } },
      { resource: { ...patient, id: "patient-2" } }
    ]
  });
  assert.equal(report.valid, false);
  assert.match(report.errors.join(" "), /Duplicate resource identity/);
  assert.match(report.errors.join(" "), /Duplicate patient MRN/);
  assert.equal(report.duplicate_resource_identity_count, 1);
});

test("surfaces missing or dangling patient references as warnings, not fabricated links", () => {
  const report = analyzeFhirBundleQuality({
    resourceType: "Bundle",
    type: "collection",
    entry: [
      { resource: patient },
      { resource: { resourceType: "Observation", id: "obs-1", subject: { reference: "Patient/not-in-this-bundle" } } },
      { resource: { resourceType: "Condition", id: "condition-1" } }
    ]
  });
  assert.equal(report.valid, true);
  assert.equal(report.unresolved_patient_reference_count, 1);
  assert.equal(report.warnings.length, 2);
});

test("detects duplicate fullUrl and bundle count mismatch", () => {
  const report = analyzeFhirBundleQuality({
    resourceType: "Bundle",
    type: "collection",
    total: 99,
    entry: [
      { fullUrl: "urn:uuid:patient-1", resource: patient },
      { fullUrl: "urn:uuid:patient-1", resource: { resourceType: "Observation", id: "obs-1" } }
    ]
  });
  assert.equal(report.valid, false);
  assert.match(report.errors.join(" "), /Duplicate Bundle entry fullUrl/);
  assert.ok(report.warnings.some((item) => item.includes("Bundle.total")));
});

test('malformed patient identifier and telecom fields produce validation errors', () => {
  for (const invalid of [{identifier:{}}, {telecom:'phone'}, {name:null}]) {
    const report = analyzeFhirBundleQuality({...patient, ...invalid});
    assert.equal(report.valid, false);
    assert.match(report.errors.join(' '), /must be an array/);
  }
});
