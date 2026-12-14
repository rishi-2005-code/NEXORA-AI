import { createClientFromRequest } from "npm:@base44/sdk@0.8.63";
import {
  assertAdmissionCanBeDischarged,
  assertBedCanBeAllocated,
  summarizeHospitalOperations
} from "../../../src/lib/hospitalWorkflow.mjs";

const ROLES = [
  "hospital_admin", "clinician", "nurse", "pharmacist", "operations", "analyst",
  "receptionist", "admissions_officer", "lab_technician", "radiologist",
  "billing_officer", "inventory_manager"
];
const ADMIN = ["hospital_admin"];
const CLINICAL = ["hospital_admin", "clinician"];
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
const id = () => crypto.randomUUID();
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
      const [facilities, wards, beds, encounters, admissions, notes, labOrders, radiologyOrders, invoices, claims] = await Promise.all([
        service.entities.Facility.filter({ organization_id: orgId }, "-created_date", 100),
        service.entities.Ward.filter({ organization_id: orgId }, "-created_date", 250),
        service.entities.Bed.filter({ organization_id: orgId }, "-created_date", 250),
        service.entities.Encounter.filter({ organization_id: orgId }, "-created_date", 250),
        service.entities.Admission.filter({ organization_id: orgId }, "-created_date", 250),
        service.entities.ClinicalNote.filter({ organization_id: orgId }, "-created_date", 100),
        service.entities.LabOrder.filter({ organization_id: orgId }, "-created_date", 250),
        service.entities.RadiologyOrder.filter({ organization_id: orgId }, "-created_date", 250),
        service.entities.HospitalInvoice.filter({ organization_id: orgId }, "-created_date", 250),
        service.entities.InsuranceClaim.filter({ organization_id: orgId }, "-created_date", 100)
      ]);
      const metrics = summarizeHospitalOperations({
        encounters, admissions, beds, lab_orders: labOrders,
        radiology_orders: radiologyOrders, invoices
      });
      return json({
        organization_id: orgId,
        staff: { display_name: membership.display_name || actor.full_name || actor.email, role },
        data: {
          facilities, wards, beds, encounters, admissions, clinical_notes: notes,
          lab_orders: labOrders, radiology_orders: radiologyOrders,
          invoices, insurance_claims: claims
        },
        metrics,
        capabilities: {
          configure_facilities: ADMIN.includes(role),
          manage_beds: ADMIN.includes(role) || ["operations", "admissions_officer"].includes(role),
          register_encounters: [...FRONT_DESK, ...CLINICAL, "nurse"].includes(role),
          manage_admissions: ADMISSIONS.includes(role),
          write_clinical_notes: CLINICAL.includes(role),
          manage_lab: LAB.includes(role),
          verify_lab: LAB.includes(role) || CLINICAL.includes(role),
          manage_radiology: RADIOLOGY.includes(role),
          billing: BILLING.includes(role),
          inventory: INVENTORY.includes(role)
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
      assertRole([...ADMIN, "operations"]);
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
        await service.entities.Encounter.update(encounter.id, { status: "in_consultation" });
      } catch (error) {
        await service.entities.Admission.update(admission.id, { status: "cancelled" });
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
      await service.entities.Bed.update(previous.id, { status: "available", current_admission_id: "" });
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

    return json({ error: "Unsupported hospital operations action." }, 400);
  } catch (error) {
    return json({ error: error?.message || "Hospital operations request failed." }, 400);
  }
}
