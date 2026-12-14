const fields = {
  patient: ["id", "mrn", "patient_name", "date_of_birth", "sex", "phone", "blood_group", "allergies", "conditions", "medications", "status", "created_date"],
  appointments: ["id", "patient_record_id", "subject", "patient_name", "type", "specialty", "provider", "date", "time", "status", "created_date"],
  encounters: ["id", "encounter_number", "encounter_type", "encounter_date", "department", "chief_complaint", "provider_name", "status", "source_appointment_id"],
  admissions: ["id", "admission_number", "encounter_id", "ward_id", "bed_id", "admitted_at", "admission_reason", "status", "discharged_at", "discharge_note"],
  vitals: ["id", "observed_at", "subject", "type", "value", "unit", "source", "device_connection_id", "created_date"],
  medication_orders: ["id", "medicine_name", "strength", "dosage_instructions", "prescription_reference", "rxnorm_cui", "allergy_check_status", "interaction_check_status", "verification_status", "dispensing_status", "pharmacist_notes", "created_date"],
  medication_safety_assessments: ["id", "medication_order_id", "assessment_provider", "provider_version", "overall_status", "allergy_status", "interaction_status", "alerts_json", "checked_at", "review_status"],
  clinical_reviews: ["id", "subject", "ai_summary", "ai_severity", "review_status", "reviewer_notes", "reviewed_at", "created_date"],
  clinical_notes: ["id", "encounter_id", "note_type", "title", "subjective", "objective", "assessment", "plan", "status", "signed_at", "amends_note_id", "created_date"],
  lab_orders: ["id", "encounter_id", "order_number", "test_name", "test_code", "specimen_type", "priority", "clinical_indication", "status", "ordered_at"],
  lab_specimens: ["id", "lab_order_id", "barcode", "specimen_type", "collection_site", "status", "collected_at", "received_at", "rejection_reason"],
  lab_results: ["id", "lab_order_id", "lab_specimen_id", "analyte", "value", "numeric_value", "unit", "reference_range", "abnormal_flag", "method", "comments", "status", "verified_at"],
  radiology_orders: ["id", "encounter_id", "order_number", "modality", "body_site", "clinical_indication", "priority", "status", "ordered_at", "external_accession_number"],
  radiology_reports: ["id", "radiology_order_id", "findings", "impression", "comparison", "report_text", "status", "signed_at"],
  consents: ["id", "consent_type", "purpose", "status", "granted_at", "expires_at", "withdrawn_at", "source", "external_consent_reference"],
  imaging_studies: ["id", "modality", "study_date", "accession_number", "status"],
  clinical_tasks: ["id", "title", "task_type", "status", "due_at", "created_date"],
  emergency_incidents: ["id", "incident_type", "location_description", "notes", "status", "dispatch_status", "dispatch_reference", "dispatch_provider", "dispatch_submitted_at", "created_date"],
  ai_quality_reviews: ["id", "model_name", "model_version", "use_case", "review_outcome", "issue_category", "reviewer_notes", "reviewed_at"],
  telehealth_sessions: ["id", "appointment_id", "session_provider", "status", "consent_confirmed_at", "started_at", "ended_at"],
  hospital_invoices: ["id", "encounter_id", "invoice_number", "line_items_json", "currency", "subtotal", "discount_amount", "tax_rate", "tax_amount", "total", "amount_paid", "status", "due_date", "created_date"],
  invoice_payments: ["id", "invoice_id", "payment_reference", "amount", "currency", "payment_method", "transaction_reference", "received_at", "notes"],
  insurance_claims: ["id", "invoice_id", "claim_number", "insurer_name", "policy_number", "preauthorization_reference", "claimed_amount", "approved_amount", "status", "insurer_reference", "decision_note", "submitted_at"],
  stock_movements: ["id", "stock_item_id", "movement_type", "quantity", "quantity_before", "quantity_after", "reference_number", "medication_order_id", "notes", "performed_at"]
};

function pick(record, allowlist) {
  const output = {};
  for (const key of allowlist) {
    if (record && Object.prototype.hasOwnProperty.call(record, key) && record[key] !== undefined) output[key] = record[key];
  }
  return output;
}

function rows(value, allowed) {
  return (Array.isArray(value) ? value : []).map((record) => pick(record, allowed));
}

export function buildPatientDataExport(input) {
  const patient = input?.patient;
  const request = input?.request;
  const organizationId = typeof input?.organizationId === "string" ? input.organizationId.trim() : "";
  if (!patient?.id || !patient?.mrn || !patient?.patient_name) throw new Error("A complete, organization-scoped patient record is required.");
  if (!organizationId) throw new Error("Organization context is required.");
  if (!request?.id || !["access", "export"].includes(request.request_type) || request.status !== "in_review") {
    throw new Error("An access/export privacy request must be in review before generating an export package.");
  }
  const generatedAt = input.generatedAt && Number.isFinite(Date.parse(input.generatedAt))
    ? new Date(input.generatedAt).toISOString()
    : new Date().toISOString();
  const resources = Array.isArray(input.clinical_resources) ? input.clinical_resources : [];
  const records = {
    appointments: rows(input.appointments, fields.appointments),
    encounters: rows(input.encounters, fields.encounters),
    admissions: rows(input.admissions, fields.admissions),
    vitals: rows(input.vitals, fields.vitals),
    medication_orders: rows(input.medication_orders, fields.medication_orders),
    medication_safety_assessments: rows(input.medication_safety_assessments, fields.medication_safety_assessments),
    clinical_reviews: rows(input.clinical_reviews, fields.clinical_reviews),
    clinical_notes: rows(input.clinical_notes, fields.clinical_notes),
    lab_orders: rows(input.lab_orders, fields.lab_orders),
    lab_specimens: rows(input.lab_specimens, fields.lab_specimens),
    lab_results: rows(input.lab_results, fields.lab_results),
    radiology_orders: rows(input.radiology_orders, fields.radiology_orders),
    radiology_reports: rows(input.radiology_reports, fields.radiology_reports),
    consents: rows(input.consents, fields.consents),
    imaging_studies: rows(input.imaging_studies, fields.imaging_studies),
    clinical_tasks: rows(input.clinical_tasks, fields.clinical_tasks),
    emergency_incidents: rows(input.emergency_incidents, fields.emergency_incidents),
    ai_quality_reviews: rows(input.ai_quality_reviews, fields.ai_quality_reviews),
    telehealth_sessions: rows(input.telehealth_sessions, fields.telehealth_sessions),
    hospital_invoices: rows(input.hospital_invoices, fields.hospital_invoices),
    invoice_payments: rows(input.invoice_payments, fields.invoice_payments),
    insurance_claims: rows(input.insurance_claims, fields.insurance_claims),
    stock_movements: rows(input.stock_movements, fields.stock_movements),
    clinical_resources: resources.map((item) => ({
      resource_type: item.resource_type,
      external_id: item.external_id,
      source_system: item.source_system || "",
      last_synced_at: item.last_synced_at || "",
      resource: item.resource
    }))
  };
  const possiblyTruncated = Object.entries({
    appointments: input.appointments, vitals: input.vitals,
    medication_orders: input.medication_orders, medication_safety_assessments: input.medication_safety_assessments,
    clinical_reviews: input.clinical_reviews, consents: input.consents,
    imaging_studies: input.imaging_studies, clinical_tasks: input.clinical_tasks,
    emergency_incidents: input.emergency_incidents, ai_quality_reviews: input.ai_quality_reviews,
    encounters: input.encounters, admissions: input.admissions, clinical_notes: input.clinical_notes,
    lab_orders: input.lab_orders, lab_specimens: input.lab_specimens, lab_results: input.lab_results,
    radiology_orders: input.radiology_orders, radiology_reports: input.radiology_reports,
    hospital_invoices: input.hospital_invoices, invoice_payments: input.invoice_payments,
    insurance_claims: input.insurance_claims, stock_movements: input.stock_movements,
    clinical_resources: resources
  }).filter(([, value]) => Array.isArray(value) && value.length >= 250).map(([name]) => name);

  return {
    schema_version: 1,
    export_type: "nexora_patient_data_access",
    generated_at: generatedAt,
    organization_id: organizationId,
    privacy_request: pick(request, ["id", "request_type", "requested_at", "status"]),
    patient: pick(patient, fields.patient),
    records,
    record_counts: Object.fromEntries(Object.entries(records).map(([name, value]) => [name, value.length])),
    record_limit_per_category: 250,
    possibly_truncated_categories: possiblyTruncated,
    delivery_notice: "Prepared for an authorized administrator. Verify the requester's identity and deliver this package through an approved secure channel. A category at the 250-record limit may be truncated and must be reviewed before delivery. This export does not itself establish statutory fulfilment."
  };
}
