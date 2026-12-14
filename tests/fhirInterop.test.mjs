import test from "node:test";
import assert from "node:assert/strict";
import { fromFhirPatient, toFhirPatientBundle, validateFhirPatientBundle } from "../src/lib/fhirInterop.mjs";

test("exports a minimal FHIR Patient Bundle", () => {
  const bundle = toFhirPatientBundle({ id: "p1", patient_name: "Asha Rao", mrn: "MRN-1", date_of_birth: "1994-05-13" });
  assert.equal(bundle.resourceType, "Bundle");
  assert.equal(bundle.entry[0].resource.name[0].text, "Asha Rao");
  assert.equal(bundle.entry[0].resource.birthDate, "1994-05-13");
});
test("validates and imports FHIR Patient records", () => {
  const patient = { resourceType: "Patient", identifier: [{ value: "MRN-2" }], name: [{ text: "Ravi Kumar" }], gender: "male" };
  const checked = validateFhirPatientBundle({ resourceType: "Bundle", entry: [{ resource: patient }] });
  assert.equal(checked.valid, true);
  assert.equal(fromFhirPatient(patient).patient_name, "Ravi Kumar");
});
test("rejects malformed bundles and unnamed patients", () => {
  assert.equal(validateFhirPatientBundle({ resourceType: "Bundle", entry: [] }).valid, false);
  assert.throws(() => toFhirPatientBundle({ mrn: "X" }), /name is required/i);
});
