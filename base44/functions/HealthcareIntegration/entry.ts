import { createClientFromRequest } from "npm:@base44/sdk@0.8.44";
import {
  buildFhirCollectionBundle, buildFhirTransactionBundle, fromFhirPatientResource,
  getFhirPatientReference, validateFhirBundle
} from "../../../src/lib/fhirEnterprise.mjs";
import { analyzeFhirBundleQuality } from "../../../src/lib/fhirQuality.mjs";
import { normalizeIntegrationHealthEvent } from "../../../src/lib/integrationHealth.mjs";
import { encryptClinicalPayload, decryptClinicalPayload } from "../../../src/lib/phiCrypto.mjs";
import { normalizeMedicationSafetyResult, normalizeRxNormCandidates, toPharmacistReviewState } from "../../../src/lib/medicationInterop.mjs";

const ADMIN = ["hospital_admin"];
const CLINICAL = ["hospital_admin", "clinician"];
const OPERATIONS = ["hospital_admin", "operations"];
const PHARMACY = ["hospital_admin", "pharmacist"];
const txt = (value, max = 500) => typeof value === "string" ? value.trim().slice(0, max) : "";
const json = (data, status = 200) => Response.json(data, { status });
const integrationSecretPattern = /^NEXORA_INTEGRATION_[A-Z0-9_]{3,60}$/;

function env(name) {
  try { return Deno.env.get(name) || ""; } catch { return ""; }
}

function safeEndpoint(value) {
  const url = new URL(txt(value, 1000));
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new Error("Integration endpoints must be HTTPS base URLs without embedded credentials, query strings or fragments.");
  }
  const allowlist = env("NEXORA_ALLOWED_INTEGRATION_HOSTS").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  if (!allowlist.length || !allowlist.includes(url.hostname.toLowerCase())) {
    throw new Error("This endpoint host is not allowlisted. Add its exact hostname to NEXORA_ALLOWED_INTEGRATION_HOSTS in the backend secrets.");
  }
  return url;
}

function connectionHeaders(connection) {
  const headers = { Accept: "application/fhir+json, application/dicom+json, application/json" };
  if (connection.auth_mode === "bearer_env") {
    const keyName = txt(connection.secret_env_key, 80);
    if (!integrationSecretPattern.test(keyName)) throw new Error("Configure a backend secret reference beginning with NEXORA_INTEGRATION_.");
    const token = env(keyName);
    if (!token) throw new Error("The referenced backend integration secret is not configured.");
    headers.Authorization = "Bearer " + token;
  }
  return headers;
}

function atBase(base, suffix) {
  return base.toString().replace(/\/+$/, "") + suffix;
}

function createMembershipContext(base44, body, actor) {
  return Promise.resolve().then(async () => {
    const rows = await base44.asServiceRole.entities.HospitalStaff.filter(
      { user_id: actor.id, status: "active" }, "-created_date", 50
    );
    const membership = rows.find((item) =>
      item.organization_id === body.organization_id &&
      ["hospital_admin", "clinician", "nurse", "pharmacist", "operations", "analyst"].includes(item.role)
    );
    if (!membership) throw new Error("No active hospital staff membership found for this organization.");
    return membership;
  });
}

function mapFhirId(resource) {
  return txt(resource.id, 120) || txt(resource.identifier?.find((item) => item?.value)?.value, 120);
}

export default async function(request) {
  try {
    const base44 = createClientFromRequest(request);
    const actor = await base44.auth.me();
    if (!actor?.id) return json({ error: "Authentication required." }, 401);
    const raw = await request.text();
    if (raw.length > 1500000) return json({ error: "Request too large." }, 413);
    const body = raw ? JSON.parse(raw) : {};
    const action = txt(body.action, 60);
    const membership = await createMembershipContext(base44, body, actor);
    const orgId = membership.organization_id;
    const role = membership.role;
    const service = base44.asServiceRole;
    const assertRole = (roles) => { if (!roles.includes(role)) throw new Error("Your hospital role is not authorized for this action."); };
    const requireConsent = async (patientRecordId, consentType) => {
      const rows = await service.entities.PatientConsent.filter({
        organization_id: orgId, patient_record_id: patientRecordId, consent_type: consentType, status: "active"
      }, "-created_date", 50);
      const active = rows.find((item) => !item.expires_at || Date.parse(item.expires_at) > Date.now());
      if (!active) throw new Error("An active " + consentType.replaceAll("_", " ") + " consent record is required for this action.");
      return active;
    };
    const audit = async (verb, resourceType, resourceId, metadata = {}) => service.entities.AuditEvent.create({
      organization_id: orgId, facility_id: membership.facility_id || "",
      actor_user_id: actor.id, actor_role: role, action: verb,
      resource_type: resourceType, resource_id: txt(resourceId, 160),
      occurred_at: new Date().toISOString(), metadata: JSON.stringify(metadata).slice(0, 2000)
    });
    const recordHealthEvent = async (connection, operation, outcome, statusCode, durationMs, failureCode = "") => {
      try {
        const event = normalizeIntegrationHealthEvent({
          integration_key: connection.integration_key,
          operation, outcome, status_code: statusCode,
          duration_ms: durationMs, failure_code: failureCode,
          checked_at: new Date().toISOString()
        });
        await service.entities.IntegrationHealthEvent.create({
          organization_id: orgId,
          facility_id: membership.facility_id || "",
          integration_connection_id: connection.id,
          ...event,
          actor_user_id: actor.id
        });
      } catch {
        // Telemetry must never turn a successful clinical integration call into a failed transaction.
      }
    };
    const getIntegration = async (key, id = "") => {
      const rows = await service.entities.IntegrationConnection.filter(
        { organization_id: orgId }, "-created_date", 200
      );
      const found = rows.find((item) => id ? item.id === id : item.integration_key === key);
      if (!found) throw new Error("No " + key + " integration is configured for this organization.");
      if (found.integration_key !== key && id) throw new Error("The selected integration has the wrong integration type.");
      if (!found.endpoint_url) throw new Error("The integration endpoint URL has not been configured.");
      return { ...found, parsed_url: safeEndpoint(found.endpoint_url) };
    };
    const requestPartner = async (connection, suffix, method, payload) => {
      const started = Date.now();
      let statusCode = null;
      let eventRecorded = false;
      try {
        const response = await fetch(atBase(connection.parsed_url, suffix), {
          method, headers: { ...connectionHeaders(connection), "Content-Type": "application/json" },
          body: payload ? JSON.stringify(payload) : undefined,
          redirect: "error",
          signal: AbortSignal.timeout(15000)
        });
        statusCode = response.status;
        const responseText = await response.text();
        if (!response.ok) {
          await recordHealthEvent(connection, method + " " + suffix, "failure", statusCode, Date.now() - started, "http_" + statusCode);
          eventRecorded = true;
          throw new Error("Partner service returned HTTP " + response.status + ".");
        }
        let result = {};
        try { result = responseText ? JSON.parse(responseText) : {}; }
        catch {
          await recordHealthEvent(connection, method + " " + suffix, "failure", statusCode, Date.now() - started, "invalid_json");
          eventRecorded = true;
          throw new Error("Partner service returned an invalid JSON response.");
        }
        await recordHealthEvent(connection, method + " " + suffix, "success", statusCode, Date.now() - started);
        eventRecorded = true;
        return result;
      } catch (error) {
        if (!eventRecorded) {
          const failureCode = error?.name === "TimeoutError" ? "timeout" : "network_or_redirect_error";
          await recordHealthEvent(connection, method + " " + suffix, "failure", statusCode, Date.now() - started, failureCode);
        }
        throw error;
      }
    };

    if (action === "configure_integration") {
      assertRole(ADMIN);
      const key = txt(body.integration_key, 80);
      const allowedKeys = ["ehr_fhir", "abdm_abha", "lis", "pacs", "telehealth", "pharmacy", "wearable_vendor", "analytics", "emergency_dispatch", "hl7_v2", "nhcx", "terminology_service", "payment_gateway", "insurer_claims"];
      if (!allowedKeys.includes(key)) throw new Error("Select a supported integration type.");
      const endpoint = txt(body.endpoint_url, 1000);
      if (endpoint) safeEndpoint(endpoint);
      const secretName = txt(body.secret_env_key, 80);
      if (secretName && !integrationSecretPattern.test(secretName)) throw new Error("Secret names must begin with NEXORA_INTEGRATION_ and contain only uppercase letters, numbers and underscores.");
      const existingRows = await service.entities.IntegrationConnection.filter({ organization_id: orgId }, "-created_date", 200);
      const existing = body.integration_id
        ? existingRows.find((item) => item.id === body.integration_id && item.integration_key === key)
        : existingRows.find((item) => item.integration_key === key);
      const values = {
        organization_id: orgId, facility_id: membership.facility_id || "",
        integration_key: key, display_name: txt(body.display_name, 120) || key,
        standard: txt(body.standard, 120), endpoint_url: endpoint,
        auth_mode: secretName ? "bearer_env" : "none",
        secret_env_key: secretName,
        status: endpoint ? "configuration_saved" : "not_configured",
        configured_by: actor.id, last_error: ""
      };
      const integration = existing
        ? await service.entities.IntegrationConnection.update(existing.id, values)
        : await service.entities.IntegrationConnection.create(values);
      await audit("integration.configured", "IntegrationConnection", integration.id, { integration_key: key, auth_mode: values.auth_mode });
      return json({ integration });
    }

    if (action === "integration_test") {
      assertRole(ADMIN);
      const id = txt(body.integration_id, 120);
      const candidates = await service.entities.IntegrationConnection.filter({ organization_id: orgId }, "-created_date", 200);
      const original = candidates.find((item) => item.id === id);
      if (!original) return json({ error: "Integration not found in this organization." }, 404);
      const connection = await getIntegration(original.integration_key, id);
      const suffix = connection.integration_key === "ehr_fhir" || connection.integration_key === "lis"
        ? "/metadata"
        : connection.integration_key === "pacs" ? "/studies?limit=1" : "/health";
      const started = Date.now();
      try {
        const response = await fetch(atBase(connection.parsed_url, suffix), {
          method: "GET", headers: connectionHeaders(connection),
          redirect: "error", signal: AbortSignal.timeout(12000)
        });
        const connected = response.ok;
        const checkedAt = new Date().toISOString();
        await service.entities.IntegrationConnection.update(id, {
          status: connected ? "connected" : "error",
          last_sync_at: checkedAt,
          last_error: connected ? "" : "Health probe returned HTTP " + response.status
        });
        await recordHealthEvent(connection, "health_probe", connected ? "success" : "failure",
          response.status, Date.now() - started, connected ? "" : "http_" + response.status);
        await audit("integration.health_probe", "IntegrationConnection", id, { status: connected ? "success" : "failure", http_status: response.status });
        return json({ connected, status_code: response.status, duration_ms: Date.now() - started,
          message: connected ? "Endpoint responded successfully. This does not prove conformance or production readiness." : "Endpoint health check failed." });
      } catch (error) {
        const failureCode = error?.name === "TimeoutError" ? "timeout" : "network_or_redirect_error";
        const checkedAt = new Date().toISOString();
        await service.entities.IntegrationConnection.update(id, {
          status: "error", last_sync_at: checkedAt, last_error: "Health probe failed: " + failureCode
        });
        await recordHealthEvent(connection, "health_probe", "failure", null, Date.now() - started, failureCode);
        await audit("integration.health_probe", "IntegrationConnection", id, { status: "failure", failure_code: failureCode });
        return json({ connected: false, status_code: null, duration_ms: Date.now() - started,
          message: "Endpoint health probe failed (" + failureCode + ")." });
      }
    }

    if (action === "fhir_import_bundle") {
      assertRole(CLINICAL);
      const checked = validateFhirBundle(body.bundle);
      const qualityReport = analyzeFhirBundleQuality(body.bundle);
      if (!checked.valid || !qualityReport.valid) {
        return json({
          error: [...checked.errors, ...qualityReport.errors].filter((item, index, all) => all.indexOf(item) === index).join(" "),
          quality_report: qualityReport
        }, 400);
      }
      const nonPatientEntries = checked.entries.filter((item) => item.resource.resourceType !== "Patient");
      const encryptionKey = env("NEXORA_PHI_ENCRYPTION_KEY");
      if (nonPatientEntries.length && !encryptionKey) {
        throw new Error("Configure the 32-byte NEXORA_PHI_ENCRYPTION_KEY backend secret before importing non-Patient clinical resources.");
      }
      if (nonPatientEntries.length) {
        await encryptClinicalPayload({ preflight: true }, encryptionKey, {
          organizationId: orgId, resourceType: "FHIRImportPreflight", resourceId: "key-check"
        });
      }
      const patientMap = new Map();
      const allPatients = await service.entities.PatientRecord.filter({ organization_id: orgId }, "-created_date", 500);
      let importedPatients = 0;
      for (const entry of checked.entries.filter((item) => item.resource.resourceType === "Patient")) {
        const normalized = fromFhirPatientResource(entry.resource);
        let local = allPatients.find((item) => item.mrn === normalized.mrn);
        if (!local) {
          local = await service.entities.PatientRecord.create({
            organization_id: orgId, facility_id: membership.facility_id || "",
            mrn: normalized.mrn, patient_name: normalized.patient_name,
            date_of_birth: normalized.date_of_birth, sex: normalized.sex,
            phone: normalized.phone, status: normalized.status, created_by: actor.id
          });
          allPatients.push(local);
          importedPatients += 1;
        }
        if (entry.resource.id) patientMap.set(entry.resource.id, local.id);
        if (entry.fullUrl) patientMap.set(txt(entry.fullUrl, 200), local.id);
        patientMap.set(normalized.mrn, local.id);
      }
      const existingResources = await service.entities.ClinicalResource.filter({ organization_id: orgId }, "-created_date", 500);
      let importedResources = 0;
      let unresolvedResources = 0;
      for (const entry of nonPatientEntries) {
        const resource = entry.resource;
        const sourceSystem = txt(body.source_system, 120) || "FHIR import";
        const externalId = sourceSystem + "|" + resource.resourceType + "/" + (mapFhirId(resource) || txt(entry.fullUrl, 160));
        const patientRef = getFhirPatientReference(resource);
        const patientId = patientMap.get(patientRef) || "";
        if (!patientId) unresolvedResources += 1;
        const encrypted = await encryptClinicalPayload(resource, encryptionKey, {
          organizationId: orgId, resourceType: resource.resourceType, resourceId: externalId
        });
        const existing = existingResources.find((item) => item.external_id === externalId);
        const values = {
          organization_id: orgId, facility_id: membership.facility_id || "",
          patient_record_id: patientId, resource_type: resource.resourceType,
          external_id: externalId, payload_encrypted: JSON.stringify(encrypted),
          source_system: sourceSystem,
          status: "imported", last_synced_at: new Date().toISOString(),
          created_by: actor.id
        };
        if (existing) await service.entities.ClinicalResource.update(existing.id, values);
        else {
          const created = await service.entities.ClinicalResource.create(values);
          existingResources.push(created);
        }
        importedResources += 1;
      }
      await audit("fhir.bundle_imported", "Bundle", "", { imported_patients: importedPatients, imported_resources: importedResources, unresolved_resources: unresolvedResources });
      await audit("fhir.bundle_quality_assessed", "Bundle", "", {
        total_entries: qualityReport.counts.total_entries,
        warning_count: qualityReport.warnings.length,
        unresolved_patient_reference_count: qualityReport.unresolved_patient_reference_count
      });
      return json({
        imported_patients: importedPatients, imported_resources: importedResources,
        unresolved_resources: unresolvedResources,
        supported_resource_types: checked.entries.map((entry) => entry.resource.resourceType),
        quality_report: qualityReport
      });
    }

    if (action === "fhir_export_patient" || action === "fhir_sync_patient") {
      assertRole(CLINICAL);
      const patientId = txt(body.patient_record_id, 120);
      const patients = await service.entities.PatientRecord.filter({ organization_id: orgId }, "-created_date", 500);
      const patient = patients.find((item) => item.id === patientId);
      if (!patient) return json({ error: "Patient not found in this organization." }, 404);
      const records = await service.entities.ClinicalResource.filter({ organization_id: orgId, patient_record_id: patientId }, "-created_date", 500);
      const key = env("NEXORA_PHI_ENCRYPTION_KEY");
      const resources = [];
      for (const record of records) {
        if (!key) throw new Error("Configure NEXORA_PHI_ENCRYPTION_KEY to export encrypted clinical resources.");
        const context = { organizationId: orgId, resourceType: record.resource_type, resourceId: record.external_id };
        resources.push(await decryptClinicalPayload(JSON.parse(record.payload_encrypted), key, context));
      }
      const collection = buildFhirCollectionBundle(patient, resources);
      if (action === "fhir_export_patient") {
        await audit("fhir.patient_exported", "PatientRecord", patient.id, { resource_count: collection.entry.length });
        return json({ bundle: collection });
      }
      const exchangeConsents = await service.entities.PatientConsent.filter({
        organization_id: orgId, patient_record_id: patient.id, consent_type: "health_information_exchange", status: "active"
      }, "-created_date", 50);
      const exchangeConsent = exchangeConsents.find((item) => !item.expires_at || Date.parse(item.expires_at) > Date.now());
      if (!exchangeConsent) throw new Error("An active health-information-exchange consent record is required before synchronizing this patient to an external EHR.");
      const connection = await getIntegration("ehr_fhir");
      const transaction = buildFhirTransactionBundle(collection.entry.map((entry) => entry.resource));
      const response = await fetch(connection.parsed_url.toString().replace(/\/+$/, ""), {
        method: "POST",
        headers: { ...connectionHeaders(connection), "Content-Type": "application/fhir+json", Accept: "application/fhir+json" },
        body: JSON.stringify(transaction), redirect: "error", signal: AbortSignal.timeout(20000)
      });
      const responseText = await response.text();
      if (!response.ok) throw new Error("FHIR server rejected the transaction with HTTP " + response.status + ".");
      let resultSummary = "Transaction accepted";
      try {
        const result = responseText ? JSON.parse(responseText) : {};
        resultSummary = result.resourceType === "Bundle" ? "FHIR transaction response received" : result.resourceType || resultSummary;
      } catch { /* Keep the response summary generic; do not expose external response bodies. */ }
      await service.entities.IntegrationConnection.update(connection.id, { status: "connected", last_sync_at: new Date().toISOString(), last_error: "" });
      await audit("fhir.patient_synchronized", "PatientRecord", patient.id, { resource_count: transaction.entry.length });
      return json({ synchronized: true, resource_count: transaction.entry.length, result_summary: resultSummary });
    }

    if (action === "pacs_search") {
      assertRole(CLINICAL);
      const patientId = txt(body.patient_record_id, 120);
      const patients = await service.entities.PatientRecord.filter({ organization_id: orgId }, "-created_date", 500);
      const patient = patients.find((item) => item.id === patientId);
      if (!patient) return json({ error: "Patient not found in this organization." }, 404);
      await requireConsent(patient.id, "care_delivery");
      const connection = await getIntegration("pacs");
      const url = new URL(atBase(connection.parsed_url, "/studies"));
      url.searchParams.set("PatientID", patient.mrn);
      url.searchParams.set("limit", "50");
      const response = await fetch(url, { headers: connectionHeaders(connection), redirect: "error", signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error("PACS/DICOMweb query failed with HTTP " + response.status + ".");
      const payload = await response.json();
      if (!Array.isArray(payload)) throw new Error("PACS returned an unsupported DICOMweb response.");
      const studies = payload.slice(0, 50).map((item) => {
        const tag = (code) => item?.[code]?.Value?.[0] ?? "";
        return {
          study_instance_uid: String(tag("0020000D")),
          study_date: String(tag("00080020")),
          modality: String(tag("00080060")),
          accession_number: String(tag("00080050")),
          description: String(tag("00081030"))
        };
      });
      await audit("pacs.study_search", "PatientRecord", patient.id, { result_count: studies.length });
      return json({ studies });
    }

    if (action === "rxnorm_lookup") {
      assertRole(CLINICAL.concat(PHARMACY));
      const term = txt(body.term, 160);
      if (term.length < 2) throw new Error("Enter at least two characters of a medicine name.");
      const url = new URL("https://rxnav.nlm.nih.gov/REST/approximateTerm.json");
      url.searchParams.set("term", term);
      url.searchParams.set("maxEntries", "5");
      const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("RxNorm terminology lookup is temporarily unavailable.");
      const payload = await response.json();
      return json({ candidates: normalizeRxNormCandidates(payload), source: "U.S. National Library of Medicine RxNorm", disclaimer: "Name normalization only. This is not an allergy or drug-interaction check." });
    }

    if (action === "medication_safety_check") {
      assertRole(PHARMACY);
      const orderId = txt(body.medication_order_id, 120);
      const orders = await service.entities.MedicationOrder.filter({ organization_id: orgId }, "-created_date", 500);
      const order = orders.find((item) => item.id === orderId);
      if (!order) return json({ error: "Medication order not found in this organization." }, 404);
      const patients = await service.entities.PatientRecord.filter({ organization_id: orgId }, "-created_date", 500);
      const patient = patients.find((item) => item.id === order.patient_record_id);
      if (!patient) return json({ error: "Patient record not found in this organization." }, 404);
      await requireConsent(patient.id, "care_delivery");
      const connection = await getIntegration("pharmacy");
      const response = await requestPartner(connection, "/v1/medication-safety/check", "POST", {
        proposed_medication: { name: order.medicine_name, strength: order.strength || "", instructions: order.dosage_instructions || "" },
        existing_medication_list: patient.medications || "",
        known_allergy_list: patient.allergies || ""
      });
      const assessment = normalizeMedicationSafetyResult(response);
      const assessmentRow = await service.entities.MedicationSafetyAssessment.create({
        organization_id: orgId, patient_record_id: patient.id, medication_order_id: order.id,
        assessment_provider: assessment.provider || connection.display_name,
        provider_version: assessment.provider_version,
        overall_status: assessment.overall_status,
        allergy_status: assessment.allergy_status,
        interaction_status: assessment.interaction_status,
        alerts_json: JSON.stringify(assessment.alerts),
        checked_at: new Date().toISOString(), reviewer_user_id: actor.id,
        review_status: "awaiting_pharmacist_review"
      });
      const reviewState = toPharmacistReviewState(assessment);
      await service.entities.MedicationOrder.update(order.id, {
        allergy_check_status: reviewState.allergy_check_status,
        interaction_check_status: reviewState.interaction_check_status,
        safety_assessment_id: assessmentRow.id,
        verification_status: "pending"
      });
      await audit("medication.safety_assessment_received", "MedicationSafetyAssessment", assessmentRow.id, { overall_status: assessment.overall_status, provider: assessmentRow.assessment_provider });
      return json({ assessment: { ...assessment, id: assessmentRow.id }, manual_pharmacist_review_required: true });
    }

    if (action === "telehealth_create") {
      assertRole(CLINICAL);
      const appointmentId = txt(body.appointment_id, 120);
      const appointments = await service.entities.Appointment.filter({ organization_id: orgId }, "-created_date", 300);
      const appointment = appointments.find((item) => item.id === appointmentId);
      if (!appointment || appointment.type !== "video" || appointment.status !== "confirmed" || !appointment.patient_record_id) {
        return json({ error: "A confirmed video appointment linked to a patient is required." }, 400);
      }
      const consents = await service.entities.PatientConsent.filter({
        organization_id: orgId, patient_record_id: appointment.patient_record_id, consent_type: "telehealth", status: "active"
      }, "-created_date", 50);
      const consent = consents.find((item) => !item.expires_at || Date.parse(item.expires_at) > Date.now());
      if (!consent) return json({ error: "An active telehealth consent record is required before creating a session." }, 409);
      const connection = await getIntegration("telehealth");
      const result = await requestPartner(connection, "/v1/sessions", "POST", {
        external_reference: appointment.id,
        appointment: { date: appointment.date, time: appointment.time, specialty: appointment.specialty || "", provider: appointment.provider || "" },
        patient_reference: appointment.patient_record_id,
        consent_reference: consent.id
      });
      const joinUrl = txt(result.join_url, 1000);
      const providerId = txt(result.session_id || result.id, 160);
      if (!providerId || !joinUrl) throw new Error("Telehealth adapter must return a session_id and HTTPS join_url.");
      const parsedJoinUrl = new URL(joinUrl);
      const allowedJoinHosts = env("NEXORA_ALLOWED_INTEGRATION_HOSTS").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
      if (parsedJoinUrl.protocol !== "https:" || !allowedJoinHosts.includes(parsedJoinUrl.hostname.toLowerCase()) || parsedJoinUrl.username || parsedJoinUrl.password) {
        throw new Error("Telehealth join_url must use an allowlisted HTTPS hostname with no embedded credentials.");
      }
      const sessions = await service.entities.TelehealthSession.filter({ organization_id: orgId, appointment_id: appointment.id }, "-created_date", 5);
      const values = {
        organization_id: orgId, appointment_id: appointment.id, patient_record_id: appointment.patient_record_id,
        provider_user_id: txt(body.provider_user_id, 120), session_provider: connection.display_name,
        external_session_reference: providerId, provider_session_id: providerId, join_url: joinUrl,
        status: "ready", consent_confirmed_at: new Date().toISOString()
      };
      const session = sessions[0]
        ? await service.entities.TelehealthSession.update(sessions[0].id, values)
        : await service.entities.TelehealthSession.create(values);
      await audit("telehealth.session_created", "TelehealthSession", session.id, { provider: connection.display_name });
      return json({ session: { id: session.id, status: session.status, provider: session.session_provider }, join_url: joinUrl });
    }

    if (action === "dispatch_incident") {
      assertRole(OPERATIONS);
      if (body.confirm_dispatch !== true) throw new Error("A human operator must explicitly confirm dispatch before a request is sent.");
      const incidentId = txt(body.incident_id, 120);
      const incidents = await service.entities.EmergencyIncident.filter({ organization_id: orgId }, "-created_date", 300);
      const incident = incidents.find((item) => item.id === incidentId);
      if (!incident || ["resolved", "cancelled"].includes(incident.status)) return json({ error: "An open incident in this organization is required." }, 409);
      const connection = await getIntegration("emergency_dispatch");
      const result = await requestPartner(connection, "/v1/dispatch", "POST", {
        external_incident_reference: incident.id,
        incident_type: incident.incident_type,
        patient_name: incident.patient_name || "",
        location: incident.location_description || "",
        notes: incident.notes || "",
        reported_at: incident.created_date || new Date().toISOString()
      });
      const reference = txt(result.dispatch_reference || result.id, 160);
      if (!reference) throw new Error("Dispatch partner did not return a dispatch_reference.");
      const updated = await service.entities.EmergencyIncident.update(incident.id, {
        dispatch_status: "submitted", dispatch_reference: reference,
        dispatch_provider: connection.display_name, dispatch_submitted_at: new Date().toISOString()
      });
      await audit("emergency.dispatch_submitted", "EmergencyIncident", incident.id, { provider: connection.display_name, dispatch_reference: reference });
      return json({ submitted: true, incident: updated, message: "The configured dispatch adapter accepted the request; confirm actual response with the dispatch provider." });
    }

    return json({ error: "Unsupported healthcare integration action." }, 400);
  } catch (error) {
    return json({ error: error?.message || "Healthcare integration request failed." }, 400);
  }
}
