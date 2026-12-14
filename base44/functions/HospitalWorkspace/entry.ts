import { decryptClinicalPayload } from "../../../src/lib/phiCrypto.mjs";
import { buildPatientDataExport } from "../../../src/lib/patientDataExport.mjs";
import { validatePrivacyRequestCompletion } from "../../../src/lib/privacyRequestWorkflow.mjs";
import { summarizeAIQualityReviews } from "../../../src/lib/aiQualityMetrics.mjs";
import { summarizeIntegrationHealth } from "../../../src/lib/integrationHealth.mjs";
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

const ROLES = ['hospital_admin', 'clinician', 'nurse', 'pharmacist', 'operations', 'analyst', 'receptionist', 'admissions_officer', 'lab_technician', 'radiologist', 'billing_officer', 'inventory_manager'];
const ADMIN = ['hospital_admin'];
const CLINICAL = ['hospital_admin', 'clinician'];
const PATIENT_READ = ['hospital_admin', 'clinician', 'nurse'];
const OPERATIONS = ['hospital_admin', 'operations'];
const PHARMACY = ['hospital_admin', 'pharmacist'];
const ANALYTICS = ['hospital_admin', 'operations', 'analyst'];
const txt = (value, max = 500) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const req = (value, label, max = 200) => {
  const result = txt(value, max);
  if (!result) throw new Error(label + ' is required.');
  return result;
};
const json = (data, status = 200) => Response.json(data, { status });
const httpsUrl = (value) => {
  const input = txt(value, 500);
  if (!input) return '';
  const url = new URL(input);
  if (url.protocol !== 'https:') throw new Error('Integration endpoints must use HTTPS.');
  return url.toString();
};

export default async function(request) {
  try {
    const base44 = createClientFromRequest(request);
    const actor = await base44.auth.me();
    if (!actor?.id) return json({ error: 'Authentication required.' }, 401);
    const raw = await request.text();
    if (raw.length > 100000) return json({ error: 'Request too large.' }, 413);
    const body = raw ? JSON.parse(raw) : {};
    const action = txt(body.action, 60) || 'dashboard';
    const service = base44.asServiceRole;

    // Membership is provisioned by a trusted hospital administrator.
    // A user cannot choose their own role in the client.
    const memberships = await service.entities.HospitalStaff.filter(
      { user_id: actor.id, status: 'active' }, '-created_date', 50
    );
    const membership = memberships.find((item) =>
      ROLES.includes(item.role) && (!body.organization_id || item.organization_id === body.organization_id)
    );
    if (!membership) return json({ error: 'No active hospital staff membership found for this organization.' }, 403);
    const orgId = membership.organization_id;
    const role = membership.role;
    const facilityId = txt(body.facility_id, 100);

    const assertRole = (allowed) => {
      if (!allowed.includes(role)) throw new Error('Your hospital role is not authorized for this action.');
    };
    const audit = async (verb, resourceType, resourceId, metadata = {}) => {
      await service.entities.AuditEvent.create({
        organization_id: orgId,
        facility_id: facilityId || membership.facility_id || '',
        actor_user_id: actor.id,
        actor_role: role,
        action: verb,
        resource_type: resourceType,
        resource_id: txt(resourceId, 120),
        occurred_at: new Date().toISOString(),
        metadata: JSON.stringify(metadata).slice(0, 2000)
      });
    };
    const findScoped = async (entity, id) => {
      const rows = await service.entities[entity].filter({ organization_id: orgId }, '-created_date', 250);
      return rows.find((row) => row.id === id) || null;
    };

    if (action === 'dashboard') {
      const [patients, appointments, reviews, integrations, devices, images, evidence, incidents, meds, tasks, consents, privacyRequests, aiQuality, staff, auditEvents, medicationSafetyAssessments, vitals, integrationHealthEvents] = await Promise.all([
        (PATIENT_READ.includes(role) || ANALYTICS.includes(role)) ? service.entities.PatientRecord.filter({ organization_id: orgId }, '-created_date', 250) : [],
        (CLINICAL.includes(role) || OPERATIONS.includes(role)) ? service.entities.Appointment.filter({ organization_id: orgId }, '-created_date', 100) : [],
        CLINICAL.includes(role) ? service.entities.ClinicalReview.filter({ organization_id: orgId }, '-created_date', 100) : [],
        ADMIN.includes(role) ? service.entities.IntegrationConnection.filter({ organization_id: orgId }, '-created_date', 100) : [],
        PATIENT_READ.includes(role) ? service.entities.DeviceConnection.filter({ organization_id: orgId }, '-created_date', 100) : [],
        CLINICAL.includes(role) ? service.entities.ImagingStudy.filter({ organization_id: orgId }, '-created_date', 100) : [],
        CLINICAL.includes(role) ? service.entities.ClinicalEvidence.filter({ organization_id: orgId }, '-created_date', 100) : [],
        OPERATIONS.includes(role) || CLINICAL.includes(role) ? service.entities.EmergencyIncident.filter({ organization_id: orgId }, '-created_date', 100) : [],
        (PHARMACY.includes(role) || CLINICAL.includes(role)) ? service.entities.MedicationOrder.filter({ organization_id: orgId }, '-created_date', 100) : [],
        ANALYTICS.includes(role) || CLINICAL.includes(role) ? service.entities.ClinicalTask.filter({ organization_id: orgId }, '-created_date', 100) : [],
        PATIENT_READ.includes(role) ? service.entities.PatientConsent.filter({ organization_id: orgId }, '-created_date', 250) : [],
        ADMIN.includes(role) ? service.entities.PrivacyRequest.filter({ organization_id: orgId }, '-created_date', 100) : [],
        CLINICAL.includes(role) ? service.entities.AIQualityReview.filter({ organization_id: orgId }, '-created_date', 100) : [],
        ADMIN.includes(role) ? service.entities.HospitalStaff.filter({ organization_id: orgId }, '-created_date', 100) : [],
        ADMIN.includes(role) ? service.entities.AuditEvent.filter({ organization_id: orgId }, '-created_date', 50) : [],
        (PHARMACY.includes(role) || CLINICAL.includes(role)) ? service.entities.MedicationSafetyAssessment.filter({ organization_id: orgId }, '-created_date', 100) : [],
        PATIENT_READ.includes(role) ? service.entities.Vital.filter({ organization_id: orgId }, '-created_date', 250) : [],
        ADMIN.includes(role) ? service.entities.IntegrationHealthEvent.filter({ organization_id: orgId }, '-created_date', 100) : []
      ]);
      const safePatients = PATIENT_READ.includes(role) ? patients.map(({ id, mrn, patient_name, date_of_birth, sex, status, allergies, conditions, medications, phone, created_date }) => ({ id, mrn, patient_name, date_of_birth, sex, status, allergies, conditions, medications, phone, created_date })) : [];
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const analytics = { registered_patients: patients.length, active_patients: patients.filter((p) => p.status === 'active').length, new_patients_30d: patients.filter((p) => p.created_date && Date.parse(p.created_date) >= thirtyDaysAgo).length };
      return json({
        organization_id: orgId,
        organization_name: membership.organization_name || 'Hospital workspace',
        staff: { id: membership.id, display_name: membership.display_name || actor.full_name || actor.email, role, specialty: membership.specialty || '' },
        capabilities: {
          patients: PATIENT_READ.includes(role), appointments: CLINICAL.includes(role) || OPERATIONS.includes(role), clinical_reviews: CLINICAL.includes(role),
          operations: OPERATIONS.includes(role), pharmacy: PHARMACY.includes(role) || CLINICAL.includes(role), pharmacy_verification: PHARMACY.includes(role),
          integrations: ADMIN.includes(role), devices: PATIENT_READ.includes(role), device_admin: ADMIN.includes(role), staff: ADMIN.includes(role),
          analytics: ANALYTICS.includes(role), audit: ADMIN.includes(role)
        },
        data: {
          patients: safePatients, appointments, reviews, integrations, devices, imaging: images, evidence,
          incidents, medication_orders: meds, medication_safety_assessments: medicationSafetyAssessments, vitals, tasks, consents, privacy_requests: privacyRequests, ai_quality_reviews: aiQuality,
          staff: staff.map(({ id, display_name, email, role: staffRole, specialty, status }) => ({ id, display_name, email, role: staffRole, specialty, status })),
          audit_events: auditEvents, integration_health_events: integrationHealthEvents
        },
        metrics: {
          patient_count: patients.length,
          upcoming_appointments: appointments.filter((item) => item.status !== 'cancelled' && item.date >= new Date().toISOString().slice(0, 10)).length,
          analytics,
          pending_reviews: reviews.filter((item) => item.review_status === 'pending').length,
          open_incidents: incidents.filter((item) => !['resolved', 'cancelled'].includes(item.status)).length,
          open_tasks: tasks.filter((item) => ['open', 'in_progress'].includes(item.status)).length,
          pending_medication_verification: meds.filter((item) => item.verification_status === 'pending').length,
          active_consents: consents.filter((item) => item.status === 'active').length,
          ai_quality_review_count: aiQuality.length,
          ai_outputs_rejected: aiQuality.filter((item) => ['rejected', 'unsafe'].includes(item.review_outcome)).length,
          ai_quality_summary: CLINICAL.includes(role)
            ? summarizeAIQualityReviews(aiQuality, { windowDays: 30 })
            : null,
          imaging_to_review: images.filter((item) => item.status === 'uploaded_for_review').length,
          integration_count: integrations.length,
          integration_health: ADMIN.includes(role) ? summarizeIntegrationHealth(integrationHealthEvents) : null
        }
      });
    }

    if (action === 'create_consent') {
      assertRole(PATIENT_READ);
      const patient = await findScoped('PatientRecord', req(body.patient_record_id, 'Patient record', 120));
      if (!patient) return json({ error: 'Patient not found in this organization.' }, 404);
      const types = ['care_delivery', 'ai_processing', 'health_information_exchange', 'telehealth', 'remote_monitoring', 'research'];
      if (!types.includes(body.consent_type)) throw new Error('Select a valid consent purpose.');
      const consent = await service.entities.PatientConsent.create({
        organization_id: orgId, facility_id: facilityId, patient_record_id: patient.id,
        consent_type: body.consent_type, purpose: req(body.purpose, 'Consent purpose', 1000),
        status: 'active', granted_at: new Date().toISOString(),
        expires_at: txt(body.expires_at, 40), captured_by: actor.id,
        source: ['paper', 'digital', 'verbal_documented', 'external', 'other'].includes(body.source) ? body.source : 'digital',
        external_consent_reference: txt(body.external_consent_reference, 160)
      });
      await audit('patient_consent.recorded', 'PatientConsent', consent.id, { consent_type: consent.consent_type });
      return json({ consent });
    }

    if (action === 'withdraw_consent') {
      assertRole(PATIENT_READ);
      const current = await findScoped('PatientConsent', req(body.id, 'Consent ID', 120));
      if (!current) return json({ error: 'Consent record not found in this organization.' }, 404);
      if (current.status === 'withdrawn') return json({ consent: current });
      const updated = await service.entities.PatientConsent.update(current.id, { status: 'withdrawn', withdrawn_at: new Date().toISOString() });
      await audit('patient_consent.withdrawn', 'PatientConsent', current.id, { consent_type: current.consent_type });
      return json({ consent: updated });
    }

    if (action === 'create_privacy_request') {
      assertRole(ADMIN);
      const patientId = txt(body.patient_record_id, 120);
      if (patientId && !(await findScoped('PatientRecord', patientId))) return json({ error: 'Patient not found in this organization.' }, 404);
      const kinds = ['access', 'export', 'correction', 'deletion', 'withdraw_consent', 'other'];
      if (!kinds.includes(body.request_type)) throw new Error('Select a valid privacy request type.');
      const item = await service.entities.PrivacyRequest.create({
        organization_id: orgId, patient_record_id: patientId,
        request_type: body.request_type, requester_name: txt(body.requester_name, 160),
        requester_contact: txt(body.requester_contact, 160), description: txt(body.description, 2000),
        status: 'pending', requested_at: new Date().toISOString()
      });
      await audit('privacy_request.created', 'PrivacyRequest', item.id, { request_type: item.request_type });
      return json({ privacy_request: item });
    }

    if (action === 'privacy_request_update') {
      assertRole(ADMIN);
      const current = await findScoped('PrivacyRequest', req(body.id, 'Privacy request ID', 120));
      if (!current) return json({ error: 'Privacy request not found in this organization.' }, 404);
      const status = ['pending', 'in_review', 'completed', 'rejected'].includes(body.status) ? body.status : 'pending';
      const resolutionNote = status === 'completed'
        ? validatePrivacyRequestCompletion(current, txt(body.resolution_note, 2000))
        : txt(body.resolution_note, 2000);
      const updated = await service.entities.PrivacyRequest.update(current.id, {
        status, assigned_to: txt(body.assigned_to, 120) || actor.id,
        resolution_note: resolutionNote,
        resolved_at: ['completed', 'rejected'].includes(status) ? new Date().toISOString() : ''
      });
      await audit('privacy_request.updated', 'PrivacyRequest', current.id, { status });
      return json({ privacy_request: updated });
    }

    if (action === 'privacy_export_package') {
      assertRole(ADMIN);
      const requestId = req(body.id, 'Privacy request ID', 120);
      const matchingRequests = await service.entities.PrivacyRequest.filter({ organization_id: orgId, id: requestId }, '-created_date', 2);
      const current = matchingRequests.find((item) => item.id === requestId);
      if (!current) return json({ error: 'Privacy request not found in this organization.' }, 404);
      if (!['access', 'export'].includes(current.request_type)) throw new Error('Only access or export privacy requests can generate a patient-data package.');
      if (current.status !== 'in_review') throw new Error('Move the privacy request to review before preparing an export package.');
      if (!current.patient_record_id) throw new Error('Link this privacy request to a patient record before preparing an export.');
      const matchingPatients = await service.entities.PatientRecord.filter({
        organization_id: orgId, id: current.patient_record_id
      }, '-created_date', 2);
      const patient = matchingPatients.find((item) => item.id === current.patient_record_id);
      if (!patient) return json({ error: 'Patient record not found in this organization.' }, 404);

      const [appointments, encounters, admissions, vitals, medicationOrders, medicationSafetyAssessments, clinicalReviews,
        clinicalNotes, labOrders, labSpecimens, labResults, radiologyOrders, radiologyReports, consents, imagingStudies,
        clinicalTasks, emergencyIncidents, aiQualityReviews, telehealthSessions, hospitalInvoices, invoicePayments,
        insuranceClaims, stockMovements, clinicalResources] = await Promise.all([
        service.entities.Appointment.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.Encounter.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.Admission.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.Vital.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.MedicationOrder.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.MedicationSafetyAssessment.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.ClinicalReview.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.ClinicalNote.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.LabOrder.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.LabSpecimen.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.LabResult.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.RadiologyOrder.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.RadiologyReport.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.PatientConsent.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.ImagingStudy.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.ClinicalTask.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.EmergencyIncident.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.AIQualityReview.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.TelehealthSession.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.HospitalInvoice.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.InvoicePayment.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.InsuranceClaim.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.StockMovement.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250),
        service.entities.ClinicalResource.filter({ organization_id: orgId, patient_record_id: patient.id }, '-created_date', 250)
      ]);
      const key = Deno.env.get('NEXORA_PHI_ENCRYPTION_KEY') || '';
      if (clinicalResources.length && !key) {
        throw new Error('Configure NEXORA_PHI_ENCRYPTION_KEY before exporting encrypted clinical resources.');
      }
      const decryptedResources = [];
      for (const record of clinicalResources) {
        const context = { organizationId: orgId, resourceType: record.resource_type, resourceId: record.external_id };
        const resource = await decryptClinicalPayload(JSON.parse(record.payload_encrypted), key, context);
        decryptedResources.push({
          resource_type: record.resource_type, external_id: record.external_id,
          source_system: record.source_system, last_synced_at: record.last_synced_at,
          resource
        });
      }
      const generatedAt = new Date().toISOString();
      const exportPackage = buildPatientDataExport({
        organizationId: orgId,
        request: current,
        patient,
        generatedAt,
        appointments, encounters, admissions, vitals,
        medication_orders: medicationOrders,
        medication_safety_assessments: medicationSafetyAssessments,
        clinical_reviews: clinicalReviews, clinical_notes: clinicalNotes,
        lab_orders: labOrders, lab_specimens: labSpecimens, lab_results: labResults,
        radiology_orders: radiologyOrders, radiology_reports: radiologyReports,
        consents, imaging_studies: imagingStudies,
        clinical_tasks: clinicalTasks, emergency_incidents: emergencyIncidents,
        ai_quality_reviews: aiQualityReviews, telehealth_sessions: telehealthSessions,
        hospital_invoices: hospitalInvoices, invoice_payments: invoicePayments,
        insurance_claims: insuranceClaims, stock_movements: stockMovements,
        clinical_resources: decryptedResources
      });
      const recordCounts = Object.fromEntries(Object.entries(exportPackage.records).map(([name, rows]) => [name, rows.length]));
      await service.entities.PrivacyRequest.update(current.id, {
        export_package_generated_at: generatedAt,
        export_package_record_counts: JSON.stringify(recordCounts),
        assigned_to: actor.id
      });
      await audit('privacy_request.export_package_generated', 'PrivacyRequest', current.id, {
        patient_record_id: patient.id, record_counts: recordCounts,
        possibly_truncated_categories: exportPackage.possibly_truncated_categories
      });
      return json({
        export_package: exportPackage,
        note: 'Package prepared for authorized administrator review. Verify identity and deliver it securely; do not mark the request complete until delivery has actually occurred.'
      });
    }

    if (action === 'create_patient') {
      assertRole(PATIENT_READ);
      const mrn = req(body.mrn, 'Medical record number', 80);
      const patientName = req(body.patient_name, 'Patient name', 160);
      const duplicate = await service.entities.PatientRecord.filter({ organization_id: orgId, mrn }, '-created_date', 5);
      if (duplicate.length) throw new Error('This medical record number already exists in the organization.');
      const patient = await service.entities.PatientRecord.create({
        organization_id: orgId, facility_id: facilityId || membership.facility_id || '',
        mrn, patient_name: patientName, date_of_birth: txt(body.date_of_birth, 10),
        sex: ['female', 'male', 'other', 'unknown'].includes(body.sex) ? body.sex : 'unknown',
        phone: txt(body.phone, 40), blood_group: txt(body.blood_group, 12),
        allergies: txt(body.allergies, 1000), conditions: txt(body.conditions, 2000),
        medications: txt(body.medications, 2000), status: 'active', created_by: actor.id
      });
      await audit('patient.created', 'PatientRecord', patient.id);
      return json({ patient });
    }

    if (action === 'create_appointment') {
      assertRole(CLINICAL.concat(OPERATIONS));
      const patientId = txt(body.patient_record_id, 120);
      const patient = patientId ? await findScoped('PatientRecord', patientId) : null;
      if (patientId && !patient) return json({ error: 'Patient not found in this organization.' }, 404);
      const date = req(body.date, 'Appointment date', 10);
      if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) throw new Error('A valid appointment date is required.');
      const time = req(body.time, 'Appointment time', 8);
      if (!/^([01]\\d|2[0-3]):[0-5]\\d$/.test(time)) throw new Error('Use a 24-hour appointment time.');
      const appointment = await service.entities.Appointment.create({
        organization_id: orgId, facility_id: facilityId || membership.facility_id || '',
        patient_record_id: patientId, patient_name: patient?.patient_name || req(body.patient_name, 'Patient name', 160),
        subject: 'human', type: body.type === 'video' ? 'video' : 'in-person',
        specialty: txt(body.specialty, 120), provider: txt(body.provider, 160),
        date, time, status: 'requested'
      });
      let telehealthSession = null;
      if (appointment.type === 'video') {
        telehealthSession = await service.entities.TelehealthSession.create({
          organization_id: orgId, appointment_id: appointment.id, patient_record_id: patientId,
          provider_user_id: txt(body.provider_user_id, 120), session_provider: '',
          external_session_reference: '', status: 'requested'
        });
      }
      await audit('appointment.requested', 'Appointment', appointment.id, { type: appointment.type });
      return json({ appointment, telehealth_session: telehealthSession });
    }

    if (action === 'appointment_update') {
      assertRole(CLINICAL.concat(OPERATIONS));
      const current = await findScoped('Appointment', req(body.id, 'Appointment ID', 120));
      if (!current) return json({ error: 'Appointment not found in this organization.' }, 404);
      const status = ['requested', 'confirmed', 'cancelled'].includes(body.status) ? body.status : current.status;
      const updated = await service.entities.Appointment.update(current.id, { status, provider: txt(body.provider, 160) || current.provider || '' });
      await audit('appointment.status_changed', 'Appointment', current.id, { status });
      return json({ appointment: updated });
    }

    if (action === 'create_ai_quality_review') {
      assertRole(CLINICAL);
      const patientId = txt(body.patient_record_id, 120);
      if (patientId && !(await findScoped('PatientRecord', patientId))) return json({ error: 'Patient not found in this organization.' }, 404);
      const clinicalReviewId = txt(body.clinical_review_id, 120);
      if (clinicalReviewId && !(await findScoped('ClinicalReview', clinicalReviewId))) return json({ error: 'Clinical review not found in this organization.' }, 404);
      const outcome = ['accepted', 'edited', 'rejected', 'unsafe'].includes(body.review_outcome) ? body.review_outcome : '';
      if (!outcome) throw new Error('Choose an AI review outcome.');
      const item = await service.entities.AIQualityReview.create({
        organization_id: orgId, facility_id: facilityId,
        clinical_review_id: clinicalReviewId, patient_record_id: patientId,
        model_name: req(body.model_name, 'Model name', 160),
        model_version: txt(body.model_version, 100),
        use_case: req(body.use_case, 'AI use case', 160),
        review_outcome: outcome, issue_category: txt(body.issue_category, 160),
        reviewer_user_id: actor.id, reviewer_notes: txt(body.reviewer_notes, 3000),
        reviewed_at: new Date().toISOString()
      });
      await audit('ai_quality_review.recorded', 'AIQualityReview', item.id, { review_outcome: outcome, model_name: item.model_name });
      return json({ ai_quality_review: item });
    }

    if (action === 'create_review') {
      assertRole(CLINICAL.concat(OPERATIONS));
      const patientId = txt(body.patient_record_id, 120);
      if (patientId && !(await findScoped('PatientRecord', patientId))) return json({ error: 'Patient not found in this organization.' }, 404);
      const review = await service.entities.ClinicalReview.create({
        organization_id: orgId, facility_id: facilityId || membership.facility_id || '',
        patient_record_id: patientId, patient_name: txt(body.patient_name, 160),
        source_chat_message_id: txt(body.source_chat_message_id, 120),
        subject: body.subject === 'pet' ? 'pet' : 'human',
        ai_summary: req(body.ai_summary, 'AI summary', 3000),
        ai_severity: ['red', 'yellow', 'green', 'unknown'].includes(body.ai_severity) ? body.ai_severity : 'unknown',
        review_status: 'pending'
      });
      await audit('clinical_review.created', 'ClinicalReview', review.id, { severity: review.ai_severity });
      return json({ review });
    }

    if (action === 'review_update') {
      assertRole(CLINICAL);
      const current = await findScoped('ClinicalReview', req(body.id, 'Review ID', 120));
      if (!current) return json({ error: 'Review not found in this organization.' }, 404);
      const next = ['reviewed', 'requires_followup', 'rejected'].includes(body.review_status) ? body.review_status : 'pending';
      const updated = await service.entities.ClinicalReview.update(current.id, {
        review_status: next, reviewer_user_id: actor.id,
        reviewer_notes: txt(body.reviewer_notes, 3000), reviewed_at: new Date().toISOString()
      });
      await audit('clinical_review.updated', 'ClinicalReview', current.id, { review_status: next });
      return json({ review: updated });
    }

    if (action === 'create_integration') {
      assertRole(ADMIN);
      const integration = await service.entities.IntegrationConnection.create({
        organization_id: orgId, facility_id: facilityId,
        integration_key: req(body.integration_key, 'Integration key', 80),
        display_name: req(body.display_name, 'Integration name', 120),
        standard: txt(body.standard, 100), endpoint_url: httpsUrl(body.endpoint_url),
        status: 'configuration_saved', configured_by: actor.id
      });
      await audit('integration.configuration_saved', 'IntegrationConnection', integration.id);
      return json({ integration });
    }

    if (action === 'create_device') {
      assertRole(ADMIN);
      const patientId = txt(body.patient_record_id, 120);
      if (patientId && !(await findScoped('PatientRecord', patientId))) return json({ error: 'Patient not found in this organization.' }, 404);
      const device = await service.entities.DeviceConnection.create({
        organization_id: orgId, facility_id: facilityId,
        device_name: req(body.device_name, 'Device name', 120),
        device_type: ['pulse_oximeter', 'blood_pressure', 'glucose_meter', 'wearable', 'ecg', 'other'].includes(body.device_type) ? body.device_type : 'other',
        patient_record_id: patientId,
        source_protocol: ['bluetooth_le', 'fhir', 'vendor_api', 'manual'].includes(body.source_protocol) ? body.source_protocol : 'manual',
        status: 'registered'
      });
      await audit('device.registered', 'DeviceConnection', device.id);
      return json({ device });
    }

    if (action === 'create_imaging') {
      assertRole(CLINICAL);
      const patient = await findScoped('PatientRecord', req(body.patient_record_id, 'Patient record', 120));
      if (!patient) return json({ error: 'Patient not found in this organization.' }, 404);
      const study = await service.entities.ImagingStudy.create({
        organization_id: orgId, facility_id: facilityId, patient_record_id: patient.id,
        modality: ['XR', 'CT', 'MR', 'US', 'DX', 'other'].includes(body.modality) ? body.modality : 'other',
        study_date: txt(body.study_date, 10), accession_number: txt(body.accession_number, 100),
        file_url: httpsUrl(body.file_url), status: 'uploaded_for_review'
      });
      await audit('imaging.metadata_created', 'ImagingStudy', study.id);
      return json({ study });
    }

    if (action === 'create_evidence') {
      assertRole(CLINICAL);
      const item = await service.entities.ClinicalEvidence.create({
        organization_id: orgId, title: req(body.title, 'Evidence title', 240),
        source_organization: txt(body.source_organization, 160), specialty: txt(body.specialty, 100),
        url: httpsUrl(body.url), version_or_date: txt(body.version_or_date, 100),
        review_status: 'pending_review'
      });
      await audit('clinical_evidence.submitted', 'ClinicalEvidence', item.id);
      return json({ evidence: item });
    }

    if (action === 'create_task') {
      assertRole(CLINICAL.concat(OPERATIONS));
      const patientId = txt(body.patient_record_id, 120);
      const patient = patientId ? await findScoped('PatientRecord', patientId) : null;
      if (patientId && !patient) return json({ error: 'Patient not found in this organization.' }, 404);
      const task = await service.entities.ClinicalTask.create({
        organization_id: orgId, facility_id: facilityId, patient_record_id: patientId,
        patient_name: patient?.patient_name || '', task_type: ['follow_up', 'lab_review', 'referral', 'care_gap', 'other'].includes(body.task_type) ? body.task_type : 'follow_up',
        title: req(body.title, 'Task title', 200), due_at: txt(body.due_at, 40),
        assigned_to: txt(body.assigned_to, 120), status: 'open', created_by: actor.id
      });
      await audit('clinical_task.created', 'ClinicalTask', task.id);
      return json({ task });
    }

    if (action === 'create_incident') {
      assertRole(OPERATIONS);
      const patientId = txt(body.patient_record_id, 120);
      if (patientId && !(await findScoped('PatientRecord', patientId))) return json({ error: 'Patient not found in this organization.' }, 404);
      const incident = await service.entities.EmergencyIncident.create({
        organization_id: orgId, facility_id: facilityId, patient_record_id: patientId,
        patient_name: txt(body.patient_name, 160),
        incident_type: ['medical', 'fall', 'missing_patient', 'other'].includes(body.incident_type) ? body.incident_type : 'medical',
        location_description: txt(body.location_description, 300), notes: txt(body.notes, 2000),
        status: 'reported', reported_by: actor.id
      });
      await audit('emergency_incident.reported', 'EmergencyIncident', incident.id);
      return json({ incident });
    }

    if (action === 'create_medication_order') {
      assertRole(CLINICAL);
      const patient = await findScoped('PatientRecord', req(body.patient_record_id, 'Patient record', 120));
      if (!patient) return json({ error: 'Patient not found in this organization.' }, 404);
      const item = await service.entities.MedicationOrder.create({
        organization_id: orgId, facility_id: facilityId, patient_record_id: patient.id,
        patient_name: patient.patient_name, medicine_name: req(body.medicine_name, 'Medicine name', 160),
        strength: txt(body.strength, 80), dosage_instructions: txt(body.dosage_instructions, 500),
        prescription_reference: txt(body.prescription_reference, 160), rxnorm_cui: txt(body.rxnorm_cui, 80), prescriber_user_id: actor.id,
        verification_status: 'pending', dispensing_status: 'not_dispensed'
      });
      await audit('medication_order.created', 'MedicationOrder', item.id);
      return json({ medication_order: item });
    }

    if (action === 'medication_verify') {
      assertRole(PHARMACY);
      const current = await findScoped('MedicationOrder', req(body.id, 'Medication order ID', 120));
      if (!current) return json({ error: 'Medication order not found.' }, 404);
      const verification = ['verified', 'rejected'].includes(body.verification_status) ? body.verification_status : 'pending';
      const allergyStatus = ['reviewed_no_issue', 'issue_flagged'].includes(body.allergy_check_status) ? body.allergy_check_status : 'not_checked';
      const interactionStatus = ['reviewed_no_issue', 'issue_flagged'].includes(body.interaction_check_status) ? body.interaction_check_status : 'not_checked';
      if (verification === 'verified' && (allergyStatus !== 'reviewed_no_issue' || interactionStatus !== 'reviewed_no_issue')) throw new Error('Both safety checks must be explicitly reviewed without an issue before verification.');
      if (verification === 'rejected' && allergyStatus !== 'issue_flagged' && interactionStatus !== 'issue_flagged') throw new Error('A rejected medication order must document an identified issue.');
      if (verification === 'verified' && current.safety_assessment_id) {
        const assessment = await findScoped('MedicationSafetyAssessment', current.safety_assessment_id);
        if (!assessment) throw new Error('The linked medication-safety assessment is unavailable; request a fresh pharmacist review.');
        if (assessment.overall_status === 'alert') throw new Error('A medication-safety alert is present. Resolve and document the flagged issue before this order can be verified.');
        if (assessment.overall_status === 'indeterminate' && txt(body.pharmacist_notes, 2000).length < 20) throw new Error('An indeterminate external assessment requires a documented manual pharmacist rationale of at least 20 characters.');
      }
      const updated = await service.entities.MedicationOrder.update(current.id, {
        verification_status: verification, pharmacist_user_id: actor.id,
        allergy_check_status: allergyStatus,
        interaction_check_status: interactionStatus,
        pharmacist_notes: txt(body.pharmacist_notes, 2000)
      });
      await audit('medication_order.verified', 'MedicationOrder', current.id, { verification_status: verification });
      return json({ medication_order: updated });
    }

    if (action === 'staff_invite') {
      assertRole(ADMIN);
      const userId = req(body.user_id, 'User ID', 120);
      const staffRole = req(body.role, 'Staff role', 40);
      if (!ROLES.includes(staffRole)) throw new Error('Invalid staff role.');
      const existing = await service.entities.HospitalStaff.filter({ organization_id: orgId, user_id: userId }, '-created_date', 5);
      if (existing.length) throw new Error('This user already has a staff profile in the organization.');
      const profile = await service.entities.HospitalStaff.create({
        organization_id: orgId, facility_id: facilityId, user_id: userId,
        email: txt(body.email, 200), display_name: txt(body.display_name, 160),
        role: staffRole, specialty: txt(body.specialty, 120), status: 'invited'
      });
      await audit('staff.invited', 'HospitalStaff', profile.id, { role: staffRole });
      return json({ staff: profile });
    }

    if (action === 'staff_status') {
      assertRole(ADMIN);
      const profiles = await service.entities.HospitalStaff.filter({ organization_id: orgId }, '-created_date', 250);
      const target = profiles.find((item) => item.id === req(body.id, 'Staff profile ID', 120));
      if (!target) return json({ error: 'Staff profile not found.' }, 404);
      if (target.user_id === actor.id && body.status !== 'active') throw new Error('Administrators cannot suspend their own active account here.');
      const status = ['active', 'suspended', 'invited'].includes(body.status) ? body.status : 'invited';
      const updated = await service.entities.HospitalStaff.update(target.id, { status });
      await audit('staff.status_changed', 'HospitalStaff', target.id, { status });
      return json({ staff: updated });
    }

    return json({ error: 'Unsupported workspace action.' }, 400);
  } catch (error) {
    return json({ error: error?.message || 'Workspace request failed.' }, 400);
  }
}
