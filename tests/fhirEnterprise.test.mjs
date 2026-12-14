import test from "node:test";
import assert from "node:assert/strict";
import {
  SUPPORTED_FHIR_RESOURCE_TYPES, buildFhirCollectionBundle, buildFhirTransactionBundle, fromFhirPatientResource,
  getFhirPatientReference, validateFhirBundle
} from "../src/lib/fhirEnterprise.mjs";

const patient = {
  resourceType: "Patient", id: "external-1",
  identifier: [{ system: "urn:nexora:mrn", value: "MRN-100" }],
  name: [{ family: "Rao", given: ["Asha"] }], gender: "female", birthDate: "1994-05-13"
};

test("validates and maps a FHIR Patient plus clinical observations", () => {
  const bundle = { resourceType: "Bundle", type: "collection", entry: [
    { resource: patient },
    { resource: { resourceType: "Observation", id: "obs-1", status: "final", subject: { reference: "Patient/external-1" } } }
  ] };
  const checked = validateFhirBundle(bundle);
  assert.equal(checked.valid, true);
  assert.equal(fromFhirPatientResource(patient).patient_name, "Asha Rao");
  assert.equal(getFhirPatientReference(bundle.entry[1].resource), "external-1");
  assert.equal(getFhirPatientReference({ resourceType: "Observation", subject: { reference: "urn:uuid:patient-uuid" } }), "urn:uuid:patient-uuid");
});

test("rejects unidentified patients and unsupported resource types", () => {
  const checked = validateFhirBundle({ resourceType: "Bundle", entry: [
    { resource: { resourceType: "Patient", name: [{ text: "No MRN" }] } },
    { resource: { resourceType: "Binary", id: "binary-1" } }
  ] });
  assert.equal(checked.valid, false);
  assert.match(checked.errors.join(" "), /MRN/);
  assert.match(checked.errors.join(" "), /Unsupported/);
});

test("builds a FHIR transaction Bundle using PUT resource requests", () => {
  const transaction = buildFhirTransactionBundle([patient]);
  assert.equal(transaction.type, "transaction");
  assert.deepEqual(transaction.entry[0].request, { method: "PUT", url: "Patient/external-1" });
  const identified = buildFhirTransactionBundle([{ resourceType: "Observation", identifier: [{ value: "OBS-22" }] }]);
  assert.deepEqual(identified.entry[0].request, { method: "PUT", url: "Observation/OBS-22" });
  const collection = buildFhirCollectionBundle({ id: "p1", patient_name: "Asha Rao", mrn: "MRN-100" }, []);
  assert.equal(collection.entry[0].resource.resourceType, "Patient");
});

test("includes the additional R4 resources used by hospital workflows and claims", () => {
  for (const resourceType of ["Specimen", "ImagingStudy", "Coverage", "Claim", "Invoice", "ExplanationOfBenefit"]) {
    assert.ok(SUPPORTED_FHIR_RESOURCE_TYPES.includes(resourceType), resourceType + " should be supported.");
  }
});
