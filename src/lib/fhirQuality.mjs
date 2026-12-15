import { validateFhirBundle, getFhirPatientReference } from "./fhirEnterprise.mjs";

const clean = (value) => typeof value === "string" ? value.trim() : "";

export function analyzeFhirBundleQuality(input) {
  const validation = validateFhirBundle(input);
  const entries = validation.entries || [];
  const errors = [...validation.errors];
  const warnings = [];
  const resourceCounts = {};
  const resourceIds = new Map();
  const fullUrls = new Set();
  const patientIds = new Set();
  const patientMrns = new Set();
  const unresolvedReferences = [];

  for (const entry of entries) {
    const resource = entry.resource;
    const type = clean(resource.resourceType) || "Unknown";
    resourceCounts[type] = (resourceCounts[type] || 0) + 1;

    const id = clean(resource.id);
    const identity = id ? type + "/" + id : "";
    if (identity) {
      if (resourceIds.has(identity)) {
        errors.push("Duplicate resource identity in bundle: " + identity + ".");
      } else {
        resourceIds.set(identity, true);
      }
    }

    const fullUrl = clean(entry.fullUrl);
    if (fullUrl) {
      if (fullUrls.has(fullUrl)) errors.push("Duplicate Bundle entry fullUrl: " + fullUrl + ".");
      fullUrls.add(fullUrl);
    }

    if (type === "Patient") {
      if (id) patientIds.add(id);
      if (fullUrl) patientIds.add(fullUrl);
      const identifiers = Array.isArray(resource.identifier) ? resource.identifier : [];
      const mrn = clean(identifiers.find((item) => clean(item?.system) === "urn:nexora:mrn")?.value)
        || clean(identifiers.find((item) => clean(item?.value))?.value);
      if (mrn) {
        const normalizedMrn = mrn.toLocaleLowerCase();
        if (patientMrns.has(normalizedMrn)) errors.push("Duplicate patient MRN in bundle: " + mrn + ".");
        patientMrns.add(normalizedMrn);
      }
    }
  }

  for (const entry of entries) {
    const resource = entry.resource;
    const type = clean(resource.resourceType);
    if (type === "Patient") continue;
    const reference = getFhirPatientReference(resource);
    if (!reference) {
      warnings.push(type + "/" + (clean(resource.id) || "unknown") + " has no resolvable Patient reference.");
      continue;
    }
    const normalizedReference = reference.replace(/^urn:uuid:/, "");
    if (!patientIds.has(reference) && !patientIds.has(normalizedReference)) {
      unresolvedReferences.push({ resource_type: type, resource_id: clean(resource.id), reference });
    }
  }

  for (const item of unresolvedReferences) {
    warnings.push(item.resource_type + "/" + (item.resource_id || "unknown") + " references a Patient not included in this bundle: " + item.reference + ".");
  }

  if (input?.resourceType === "Bundle" && !clean(input.type)) {
    warnings.push("Bundle.type is missing; confirm the source system intended a collection or transaction bundle.");
  }
  if (input?.resourceType === "Bundle" && Number.isInteger(input.total) && input.total !== entries.length) {
    warnings.push("Bundle.total (" + input.total + ") does not match the number of entries (" + entries.length + ").");
  }
  if (input?.timestamp && (!Number.isFinite(Date.parse(input.timestamp)) || Number.isNaN(Date.parse(input.timestamp)))) {
    warnings.push("Bundle.timestamp is not a parseable date-time.");
  }

  return {
    valid: validation.valid && errors.length === 0,
    errors: [...new Set(errors)],
    warnings: [...new Set(warnings)],
    counts: {
      total_entries: entries.length,
      patient_resources: entries.filter((entry) => entry.resource.resourceType === "Patient").length,
      clinical_resources: entries.filter((entry) => entry.resource.resourceType !== "Patient").length,
      resource_types: resourceCounts
    },
    duplicate_resource_identity_count: Math.max(0, errors.filter((item) => item.startsWith("Duplicate resource identity")).length),
    unresolved_patient_reference_count: unresolvedReferences.length,
    unresolved_patient_references: unresolvedReferences.slice(0, 50)
  };
}
