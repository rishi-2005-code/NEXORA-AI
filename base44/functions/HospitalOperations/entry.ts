import { createClientFromRequest } from "npm:@base44/sdk@0.8.63";
import {
  assertAdmissionCanBeDischarged,
  assertBedCanBeAllocated,
  calculateInvoiceTotals,
  summarizeHospitalOperations
} from "../../../src/lib/hospitalWorkflow.mjs";

const ROLES = [
  "hospital_admin", "clinician", "nurse", "pharmacist", "operations", "analyst",
  "receptionist", "admissions_officer", "lab_technician", "radiologist",
  "billing_officer", "inventory_manager"
];
const ADMIN = ["hospital_admin"];
const CLINICAL = ["hospital_admin", "clinician"];
const NOTE_WRITERS = ["hospital_admin", "clinician", "nurse"];
const PATIENT_READ_ROLES = ["hospital_admin", "clinician", "nurse"];
const FRONT_DESK = ["hospital_admin", "receptionist", "admissions_officer", "operations"];
const ADMISSIONS = ["hospital_admin", "admissions_officer", "operations", "nurse"];
const LAB = ["hospital_admin", "lab_technician"];
const RADIOLOGY = ["hospital_admin", "radiologist"];
const BILLING = ["hospital_admin", "billing_officer", "operations"];
const INVENTORY = ["hospital_admin", "inventory_manager", "pharmacist"];
const txt = (value, max = 500) => typeof value === "string" ? value.trim().slice(0, max) : "";
const req = (value, label, max = 200) => {
  const valueText = txt(value, max);
  if (!valueText) throw new Error(label + " is required.");
  return valueText;
};
const json = (data, status = 200) => Response.json(data, { status });
const number = (prefix) => prefix + "-" + Date.now().toString(36).toUpperCase() + "-" + crypto.randomUUID().slice(0, 6).toUpperCase();

export default async function(request) {
  try {
    if (request.method !== "POST") return json({ error: "POST required." }, 405);
    const raw = await request.text();
    if (raw.length > 200000) return json({ error: "Request too large." }, 413);
    const body = raw ? JSON.parse(raw) : {};
    const base44 = createClientFromRequest(request);
    const actor = await base44.auth.me();
    if (!actor?.id) return json({ error: "Authentication required." }, 401);
    const service = base44.asServiceRole;
    const memberships = await service.entities.HospitalStaff.filter(
      { user_id: actor.id, status: "active" }, "-created_date", 50
    );
    const membership = memberships.find((item) =>
      ROLES.includes(item.role) && (!body.organization_id || item.organization_id === body.organization_id)
    );
    if (!membership) return json({ error: "No active hospital staff membership found for this organization." }, 403);
    const orgId = membership.organization_id;
    const role = membership.role;
    const facilityId = txt(body.facility_id, 120) || membership.facility_id || "";
    const assertRole = (allowed) => {
      if (!allowed.includes(role)) throw new Error("Your hospital role is not authorized for this action.");
    };
    const findScoped = async (entity, recordId) => {
      const rows = await service.entities[entity].filter({ organization_id: orgId }, "-created_date", 500);
      return rows.find((row) => row.id === recordId) || null;
    };
    const audit = async (actionName, resourceType, resourceId, metadata = {}) => {
      await service.entities.AuditEvent.create({
        organization_id: orgId, facility_id: facilityId,
        actor_user_id: actor.id, actor_role: role, action: actionName,
        resource_type: resourceType, resource_id: txt(resourceId, 160),
        occurred_at: new Date().toISOString(),
        metadata: JSON.stringify(metadata).slice(0, 2000)
      });
    };
    const getPatient = async (patientId) => findScoped("PatientRecord", patientId);
    const getAdmission = async (admissionId) => findScoped("Admission", admissionId);
    const getBed = async (bedId) => findScoped("Bed", bedId);
    const getEncounter = async (encounterId) => findScoped("Encounter", encounterId);
    const ensurePatient = async (patientId) => {
      const patient = await getPatient(patientId);
      if (!patient) throw new Error("Patient record was not found in this organization.");
      return patient;
    };
    const ensureFacility = async (idValue) => {
      const facility = await findScoped("Facility", idValue);
      if (!facility || facility.status !== "active") throw new Error("An active facility in this organization is required.");
      return facility;
    };
    const ensureWard = async (idValue) => {
      const ward = await findScoped("Ward", idValue);
      if (!ward || ward.status !== "active") throw new Error("An active ward in this organization is required.");
      await ensureFacility(ward.facility_id);
      return ward;
    };

    if (body.action === "dashboard") {
      assertRole(ROLES);
      const patientAccess = [...PATIENT_READ_ROLES, ...FRONT_DESK, ...ADMISSIONS, ...LAB, ...RADIOLOGY, ...BILLING].includes(role);
      const canSeeEncounters = [...FRONT_DESK, ...ADMISSIONS, ...CLINICAL].includes(role);
      const [facilities, wards, beds, patients, encounters, admissions, notes, labOrders, specimens, labResults,
        radiologyOrders, radiologyReports, stockItems, stockMovements, medicationOrders, invoices, claims] = await Promise.all([
        service.entities.Facility.filter({ organization_id: orgId }, "-created_date", 100),
        service.entities.Ward.filter({ organization_id: orgId }, "-created_date", 250),
        service.entities.Bed.filter({ organization_id: orgId }, "-created_date", 250),
        patientAccess ? service.entities.PatientRecord.filter({ organization_id: orgId }, "-created_date", 250) : [],
        canSeeEncounters ? service.entities.Encounter.filter({ organization_id: orgId }, "-created_date", 250) : [],
        ADMISSIONS.includes(role) ? service.entities.Admission.filter({ organization_id: orgId }, "-created_date", 250) : [],
        NOTE_WRITERS.includes(role) ? service.entities.ClinicalNote.filter({ organization_id: orgId }, "-created_date", 100) : [],
        [...LAB, ...CLINICAL].includes(role) ? service.entities.LabOrder.filter({ organization_id: orgId }, "-created_date", 250) : [],
        LAB.includes(role) ? service.entities.LabSpecimen.filter({ organization_id: orgId }, "-created_date", 250) : [],
        [...LAB, ...CLINICAL].includes(role) ? service.entities.LabResult.filter({ organization_id: orgId }, "-created_date", 250) : [],
        [...RADIOLOGY, ...CLINICAL].includes(role) ? service.entities.RadiologyOrder.filter({ organization_id: orgId }, "-created_date", 250) : [],
        [...RADIOLOGY, ...CLINICAL].includes(role) ? service.entities.RadiologyReport.filter({ organization_id: orgId }, "-created_date", 100) : [],
        INVENTORY.includes(role) ? service.entities.StockItem.filter({ organization_id: orgId }, "-created_date", 250) : [],
        INVENTORY.includes(role) ? service.entities.StockMovement.filter({ organization_id: orgId }, "-created_date", 100) : [],
        INVENTORY.includes(role) ? service.entities.MedicationOrder.filter({ organization_id: orgId }, "-created_date", 250) : [],
        BILLING.includes(role) ? service.entities.HospitalInvoice.filter({ organization_id: orgId }, "-created_date", 250) : [],
        BILLING.includes(role) ? service.entities.InsuranceClaim.filter({ organization_id: orgId }, "-created_date", 100) : []
      ]);
      const metrics = summarizeHospitalOperations({
        encounters, admissions, beds, lab_orders: labOrders,
        radiology_orders: radiologyOrders, invoices
      });
      const lowStock = stockItems.filter((item) => item.status === "active" && Number(item.on_hand_quantity || 0) <= Number(item.reorder_level || 0)).length;
      return json({
        organization_id: orgId,
        staff: { user_id: actor.id, display_name: membership.display_name || actor.full_name || actor.email, role },
        data: {
          facilities, wards, beds,
          patients: patients.map(({ id, mrn, patient_name, status }) => ({ id, mrn, patient_name, status })),
          encounters, admissions, clinical_notes: notes,
          lab_orders: labOrders, lab_specimens: specimens, lab_results: labResults,
          radiology_orders: radiologyOrders, radiology_reports: radiologyReports,
          stock_items: stockItems, stock_movements: stockMovements,
          medication_orders: medicationOrders, invoices, insurance_claims: claims
        },
        metrics: {
          ...metrics,
          facilities_loaded: facilities.length,
          wards_loaded: wards.length,
          active_encounters_loaded: encounters.filter((item) => !["completed", "cancelled"].includes(item.status)).length,
          drafts_to_sign_loaded: notes.filter((item) => item.status === "draft").length,
          unverified_lab_results_loaded: labResults.filter((item) => item.status === "draft").length,
          radiology_reports_to_finalize_loaded: radiologyReports.filter((item) => item.status === "draft").length,
          low_stock_items_loaded: lowStock,
          invoices_loaded: invoices.length,
          claims_open_loaded: claims.filter((item) => !["rejected", "settled"].includes(item.status)).length
        },
        capabilities: {
          configure_facilities: ADMIN.includes(role),
          manage_beds: [...ADMIN, "operations", "admissions_officer"].includes(role),
          register_encounters: [...FRONT_DESK, ...CLINICAL, "nurse"].includes(role),
          manage_admissions: ADMISSIONS.includes(role),
          write_clinical_notes: NOTE_WRITERS.includes(role),
          clinical_orders: CLINICAL.includes(role),
          manage_consultation: CLINICAL.includes(role),
          manage_lab: LAB.includes(role),
          verify_lab: [...LAB, ...CLINICAL].includes(role),
          manage_radiology: RADIOLOGY.includes(role),
          billing: BILLING.includes(role),
          inventory: INVENTORY.includes(role),
          patient_picker: patientAccess
        }
      });
    }
    if (body.action === "facility_create") {
      assertRole(ADMIN);
      const facility = await service.entities.Facility.create({
        organization_id: orgId,
        facility_code: txt(body.facility_code, 60),
        name: req(body.name, "Facility name", 160),
        facility_type: ["hospital", "clinic", "diagnostic_center", "day_care", "other"].includes(body.facility_type) ? body.facility_type : "hospital",
        address: txt(body.address, 500), timezone: txt(body.timezone, 80) || "Asia/Kolkata", status: "active"
      });
      await audit("facility.created", "Facility", facility.id);
      return json({ facility });
    }

    if (body.action === "ward_create") {
      assertRole([...ADMIN, "operations", "admissions_officer"]);
      const facility = await ensureFacility(req(body.facility_id, "Facility", 120));
      const ward = await service.entities.Ward.create({
        organization_id: orgId, facility_id: facility.id,
        ward_code: req(body.ward_code, "Ward code", 60),
        name: req(body.name, "Ward name", 120),
        ward_type: ["general", "icu", "emergency", "maternity", "pediatric", "isolation", "other"].includes(body.ward_type) ? body.ward_type : "general",
        floor: txt(body.floor, 40), status: "active"
      });
      await audit("ward.created", "Ward", ward.id, { facility_id: facility.id });
      return json({ ward });
    }

    if (body.action === "bed_create") {
      assertRole([...ADMIN, "operations", "admissions_officer"]);
      const ward = await ensureWard(req(body.ward_id, "Ward", 120));
      const bedCode = req(body.bed_code, "Bed code", 60);
      const existing = await service.entities.Bed.filter({ organization_id: orgId, ward_id: ward.id }, "-created_date", 500);
      if (existing.some((bed) => bed.bed_code.toLowerCase() === bedCode.toLowerCase())) throw new Error("A bed with this code already exists in the selected ward.");
      const bed = await service.entities.Bed.create({
        organization_id: orgId, facility_id: ward.facility_id, ward_id: ward.id,
        bed_code: bedCode,
        bed_type: ["general", "icu", "isolation", "maternity", "pediatric", "other"].includes(body.bed_type) ? body.bed_type : "general",
        status: "available", notes: txt(body.notes, 300)
      });
      await audit("bed.created", "Bed", bed.id, { ward_id: ward.id });
      return json({ bed });
    }

    if (body.action === "bed_status_update") {
      assertRole([...ADMIN, "operations", "admissions_officer"]);
      const bed = await getBed(req(body.bed_id, "Bed", 120));
      if (!bed) return json({ error: "Bed not found." }, 404);
      const status = ["available", "cleaning", "out_of_service"].includes(body.status) ? body.status : "";
      if (!status) throw new Error("Select available, cleaning or out_of_service. Occupancy changes are controlled by admission workflows.");
      if (bed.current_admission_id || bed.status === "occupied") throw new Error("An occupied bed cannot be manually released or taken out of service.");
      const updated = await service.entities.Bed.update(bed.id, { status, notes: txt(body.notes, 300) || bed.notes || "" });
      await audit("bed.status_updated", "Bed", bed.id, { status });
      return json({ bed: updated });
    }

    if (body.action === "encounter_create") {
      assertRole([...FRONT_DESK, ...CLINICAL, "nurse"]);
      const patient = await ensurePatient(req(body.patient_record_id, "Patient", 120));
      const type = ["outpatient", "inpatient", "emergency"].includes(body.encounter_type) ? body.encounter_type : "outpatient";
      const encounter = await service.entities.Encounter.create({
        organization_id: orgId, facility_id: facilityId,
        patient_record_id: patient.id, encounter_number: number("ENC"),
        encounter_type: type, encounter_date: new Date().toISOString(),
        department: txt(body.department, 120), chief_complaint: txt(body.chief_complaint, 1000),
        provider_user_id: CLINICAL.includes(role) ? actor.id : "",
        provider_name: txt(body.provider_name, 160),
        status: "checked_in", source_appointment_id: txt(body.source_appointment_id, 120),
        created_by: actor.id
      });
      await audit("encounter.checked_in", "Encounter", encounter.id, { encounter_type: type, patient_record_id: patient.id });
      return json({ encounter });
    }

    if (body.action === "encounter_status_update") {
      assertRole([...CLINICAL, ...FRONT_DESK, "nurse"]);
      const encounter = await getEncounter(req(body.encounter_id, "Encounter", 120));
      if (!encounter) return json({ error: "Encounter not found." }, 404);
      const status = ["waiting", "in_consultation", "completed", "cancelled"].includes(body.status) ? body.status : "";
      if (!status) throw new Error("Unsupported encounter status.");
      if (["completed", "cancelled"].includes(encounter.status)) throw new Error("Completed or cancelled encounters cannot be reopened through this workflow.");
      if (status === "in_consultation" && !CLINICAL.includes(role)) throw new Error("Only a clinician can begin a consultation.");
      const updated = await service.entities.Encounter.update(encounter.id, {
        status, provider_user_id: status === "in_consultation" ? actor.id : encounter.provider_user_id || "",
        provider_name: txt(body.provider_name, 160) || encounter.provider_name || ""
      });
      await audit("encounter.status_updated", "Encounter", encounter.id, { status });
      return json({ encounter: updated });
    }

    if (body.action === "admit_patient") {
      assertRole(ADMISSIONS);
      const patient = await ensurePatient(req(body.patient_record_id, "Patient", 120));
      const encounter = await getEncounter(req(body.encounter_id, "Encounter", 120));
      if (!encounter || encounter.patient_record_id !== patient.id) throw new Error("Select an encounter belonging to this patient.");
      if (encounter.status === "completed" || encounter.status === "cancelled") throw new Error("The encounter is already closed.");
      const existingAdmissions = await service.entities.Admission.filter({ organization_id: orgId }, "-created_date", 500);
      if (existingAdmissions.some((item) => item.patient_record_id === patient.id && ["admitted", "transferred"].includes(item.status))) {
        throw new Error("This patient already has an active admission.");
      }
      const ward = await ensureWard(req(body.ward_id, "Ward", 120));
      const bed = await getBed(req(body.bed_id, "Bed", 120));
      if (!bed || bed.ward_id !== ward.id || bed.facility_id !== ward.facility_id) throw new Error("The selected bed does not belong to this ward and facility.");
      assertBedCanBeAllocated(bed);
      const admission = await service.entities.Admission.create({
        organization_id: orgId, facility_id: ward.facility_id,
        patient_record_id: patient.id, encounter_id: encounter.id,
        admission_number: number("ADM"), ward_id: ward.id, bed_id: bed.id,
        admitted_at: new Date().toISOString(), admitting_user_id: actor.id,
        admission_reason: txt(body.admission_reason, 1000), status: "admitted"
      });
      try {
        await service.entities.Bed.update(bed.id, { status: "occupied", current_admission_id: admission.id });
        await service.entities.Encounter.update(encounter.id, { status: "waiting" });
      } catch (error) {
        await service.entities.Admission.update(admission.id, { status: "cancelled" });
        await service.entities.Bed.update(bed.id, { status: "available", current_admission_id: "" });
        throw error;
      }
      await audit("admission.created", "Admission", admission.id, { bed_id: bed.id, ward_id: ward.id });
      return json({ admission });
    }

    if (body.action === "transfer_patient") {
      assertRole(ADMISSIONS);
      const admission = await getAdmission(req(body.admission_id, "Admission", 120));
      if (!admission) return json({ error: "Admission not found." }, 404);
      if (!["admitted", "transferred"].includes(admission.status)) throw new Error("Only an active admission can be transferred.");
      const ward = await ensureWard(req(body.ward_id, "Destination ward", 120));
      const destination = await getBed(req(body.bed_id, "Destination bed", 120));
      if (!destination || destination.ward_id !== ward.id || destination.facility_id !== ward.facility_id) throw new Error("The destination bed does not belong to the selected ward.");
      assertBedCanBeAllocated(destination);
      const previous = await getBed(admission.bed_id);
      if (!previous || previous.current_admission_id !== admission.id) throw new Error("The current admission/bed assignment is inconsistent; reconcile it before transferring.");
      await service.entities.Bed.update(destination.id, { status: "occupied", current_admission_id: admission.id });
      try {
        await service.entities.Admission.update(admission.id, { ward_id: ward.id, bed_id: destination.id, status: "transferred" });
      } catch (error) {
        await service.entities.Bed.update(destination.id, { status: "available", current_admission_id: "" });
        throw error;
      }
      await service.entities.Bed.update(previous.id, { status: "cleaning", current_admission_id: "" });
      await audit("admission.transferred", "Admission", admission.id, { from_bed_id: previous.id, to_bed_id: destination.id });
      return json({ admission_id: admission.id, from_bed_id: previous.id, to_bed_id: destination.id });
    }

    if (body.action === "discharge_patient") {
      assertRole(ADMISSIONS);
      const admission = await getAdmission(req(body.admission_id, "Admission", 120));
      if (!admission) return json({ error: "Admission not found." }, 404);
      assertAdmissionCanBeDischarged(admission);
      const bed = await getBed(admission.bed_id);
      if (!bed || bed.current_admission_id !== admission.id) throw new Error("The admission bed assignment is inconsistent; reconcile it before discharge.");
      const dischargedAt = new Date().toISOString();
      const updated = await service.entities.Admission.update(admission.id, {
        status: "discharged", discharged_at: dischargedAt, discharge_note: txt(body.discharge_note, 2000)
      });
      await service.entities.Bed.update(bed.id, { status: "cleaning", current_admission_id: "" });
      const encounter = await getEncounter(admission.encounter_id);
      if (encounter && encounter.status !== "completed") await service.entities.Encounter.update(encounter.id, { status: "completed" });
      await audit("admission.discharged", "Admission", admission.id, { bed_id: bed.id });
      return json({ admission: updated, bed_status: "cleaning" });
    }


    if (body.action === "clinical_note_create") {
      assertRole(NOTE_WRITERS);
      const noteType = ["consultation", "progress", "nursing", "discharge", "procedure", "other"].includes(body.note_type) ? body.note_type : "consultation";
      if (role === "nurse" && noteType !== "nursing") throw new Error("Nursing staff can create nursing notes only.");
      const patient = await ensurePatient(req(body.patient_record_id, "Patient", 120));
      const encounter = await getEncounter(req(body.encounter_id, "Encounter", 120));
      if (!encounter || encounter.patient_record_id !== patient.id) throw new Error("Select an encounter belonging to this patient.");
      if (["completed", "cancelled"].includes(encounter.status)) throw new Error("A clinical note cannot be started against a closed encounter.");
      const amendsId = txt(body.amends_note_id, 120);
      if (amendsId) {
        const original = await findScoped("ClinicalNote", amendsId);
        if (!original || original.patient_record_id !== patient.id || original.encounter_id !== encounter.id || original.status !== "signed") {
          throw new Error("An amendment must reference a signed note for this patient and encounter.");
        }
      }
      const note = await service.entities.ClinicalNote.create({
        organization_id: orgId, facility_id: facilityId,
        patient_record_id: patient.id, encounter_id: encounter.id,
        note_type: noteType,
        title: txt(body.title, 160),
        subjective: txt(body.subjective, 5000), objective: txt(body.objective, 5000),
        assessment: txt(body.assessment, 5000), plan: txt(body.plan, 5000),
        status: "draft", author_user_id: actor.id, amends_note_id: amendsId
      });
      await audit("clinical_note.created", "ClinicalNote", note.id, { patient_record_id: patient.id, encounter_id: encounter.id, amendment: Boolean(amendsId) });
      return json({ clinical_note: note });
    }

    if (body.action === "clinical_note_sign") {
      assertRole(NOTE_WRITERS);
      const note = await findScoped("ClinicalNote", req(body.note_id, "Clinical note", 120));
      if (!note) return json({ error: "Clinical note not found." }, 404);
      if (note.author_user_id !== actor.id) throw new Error("Only the note author can sign this draft.");
      if (note.status !== "draft") throw new Error("Only a draft clinical note can be signed. Create an amendment instead of editing a signed note.");
      if (![note.subjective, note.objective, note.assessment, note.plan].some((value) => txt(value, 5000))) {
        throw new Error("Add clinical note content before signing.");
      }
      const updated = await service.entities.ClinicalNote.update(note.id, { status: "signed", signed_at: new Date().toISOString() });
      await audit("clinical_note.signed", "ClinicalNote", note.id, { patient_record_id: note.patient_record_id, encounter_id: note.encounter_id });
      return json({ clinical_note: updated });
    }

    if (body.action === "lab_order_create") {
      assertRole(CLINICAL);
      const patient = await ensurePatient(req(body.patient_record_id, "Patient", 120));
      const encounter = await getEncounter(req(body.encounter_id, "Encounter", 120));
      if (!encounter || encounter.patient_record_id !== patient.id || ["completed", "cancelled"].includes(encounter.status)) {
        throw new Error("An open encounter belonging to this patient is required for a lab order.");
      }
      const order = await service.entities.LabOrder.create({
        organization_id: orgId, facility_id: facilityId, patient_record_id: patient.id, encounter_id: encounter.id,
        order_number: number("LAB"), test_name: req(body.test_name, "Test name", 160),
        test_code: txt(body.test_code, 80), specimen_type: txt(body.specimen_type, 100),
        priority: ["routine", "urgent", "stat"].includes(body.priority) ? body.priority : "routine",
        clinical_indication: txt(body.clinical_indication, 1000),
        status: "ordered", ordered_by: actor.id, ordered_at: new Date().toISOString()
      });
      await audit("lab_order.created", "LabOrder", order.id, { patient_record_id: patient.id, priority: order.priority });
      return json({ lab_order: order });
    }

    if (body.action === "lab_specimen_collect") {
      assertRole(LAB);
      const order = await findScoped("LabOrder", req(body.lab_order_id, "Lab order", 120));
      if (!order || order.status === "cancelled") throw new Error("An active lab order in this organization is required.");
      const specimen = await service.entities.LabSpecimen.create({
        organization_id: orgId, facility_id: order.facility_id || facilityId,
        lab_order_id: order.id, patient_record_id: order.patient_record_id,
        barcode: "NXR-" + crypto.randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase(),
        specimen_type: txt(body.specimen_type, 100) || order.specimen_type || "unspecified",
        collection_site: txt(body.collection_site, 120),
        status: "collected", collected_at: new Date().toISOString(), collected_by: actor.id
      });
      await service.entities.LabOrder.update(order.id, { status: "collected" });
      await audit("lab_specimen.collected", "LabSpecimen", specimen.id, { lab_order_id: order.id, barcode: specimen.barcode });
      return json({ specimen });
    }

    if (body.action === "lab_specimen_receive") {
      assertRole(LAB);
      const specimen = await findScoped("LabSpecimen", req(body.specimen_id, "Specimen", 120));
      if (!specimen) return json({ error: "Specimen not found." }, 404);
      if (["rejected", "processing"].includes(specimen.status)) throw new Error("This specimen cannot be received from its current status.");
      const status = body.status === "rejected" ? "rejected" : "received";
      const reason = txt(body.rejection_reason, 500);
      if (status === "rejected" && !reason) throw new Error("A rejection reason is required.");
      const updated = await service.entities.LabSpecimen.update(specimen.id, {
        status, received_at: new Date().toISOString(), received_by: actor.id, rejection_reason: reason
      });
      if (status === "received") await service.entities.LabOrder.update(specimen.lab_order_id, { status: "processing" });
      await audit("lab_specimen." + status, "LabSpecimen", specimen.id, { lab_order_id: specimen.lab_order_id });
      return json({ specimen: updated });
    }

    if (body.action === "lab_result_enter") {
      assertRole(LAB);
      const order = await findScoped("LabOrder", req(body.lab_order_id, "Lab order", 120));
      const specimen = await findScoped("LabSpecimen", req(body.specimen_id, "Specimen", 120));
      if (!order || !specimen || specimen.lab_order_id !== order.id || specimen.patient_record_id !== order.patient_record_id) {
        throw new Error("The selected specimen must belong to the selected lab order and patient.");
      }
      if (!["received", "processing"].includes(specimen.status)) throw new Error("Only a received specimen can have a result entered.");
      const result = await service.entities.LabResult.create({
        organization_id: orgId, facility_id: order.facility_id || facilityId,
        lab_order_id: order.id, lab_specimen_id: specimen.id, patient_record_id: order.patient_record_id,
        analyte: req(body.analyte, "Analyte", 160), value: txt(body.value, 300),
        numeric_value: body.numeric_value !== null && body.numeric_value !== undefined && body.numeric_value !== "" && Number.isFinite(Number(body.numeric_value)) ? Number(body.numeric_value) : null,
        unit: txt(body.unit, 60), reference_range: txt(body.reference_range, 160),
        abnormal_flag: ["none", "low", "high", "critical", "unknown"].includes(body.abnormal_flag) ? body.abnormal_flag : "unknown",
        method: txt(body.method, 160), comments: txt(body.comments, 1000),
        status: "draft", entered_by: actor.id
      });
      await service.entities.LabOrder.update(order.id, { status: "processing" });
      await audit("lab_result.entered", "LabResult", result.id, { lab_order_id: order.id, lab_specimen_id: specimen.id });
      return json({ lab_result: result });
    }

    if (body.action === "lab_result_verify") {
      assertRole([...LAB, ...CLINICAL]);
      const result = await findScoped("LabResult", req(body.lab_result_id, "Lab result", 120));
      if (!result) return json({ error: "Lab result not found." }, 404);
      if (result.status !== "draft") throw new Error("Only a draft lab result can be verified. Create an amendment for a signed result.");
      if (!txt(result.value, 300) && (result.numeric_value === null || result.numeric_value === undefined)) throw new Error("A result value is required before verification.");
      const updated = await service.entities.LabResult.update(result.id, {
        status: "verified", verified_by: actor.id, verified_at: new Date().toISOString()
      });
      const siblingResults = await service.entities.LabResult.filter({ organization_id: orgId, lab_order_id: result.lab_order_id }, "-created_date", 100);
      if (siblingResults.every((item) => item.id === result.id || item.status === "verified")) {
        await service.entities.LabOrder.update(result.lab_order_id, { status: "completed" });
      }
      await audit("lab_result.verified", "LabResult", result.id, { lab_order_id: result.lab_order_id });
      return json({ lab_result: updated });
    }

    if (body.action === "radiology_order_create") {
      assertRole(CLINICAL);
      const patient = await ensurePatient(req(body.patient_record_id, "Patient", 120));
      const encounter = await getEncounter(req(body.encounter_id, "Encounter", 120));
      if (!encounter || encounter.patient_record_id !== patient.id || ["completed", "cancelled"].includes(encounter.status)) {
        throw new Error("An open encounter belonging to this patient is required for an imaging order.");
      }
      const order = await service.entities.RadiologyOrder.create({
        organization_id: orgId, facility_id: facilityId, patient_record_id: patient.id, encounter_id: encounter.id,
        order_number: number("RAD"),
        modality: ["XR", "CT", "MR", "US", "DX", "MG", "other"].includes(body.modality) ? body.modality : "other",
        body_site: txt(body.body_site, 120), clinical_indication: req(body.clinical_indication, "Clinical indication", 1000),
        priority: ["routine", "urgent", "stat"].includes(body.priority) ? body.priority : "routine",
        status: "ordered", ordered_by: actor.id, ordered_at: new Date().toISOString(),
        external_accession_number: txt(body.external_accession_number, 120)
      });
      await audit("radiology_order.created", "RadiologyOrder", order.id, { patient_record_id: patient.id, modality: order.modality });
      return json({ radiology_order: order });
    }

    if (body.action === "radiology_report_draft") {
      assertRole(RADIOLOGY);
      const order = await findScoped("RadiologyOrder", req(body.radiology_order_id, "Radiology order", 120));
      if (!order || ["reported", "cancelled"].includes(order.status)) throw new Error("An active radiology order is required.");
      const report = await service.entities.RadiologyReport.create({
        organization_id: orgId, facility_id: order.facility_id || facilityId,
        radiology_order_id: order.id, patient_record_id: order.patient_record_id,
        report_text: txt(body.report_text, 5000), findings: txt(body.findings, 4000),
        impression: txt(body.impression, 2000), comparison: txt(body.comparison, 1000),
        status: "draft", radiologist_user_id: actor.id
      });
      await service.entities.RadiologyOrder.update(order.id, { status: "report_pending" });
      await audit("radiology_report.drafted", "RadiologyReport", report.id, { radiology_order_id: order.id });
      return json({ radiology_report: report });
    }

    if (body.action === "radiology_report_finalize") {
      assertRole(RADIOLOGY);
      const report = await findScoped("RadiologyReport", req(body.report_id, "Radiology report", 120));
      if (!report) return json({ error: "Radiology report not found." }, 404);
      if (report.radiologist_user_id !== actor.id || report.status !== "draft") throw new Error("Only the author can finalize their own draft radiology report.");
      if (!txt(report.findings, 4000) && !txt(report.impression, 2000)) throw new Error("Record findings or an impression before finalizing.");
      const updated = await service.entities.RadiologyReport.update(report.id, { status: "final", signed_at: new Date().toISOString() });
      await service.entities.RadiologyOrder.update(report.radiology_order_id, { status: "reported" });
      await audit("radiology_report.finalized", "RadiologyReport", report.id, { radiology_order_id: report.radiology_order_id });
      return json({ radiology_report: updated });
    }


    if (body.action === "stock_item_create") {
      assertRole(INVENTORY);
      const sku = req(body.sku, "SKU", 80);
      const existing = await service.entities.StockItem.filter({ organization_id: orgId }, "-created_date", 500);
      if (existing.some((item) => item.sku.toLowerCase() === sku.toLowerCase())) throw new Error("A stock item with this SKU already exists in the organization.");
      const item = await service.entities.StockItem.create({
        organization_id: orgId, facility_id: facilityId, sku,
        name: req(body.name, "Item name", 160), generic_name: txt(body.generic_name, 160),
        strength: txt(body.strength, 80), dosage_form: txt(body.dosage_form, 80),
        batch_number: txt(body.batch_number, 100), expiry_date: txt(body.expiry_date, 10),
        manufacturer: txt(body.manufacturer, 160), unit_of_measure: txt(body.unit_of_measure, 30) || "unit",
        on_hand_quantity: 0, reorder_level: Math.max(0, Number(body.reorder_level) || 0),
        unit_cost: Math.max(0, Number(body.unit_cost) || 0),
        selling_price: Math.max(0, Number(body.selling_price) || 0), status: "active"
      });
      await audit("stock_item.created", "StockItem", item.id, { sku });
      return json({ stock_item: item });
    }

    if (body.action === "stock_movement_record") {
      assertRole(INVENTORY);
      const item = await findScoped("StockItem", req(body.stock_item_id, "Stock item", 120));
      if (!item || item.status !== "active") throw new Error("An active stock item in this organization is required.");
      const movementType = ["receive", "return", "dispense", "adjustment_increase", "adjustment_decrease", "write_off"].includes(body.movement_type)
        ? body.movement_type : "";
      if (!movementType) throw new Error("Select a supported stock movement type.");
      const quantity = Number(body.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000000) throw new Error("Quantity must be a whole number between 1 and 1000000.");
      let medicationOrder = null;
      if (movementType === "dispense") {
        medicationOrder = await findScoped("MedicationOrder", req(body.medication_order_id, "Verified medication order", 120));
        if (!medicationOrder || medicationOrder.verification_status !== "verified" || medicationOrder.dispensing_status === "dispensed") {
          throw new Error("Only a verified, not-yet-dispensed medication order can be dispensed.");
        }
        const stockMedicineName = txt(item.generic_name, 160) || txt(item.name, 160);
        if (stockMedicineName.toLowerCase() !== medicationOrder.medicine_name.toLowerCase()) {
          throw new Error("The selected stock item name does not match the prescribed medicine. Reconcile the medicine catalogue before dispensing.");
        }
        if (medicationOrder.patient_record_id !== txt(body.patient_record_id, 120)) {
          throw new Error("The patient reference does not match the medication order.");
        }
      }
      const before = Math.max(0, Number(item.on_hand_quantity) || 0);
      const increase = ["receive", "return", "adjustment_increase"].includes(movementType);
      const after = increase ? before + quantity : before - quantity;
      if (after < 0) throw new Error("Insufficient stock. This movement would make inventory negative.");
      await service.entities.StockItem.update(item.id, { on_hand_quantity: after });
      let medicationUpdated = false;
      let movement;
      try {
        if (medicationOrder) {
          await service.entities.MedicationOrder.update(medicationOrder.id, { dispensing_status: "dispensed" });
          medicationUpdated = true;
        }
        movement = await service.entities.StockMovement.create({
          organization_id: orgId, facility_id: item.facility_id || facilityId,
          stock_item_id: item.id, movement_type: movementType,
          quantity, quantity_before: before, quantity_after: after,
          unit_cost: Math.max(0, Number(body.unit_cost) || Number(item.unit_cost) || 0),
          reference_number: txt(body.reference_number, 120),
          medication_order_id: medicationOrder?.id || "",
          patient_record_id: medicationOrder?.patient_record_id || "",
          notes: txt(body.notes, 1000), performed_by: actor.id, performed_at: new Date().toISOString()
        });
      } catch (error) {
        await service.entities.StockItem.update(item.id, { on_hand_quantity: before });
        if (medicationUpdated && medicationOrder) {
          await service.entities.MedicationOrder.update(medicationOrder.id, { dispensing_status: "not_dispensed" });
        }
        throw error;
      }
      await audit("stock.movement_recorded", "StockMovement", movement.id, { stock_item_id: item.id, movement_type: movementType, quantity, quantity_after: after });
      return json({ stock_movement: movement, quantity_after: after });
    }

    if (body.action === "invoice_create") {
      assertRole(BILLING);
      const patient = await ensurePatient(req(body.patient_record_id, "Patient", 120));
      const encounterId = txt(body.encounter_id, 120);
      let encounter = null;
      if (encounterId) {
        encounter = await getEncounter(encounterId);
        if (!encounter || encounter.patient_record_id !== patient.id) throw new Error("The encounter must belong to the selected patient.");
      }
      const totals = calculateInvoiceTotals(body.line_items, {
        discount_amount: body.discount_amount ?? 0,
        tax_rate: body.tax_rate ?? 0
      });
      const invoice = await service.entities.HospitalInvoice.create({
        organization_id: orgId, facility_id: facilityId, patient_record_id: patient.id,
        encounter_id: encounter?.id || "", invoice_number: number("INV"),
        line_items_json: JSON.stringify(totals.items), currency: "INR",
        subtotal: totals.subtotal, discount_amount: totals.discount_amount,
        tax_rate: totals.tax_rate, tax_amount: totals.tax_amount, total: totals.total,
        amount_paid: 0, status: "issued", due_date: txt(body.due_date, 10),
        notes: txt(body.notes, 1000), created_by: actor.id
      });
      await audit("invoice.issued", "HospitalInvoice", invoice.id, { invoice_number: invoice.invoice_number, total: invoice.total, currency: "INR" });
      return json({ invoice });
    }

    if (body.action === "invoice_payment_record") {
      assertRole(BILLING);
      const invoice = await findScoped("HospitalInvoice", req(body.invoice_id, "Invoice", 120));
      if (!invoice || invoice.status === "void") throw new Error("An active invoice in this organization is required.");
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > Number(invoice.total)) throw new Error("Payment amount must be positive and cannot exceed the invoice total.");
      const remaining = Math.round((Number(invoice.total) - Number(invoice.amount_paid || 0) + Number.EPSILON) * 100) / 100;
      if (amount > remaining) throw new Error("Payment exceeds the outstanding invoice balance.");
      const payment = await service.entities.InvoicePayment.create({
        organization_id: orgId, facility_id: invoice.facility_id || facilityId,
        invoice_id: invoice.id, patient_record_id: invoice.patient_record_id, payment_reference: number("PAY"), amount, currency: "INR",
        payment_method: ["cash", "card", "upi", "bank_transfer", "insurance", "other"].includes(body.payment_method) ? body.payment_method : "other",
        transaction_reference: txt(body.transaction_reference, 160),
        received_at: new Date().toISOString(), received_by: actor.id, notes: txt(body.notes, 1000)
      });
      const newPaid = Math.round((Number(invoice.amount_paid || 0) + amount + Number.EPSILON) * 100) / 100;
      try {
        const status = newPaid >= Number(invoice.total) ? "paid" : "partially_paid";
        await service.entities.HospitalInvoice.update(invoice.id, { amount_paid: newPaid, status });
      } catch (error) {
        // The payment row is retained for reconciliation if the invoice update fails.
        await audit("invoice.payment_reconciliation_required", "InvoicePayment", payment.id, { invoice_id: invoice.id, amount });
        throw error;
      }
      await audit("invoice.payment_recorded", "InvoicePayment", payment.id, { invoice_id: invoice.id, amount, payment_method: payment.payment_method });
      return json({ payment, amount_paid: newPaid, outstanding_balance: Math.max(0, Number(invoice.total) - newPaid) });
    }

    if (body.action === "insurance_claim_create") {
      assertRole(BILLING);
      const invoice = await findScoped("HospitalInvoice", req(body.invoice_id, "Invoice", 120));
      if (!invoice || invoice.status === "void") throw new Error("An active invoice is required for an insurance claim.");
      const patient = await ensurePatient(invoice.patient_record_id);
      const existingClaims = await service.entities.InsuranceClaim.filter({ organization_id: orgId, invoice_id: invoice.id }, "-created_date", 50);
      if (existingClaims.some((item) => !["rejected", "settled"].includes(item.status))) throw new Error("An open claim already exists for this invoice.");
      const claimAmount = Number(body.claimed_amount);
      if (!Number.isFinite(claimAmount) || claimAmount <= 0 || claimAmount > Number(invoice.total)) throw new Error("Claimed amount must be greater than zero and no more than the invoice total.");
      const claim = await service.entities.InsuranceClaim.create({
        organization_id: orgId, facility_id: invoice.facility_id || facilityId,
        patient_record_id: patient.id, invoice_id: invoice.id,
        claim_number: number("CLM"), insurer_name: req(body.insurer_name, "Insurer name", 160),
        policy_number: txt(body.policy_number, 120), preauthorization_reference: txt(body.preauthorization_reference, 160),
        claimed_amount: claimAmount, approved_amount: 0, status: "draft",
        insurer_reference: "", decision_note: "", updated_by: actor.id
      });
      await audit("insurance_claim.created", "InsuranceClaim", claim.id, { invoice_id: invoice.id, claimed_amount: claimAmount });
      return json({ insurance_claim: claim });
    }

    if (body.action === "insurance_claim_update") {
      assertRole(BILLING);
      const claim = await findScoped("InsuranceClaim", req(body.claim_id, "Insurance claim", 120));
      if (!claim) return json({ error: "Insurance claim not found." }, 404);
      const allowed = ["submitted", "acknowledged", "under_review", "approved", "partially_approved", "rejected", "settled"];
      const status = allowed.includes(body.status) ? body.status : "";
      if (!status) throw new Error("Select a supported claim status.");
      if (["rejected", "settled"].includes(claim.status)) throw new Error("Rejected or settled claims are closed; create a new claim for any resubmission.");
      const approvedAmount = body.approved_amount === undefined || body.approved_amount === "" ? Number(claim.approved_amount || 0) : Number(body.approved_amount);
      if (!Number.isFinite(approvedAmount) || approvedAmount < 0 || approvedAmount > Number(claim.claimed_amount)) {
        throw new Error("Approved amount must be between zero and the claimed amount.");
      }
      if (status === "approved" && approvedAmount <= 0) throw new Error("An approved claim requires a positive approved amount.");
      const updated = await service.entities.InsuranceClaim.update(claim.id, {
        status, approved_amount: approvedAmount,
        insurer_reference: txt(body.insurer_reference, 160) || claim.insurer_reference || "",
        decision_note: txt(body.decision_note, 1000),
        submitted_at: status === "submitted" ? new Date().toISOString() : claim.submitted_at || "",
        updated_by: actor.id
      });
      await audit("insurance_claim.status_updated", "InsuranceClaim", claim.id, { status, approved_amount: approvedAmount });
      return json({ insurance_claim: updated });
    }

    return json({ error: "Unsupported hospital operations action." }, 400);
  } catch (error) {
    return json({ error: error?.message || "Hospital operations request failed." }, 400);
  }
}
