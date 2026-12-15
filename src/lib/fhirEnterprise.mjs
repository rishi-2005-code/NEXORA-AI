export const SUPPORTED_FHIR_RESOURCE_TYPES = Object.freeze([
  "Patient", "Organization", "Location", "Practitioner", "PractitionerRole",
  "Encounter", "Observation", "Condition", "AllergyIntolerance", "MedicationRequest",
  "MedicationAdministration", "MedicationDispense", "DiagnosticReport", "ServiceRequest",
  "Specimen", "ImagingStudy", "DocumentReference", "Procedure", "Immunization",
  "Device", "CarePlan", "CareTeam", "Coverage", "Claim", "Account", "ChargeItem",
  "Invoice", "ExplanationOfBenefit"
]);

const text = (value) => typeof value === "string" ? value.trim() : "";
const safeId = (value) => text(value).replace(/[^A-Za-z0-9.-]/g, "-").slice(0, 64) || "nexora-resource";
const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(text(value)) && !Number.isNaN(Date.parse(value));

export function getFhirPatientMrn(resource) {
  const identifiers = Array.isArray(resource?.identifier) ? resource.identifier : [];
  const preferred = identifiers.find((item) => item?.system === "urn:nexora:mrn" && text(item.value));
  const first = identifiers.find((item) => text(item?.value));
  return text((preferred || first)?.value);
}

export function getFhirPatientReference(resource) {
  const candidates = [
    resource?.subject?.reference, resource?.patient?.reference,
    resource?.beneficiary?.reference, resource?.for?.reference,
    resource?.context?.reference
  ];
  const reference = candidates.find((value) => typeof value === "string" && value.trim());
  if (!reference) return "";
  const match = reference.match(/(?:^|\/)Patient\/([^/]+)/);
  if (match) return match[1];
  return reference.startsWith("urn:uuid:") ? reference : "";
}

export function fromFhirPatientResource(resource) {
  if (!resource || resource.resourceType !== "Patient") throw new TypeError("A FHIR Patient resource is required.");
  const entry = Array.isArray(resource.name) ? resource.name[0] : null;
  const name = text(entry?.text) || [...(Array.isArray(entry?.given) ? entry.given : []), text(entry?.family)].filter(Boolean).join(" ");
  return {
    patient_name: name,
    mrn: getFhirPatientMrn(resource),
    date_of_birth: validDate(resource.birthDate) ? resource.birthDate : "",
    sex: ["female", "male", "other", "unknown"].includes(resource.gender) ? resource.gender : "unknown",
    phone: text((Array.isArray(resource.telecom) ? resource.telecom : []).find((item) => item?.system === "phone")?.value),
    status: resource.active === false ? "inactive" : "active"
  };
}

export function toFhirPatientResource(patient) {
  const name = text(patient?.patient_name || patient?.full_name);
  if (!name) throw new TypeError("Patient name is required for FHIR export.");
  const resource = {
    resourceType: "Patient",
    id: safeId(patient.id || patient.mrn || name),
    identifier: patient.mrn ? [{ system: "urn:nexora:mrn", value: text(patient.mrn) }] : [],
    active: patient.status !== "inactive",
    name: [{ text: name }],
    gender: ["male", "female", "other", "unknown"].includes(text(patient.sex).toLowerCase()) ? text(patient.sex).toLowerCase() : "unknown"
  };
  if (validDate(patient.date_of_birth)) resource.birthDate = patient.date_of_birth;
  if (patient.phone) resource.telecom = [{ system: "phone", value: text(patient.phone), use: "mobile" }];
  return resource;
}

export function validateFhirBundle(input) {
  const errors = [];
  const entries = input?.resourceType === "Patient"
    ? [{ resource: input }]
    : input?.resourceType === "Bundle" && Array.isArray(input.entry) ? input.entry : [];
  if (!entries.length) errors.push("Provide a FHIR Patient or Bundle with at least one resource entry.");
  if (entries.length > 500) errors.push("A single import is limited to 500 resources.");
  const accepted = [];
  for (const entry of entries.slice(0, 500)) {
    const resource = entry?.resource;
    if (!resource || typeof resource !== "object" || Array.isArray(resource)) {
      errors.push("Every Bundle entry must contain a resource.");
      continue;
    }
    if (!SUPPORTED_FHIR_RESOURCE_TYPES.includes(resource.resourceType)) {
      errors.push("Unsupported FHIR resource type: " + text(resource.resourceType || "unknown") + ".");
      continue;
    }
    if (resource.resourceType === "Patient") {
      for (const field of ['identifier', 'name', 'telecom']) {
        if (resource[field] !== undefined && !Array.isArray(resource[field])) errors.push('Patient.' + field + ' must be an array.');
      }
      const patient = fromFhirPatientResource(resource);
      if (!patient.patient_name) errors.push("A Patient resource is missing a usable name.");
      if (!patient.mrn) errors.push("A Patient resource is missing an identifier that can be mapped to a local MRN.");
      if (resource.birthDate && !validDate(resource.birthDate)) errors.push("A Patient resource has an invalid birthDate.");
    } else if (!text(resource.id) && !text(entry.fullUrl)) {
      errors.push(resource.resourceType + " must include an id or Bundle entry fullUrl.");
    }
    accepted.push({ ...entry, resource });
  }
  return { valid: errors.length === 0 && accepted.length > 0, errors, entries: accepted };
}

export function buildFhirCollectionBundle(patient, resources = []) {
  const patientResource = toFhirPatientResource(patient);
  const entries = [{
    fullUrl: "urn:uuid:" + patientResource.id,
    resource: patientResource
  }];
  for (const item of resources) {
    if (!item || !SUPPORTED_FHIR_RESOURCE_TYPES.includes(item.resourceType) || item.resourceType === "Patient") continue;
    entries.push({
      fullUrl: "urn:uuid:" + safeId(item.resourceType + "-" + (item.id || entries.length)),
      resource: item
    });
  }
  return {
    resourceType: "Bundle",
    type: "collection",
    timestamp: new Date().toISOString(),
    total: entries.length,
    entry: entries
  };
}

export function buildFhirTransactionBundle(resources = []) {
  const entries = resources.map((resource, index) => {
    if (!resource || !SUPPORTED_FHIR_RESOURCE_TYPES.includes(resource.resourceType)) {
      throw new TypeError("Cannot export an unsupported FHIR resource.");
    }
    const identifier = Array.isArray(resource.identifier) ? resource.identifier.find((item) => text(item?.value)) : null;
    const id = safeId(resource.id || identifier?.value || (resource.resourceType + "-" + (index + 1)));
    return {
      resource: { ...resource, id },
      request: { method: "PUT", url: resource.resourceType + "/" + id }
    };
  });
  if (!entries.length) throw new TypeError("At least one FHIR resource is required for synchronization.");
  return { resourceType: "Bundle", type: "transaction", entry: entries };
}
