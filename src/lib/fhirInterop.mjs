const asText = (value) => typeof value === "string" ? value.trim() : "";
const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(asText(value)) && !Number.isNaN(Date.parse(value));
const safeId = (value) => asText(value).replace(/[^A-Za-z0-9.-]/g, "-").slice(0, 64) || "nexora-patient";

export function toFhirPatientBundle(patient) {
  if (!patient || typeof patient !== "object") throw new TypeError("A patient record is required.");
  const name = asText(patient.patient_name || patient.full_name);
  if (!name) throw new TypeError("Patient name is required for export.");
  const resource = {
    resourceType: "Patient", id: safeId(patient.id || patient.mrn || name),
    identifier: patient.mrn ? [{ system: "urn:nexora:mrn", value: asText(patient.mrn) }] : [],
    active: patient.status !== "inactive", name: [{ text: name }],
    gender: ["male", "female", "other", "unknown"].includes(asText(patient.sex).toLowerCase()) ? asText(patient.sex).toLowerCase() : "unknown"
  };
  if (validDate(patient.date_of_birth)) resource.birthDate = patient.date_of_birth;
  if (patient.phone) resource.telecom = [{ system: "phone", value: asText(patient.phone) }];
  return { resourceType: "Bundle", type: "collection", timestamp: new Date().toISOString(), entry: [{ fullUrl: "urn:uuid:" + resource.id, resource }] };
}

export function validateFhirPatientBundle(input) {
  const errors = [];
  const resources = input?.resourceType === "Patient" ? [input] : input?.resourceType === "Bundle" && Array.isArray(input.entry) ? input.entry.map((entry) => entry?.resource).filter(Boolean) : [];
  if (!resources.length) errors.push("Provide a FHIR Patient resource or Bundle containing Patient resources.");
  const patients = resources.filter((resource) => {
    if (resource?.resourceType !== "Patient") return false;
    const hasName = Array.isArray(resource.name) && resource.name.some((entry) => asText(entry?.text) || Array.isArray(entry?.given));
    if (!hasName) errors.push("A Patient resource is missing a name.");
    if (resource.birthDate && !validDate(resource.birthDate)) errors.push("A Patient resource has an invalid birthDate.");
    return hasName && (!resource.birthDate || validDate(resource.birthDate));
  });
  if (resources.some((resource) => resource?.resourceType !== "Patient")) errors.push("Only Patient resources are imported by this NEXORA workflow; other resource types are ignored.");
  return { valid: patients.length > 0 && errors.length === 0, errors, patients };
}

export function fromFhirPatient(resource) {
  if (!resource || resource.resourceType !== "Patient") throw new TypeError("A FHIR Patient resource is required.");
  const nameEntry = Array.isArray(resource.name) ? resource.name[0] : null;
  const name = asText(nameEntry?.text) || [...(nameEntry?.given || []), asText(nameEntry?.family)].filter(Boolean).join(" ");
  return {
    patient_name: name,
    mrn: asText((resource.identifier || []).find((item) => item?.value)?.value || ""),
    date_of_birth: validDate(resource.birthDate) ? resource.birthDate : "",
    sex: ["male", "female", "other", "unknown"].includes(resource.gender) ? resource.gender : "unknown",
    phone: asText((resource.telecom || []).find((item) => item?.system === "phone")?.value || ""),
    status: resource.active === false ? "inactive" : "active"
  };
}
