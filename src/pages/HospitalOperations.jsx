import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Activity, AlertTriangle, ArrowLeftRight, BedDouble, CalendarDays,
  ClipboardList, CreditCard, FlaskConical, Hospital, Pill,
  RefreshCw, ScanLine, Stethoscope
} from "lucide-react";
import { base44 } from "@/api/base44Client";

const emptyData = {
  facilities: [], wards: [], beds: [], patients: [], encounters: [], admissions: [],
  clinical_notes: [], lab_orders: [], lab_specimens: [], lab_results: [],
  radiology_orders: [], radiology_reports: [], stock_items: [], stock_movements: [],
  medication_orders: [], invoices: [], insurance_claims: []
};
const panel = "rounded-2xl border border-white/10 bg-[#111a18] p-4 md:p-5";
const input = "w-full rounded-xl border border-white/10 bg-[#091210] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500";
const button = "inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40";
const outline = "inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-200 hover:bg-white/5 disabled:opacity-40";
const muted = "text-xs text-slate-500";

function Field({ label, children }) {
  return <label className="block space-y-1.5"><span className="text-xs text-slate-400">{label}</span>{children}</label>;
}

function Badge({ children, tone = "slate" }) {
  const tones = {
    slate: "bg-white/5 text-slate-300",
    green: "bg-emerald-400/10 text-emerald-300",
    amber: "bg-amber-400/10 text-amber-300",
    red: "bg-rose-400/10 text-rose-300",
    blue: "bg-sky-400/10 text-sky-300"
  };
  return <span className={"inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium " + (tones[tone] || tones.slate)}>{children}</span>;
}

function Stat({ label, value, note, icon: Icon, tone = "green" }) {
  const colors = { green: "text-emerald-300 bg-emerald-400/10", amber: "text-amber-300 bg-amber-400/10", red: "text-rose-300 bg-rose-400/10", blue: "text-sky-300 bg-sky-400/10" };
  return <div className={panel}><div className="flex items-start justify-between gap-3"><div><p className={muted}>{label}</p><p className="mt-2 text-3xl font-semibold">{value}</p><p className={"mt-1 " + muted}>{note}</p></div><span className={"rounded-xl p-2.5 " + colors[tone]}><Icon className="h-5 w-5"/></span></div></div>;
}

function Table({ headers, children, empty = "No records yet." }) {
  const hasRows = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return <div className="overflow-x-auto rounded-xl border border-white/10"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-white/[0.035] text-xs uppercase text-slate-500"><tr>{headers.map((header) => <th key={header} className="px-3 py-3 font-semibold">{header}</th>)}</tr></thead><tbody className="divide-y divide-white/5">{hasRows ? children : <tr><td colSpan={headers.length} className="px-3 py-8 text-center text-sm text-slate-500">{empty}</td></tr>}</tbody></table></div>;
}

function Cell({ children }) {
  return <td className="px-3 py-3 align-middle">{children}</td>;
}

function SectionTitle({ title, description, children }) {
  return <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{title}</h2><p className="mt-1 max-w-3xl text-sm text-slate-400">{description}</p></div>{children}</div>;
}

const statusTone = (status) => {
  if (["paid", "verified", "final", "completed", "discharged", "available", "approved", "reported"].includes(status)) return "green";
  if (["rejected", "critical", "cancelled", "out_of_service", "void"].includes(status)) return "red";
  if (["in_progress", "processing", "under_review", "occupied", "partially_paid", "draft", "ordered", "report_pending"].includes(status)) return "amber";
  return "slate";
};

export default function HospitalOperations() {
  const [searchParams] = useSearchParams();
  const [orgId, setOrgId] = useState(searchParams.get("org") || "");
  const [orgDraft, setOrgDraft] = useState(searchParams.get("org") || "");
  const [staff, setStaff] = useState(null);
  const [caps, setCaps] = useState({});
  const [metrics, setMetrics] = useState({});
  const [data, setData] = useState(emptyData);
  const [tab, setTab] = useState("command");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [facility, setFacility] = useState({ name: "", facility_code: "", facility_type: "hospital", address: "" });
  const [ward, setWard] = useState({ facility_id: "", ward_code: "", name: "", ward_type: "general", floor: "" });
  const [bed, setBed] = useState({ ward_id: "", bed_code: "", bed_type: "general" });
  const [encounter, setEncounter] = useState({ patient_record_id: "", encounter_type: "outpatient", department: "", chief_complaint: "", provider_name: "" });
  const [admission, setAdmission] = useState({ patient_record_id: "", encounter_id: "", ward_id: "", bed_id: "", admission_reason: "" });
  const [dischargeNotes, setDischargeNotes] = useState({});
  const [transferBedIds, setTransferBedIds] = useState({});
  const [note, setNote] = useState({ patient_record_id: "", encounter_id: "", note_type: "consultation", title: "", subjective: "", objective: "", assessment: "", plan: "" });
  const [labOrder, setLabOrder] = useState({ patient_record_id: "", encounter_id: "", test_name: "", test_code: "", specimen_type: "", priority: "routine", clinical_indication: "" });
  const [labSpecimen, setLabSpecimen] = useState({ lab_order_id: "", specimen_type: "", collection_site: "" });
  const [labResult, setLabResult] = useState({ lab_order_id: "", specimen_id: "", analyte: "", value: "", numeric_value: "", unit: "", reference_range: "", abnormal_flag: "unknown", method: "", comments: "" });
  const [radiologyOrder, setRadiologyOrder] = useState({ patient_record_id: "", encounter_id: "", modality: "XR", body_site: "", clinical_indication: "", priority: "routine" });
  const [radiologyReport, setRadiologyReport] = useState({ radiology_order_id: "", findings: "", impression: "", comparison: "", report_text: "" });
  const [stockItem, setStockItem] = useState({ sku: "", name: "", generic_name: "", strength: "", dosage_form: "", batch_number: "", expiry_date: "", unit_of_measure: "unit", reorder_level: "10", unit_cost: "0", selling_price: "0" });
  const [stockMovement, setStockMovement] = useState({ stock_item_id: "", movement_type: "receive", quantity: "1", medication_order_id: "", patient_record_id: "", reference_number: "", notes: "" });
  const [invoiceForm, setInvoiceForm] = useState({ patient_record_id: "", encounter_id: "", description: "", quantity: "1", unit_price: "", discount_amount: "0", tax_rate: "0", due_date: "", notes: "" });
  const [paymentForm, setPaymentForm] = useState({ invoice_id: "", amount: "", payment_method: "upi", transaction_reference: "" });
  const [claimForm, setClaimForm] = useState({ invoice_id: "", insurer_name: "", policy_number: "", preauthorization_reference: "", claimed_amount: "" });

  const invoke = useCallback(async (action, fields = {}) => {
    const result = await base44.functions.invoke("HospitalOperations", { action, organization_id: orgId, ...fields });
    const body = result?.data?.result || result?.data || result;
    if (result?.status >= 400 || body?.error) throw new Error(body?.error || "Hospital operations request failed.");
    return body;
  }, [orgId]);

  const refresh = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError("");
    try {
      const result = await invoke("dashboard");
      setData({ ...emptyData, ...(result.data || {}) });
      setStaff(result.staff || null);
      setCaps(result.capabilities || {});
      setMetrics(result.metrics || {});
    } catch (e) {
      setError(e.message || "Could not load the hospital operations workspace.");
    } finally {
      setLoading(false);
    }
  }, [orgId, invoke]);

  useEffect(() => {
    if (orgId) refresh();
  }, [orgId, refresh]);

  const run = async (action, fields, success) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await invoke(action, fields);
      setMessage(success);
      await refresh();
      return result;
    } catch (e) {
      setError(e.message || "Action failed.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const patientOptions = data.patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} · {p.patient_name}</option>);
  const activeEncounters = data.encounters.filter((x) => !["completed", "cancelled"].includes(x.status));
  const availableBeds = data.beds.filter((x) => x.status === "available" && !x.current_admission_id && (!admission.ward_id || x.ward_id === admission.ward_id));
  const specimensByOrder = data.lab_specimens.filter((x) => !labResult.lab_order_id || x.lab_order_id === labResult.lab_order_id);
  const openAdmissions = data.admissions.filter((x) => ["admitted", "transferred"].includes(x.status));
  const activeInvoices = data.invoices.filter((x) => !["paid", "void"].includes(x.status));
  const lowStockItems = data.stock_items.filter((x) => x.status === "active" && Number(x.on_hand_quantity || 0) <= Number(x.reorder_level || 0));

  const navigation = [
    ["command", "Command centre", Activity, true],
    ["encounters", "OPD / IPD", CalendarDays, caps.register_encounters || caps.manage_admissions],
    ["beds", "Beds & admissions", BedDouble, caps.manage_beds || caps.manage_admissions],
    ["notes", "Clinical notes", Stethoscope, caps.write_clinical_notes],
    ["labs", "Laboratory", FlaskConical, caps.manage_lab || caps.verify_lab || caps.clinical_orders],
    ["radiology", "Radiology", ScanLine, caps.manage_radiology || caps.clinical_orders],
    ["pharmacy", "Inventory", Pill, caps.inventory],
    ["billing", "Billing & claims", CreditCard, caps.billing]
  ];

  const facilityView = <div className="space-y-4">
    {caps.configure_facilities && <form className={panel + " space-y-3"} onSubmit={(e) => {
      e.preventDefault();
      run("facility_create", facility, "Facility created.");
      setFacility({ name: "", facility_code: "", facility_type: "hospital", address: "" });
    }}>
      <SectionTitle title="Add facility" description="Create a hospital campus, clinic or diagnostic centre within the organization."/>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Facility name"><input required className={input} value={facility.name} onChange={(e) => setFacility({ ...facility, name: e.target.value })}/></Field>
        <Field label="Code"><input className={input} value={facility.facility_code} onChange={(e) => setFacility({ ...facility, facility_code: e.target.value })}/></Field>
        <Field label="Type"><select className={input} value={facility.facility_type} onChange={(e) => setFacility({ ...facility, facility_type: e.target.value })}><option value="hospital">Hospital</option><option value="clinic">Clinic</option><option value="diagnostic_center">Diagnostic centre</option><option value="day_care">Day care</option><option value="other">Other</option></select></Field>
        <Field label="Address"><input className={input} value={facility.address} onChange={(e) => setFacility({ ...facility, address: e.target.value })}/></Field>
      </div>
      <button className={button} disabled={busy}>Create facility</button>
    </form>}
    <section className={panel + " space-y-3"}>
      <SectionTitle title="Facilities" description="Facility records are organization-scoped."/>
      <Table headers={["Facility", "Code", "Type", "Address", "Status"]}>{data.facilities.map((x) => <tr key={x.id}><Cell>{x.name}</Cell><Cell>{x.facility_code || "—"}</Cell><Cell>{x.facility_type}</Cell><Cell>{x.address || "—"}</Cell><Cell><Badge tone={statusTone(x.status)}>{x.status}</Badge></Cell></tr>)}</Table>
    </section>
  </div>;

  const wardBedView = <div className="space-y-4">
    <div className="grid gap-4 xl:grid-cols-2">
      {caps.manage_beds && <form className={panel + " space-y-3"} onSubmit={(e) => {
        e.preventDefault();
        run("ward_create", ward, "Ward created.");
        setWard({ facility_id: "", ward_code: "", name: "", ward_type: "general", floor: "" });
      }}>
        <SectionTitle title="Create ward" description="Set up general, ICU, emergency and specialty ward structures."/>
        <Field label="Facility"><select required className={input} value={ward.facility_id} onChange={(e) => setWard({ ...ward, facility_id: e.target.value })}><option value="">Select facility</option>{data.facilities.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Ward code"><input required className={input} value={ward.ward_code} onChange={(e) => setWard({ ...ward, ward_code: e.target.value })}/></Field><Field label="Ward name"><input required className={input} value={ward.name} onChange={(e) => setWard({ ...ward, name: e.target.value })}/></Field></div>
        <div className="grid grid-cols-2 gap-3"><Field label="Ward type"><select className={input} value={ward.ward_type} onChange={(e) => setWard({ ...ward, ward_type: e.target.value })}>{["general","icu","emergency","maternity","pediatric","isolation","other"].map((x) => <option key={x}>{x}</option>)}</select></Field><Field label="Floor"><input className={input} value={ward.floor} onChange={(e) => setWard({ ...ward, floor: e.target.value })}/></Field></div>
        <button className={button} disabled={busy}>Create ward</button>
      </form>}
      {caps.manage_beds && <form className={panel + " space-y-3"} onSubmit={(e) => {
        e.preventDefault();
        run("bed_create", bed, "Bed created as available.");
        setBed({ ward_id: "", bed_code: "", bed_type: "general" });
      }}>
        <SectionTitle title="Register bed" description="Beds can only become occupied through the admission workflow."/>
        <Field label="Ward"><select required className={input} value={bed.ward_id} onChange={(e) => setBed({ ...bed, ward_id: e.target.value })}><option value="">Select ward</option>{data.wards.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.ward_code}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Bed code"><input required className={input} value={bed.bed_code} onChange={(e) => setBed({ ...bed, bed_code: e.target.value })}/></Field><Field label="Bed type"><select className={input} value={bed.bed_type} onChange={(e) => setBed({ ...bed, bed_type: e.target.value })}>{["general","icu","isolation","maternity","pediatric","other"].map((x) => <option key={x}>{x}</option>)}</select></Field></div>
        <button className={button} disabled={busy}>Register bed</button>
      </form>}
    </div>
    <section className={panel + " space-y-3"}>
      <SectionTitle title="Bed board" description="Live bed status from the latest 250 registered beds. Occupancy is controlled by admit, transfer and discharge actions."/>
      <Table headers={["Bed", "Ward", "Facility", "Type", "Status", "Action"]}>{data.beds.map((x) => <tr key={x.id}><Cell>{x.bed_code}</Cell><Cell>{data.wards.find((w) => w.id === x.ward_id)?.name || "—"}</Cell><Cell>{data.facilities.find((f) => f.id === x.facility_id)?.name || "—"}</Cell><Cell>{x.bed_type}</Cell><Cell><Badge tone={statusTone(x.status)}>{x.status}</Badge></Cell><Cell>{caps.manage_beds && !x.current_admission_id ? <select className={input} value={x.status} onChange={(e) => run("bed_status_update", { bed_id: x.id, status: e.target.value }, "Bed status updated.")}><option value="available">Available</option><option value="cleaning">Cleaning</option><option value="out_of_service">Out of service</option></select> : "Managed by admission"}</Cell></tr>)}</Table>
    </section>
    {caps.manage_admissions && <div className="grid gap-4 xl:grid-cols-2">
      <form className={panel + " space-y-3"} onSubmit={(e) => {
        e.preventDefault();
        run("admit_patient", admission, "Patient admitted and bed allocated.");
        setAdmission({ patient_record_id: "", encounter_id: "", ward_id: "", bed_id: "", admission_reason: "" });
      }}>
        <SectionTitle title="Admit patient" description="Only open encounters can be admitted. A bed must be available and unassigned."/>
        <Field label="Patient"><select required className={input} value={admission.patient_record_id} onChange={(e) => setAdmission({ ...admission, patient_record_id: e.target.value, encounter_id: "" })}><option value="">Select patient</option>{patientOptions}</select></Field>
        <Field label="Open encounter"><select required className={input} value={admission.encounter_id} onChange={(e) => setAdmission({ ...admission, encounter_id: e.target.value })}><option value="">Select encounter</option>{activeEncounters.filter((x) => x.patient_record_id === admission.patient_record_id).map((x) => <option key={x.id} value={x.id}>{x.encounter_number} · {x.encounter_type}</option>)}</select></Field>
        <Field label="Ward"><select required className={input} value={admission.ward_id} onChange={(e) => setAdmission({ ...admission, ward_id: e.target.value, bed_id: "" })}><option value="">Select ward</option>{data.wards.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <Field label="Available bed"><select required className={input} value={admission.bed_id} onChange={(e) => setAdmission({ ...admission, bed_id: e.target.value })}><option value="">Select bed</option>{availableBeds.map((x) => <option key={x.id} value={x.id}>{x.bed_code} · {x.bed_type}</option>)}</select></Field>
        <Field label="Admission reason"><textarea className={input} rows="2" value={admission.admission_reason} onChange={(e) => setAdmission({ ...admission, admission_reason: e.target.value })}/></Field>
        <button className={button} disabled={busy}>Admit patient</button>
      </form>
      <section className={panel + " space-y-3"}>
        <SectionTitle title="Active admissions" description="Transfer a patient to another available bed or discharge them through the controlled workflow."/>
        <Table headers={["Admission", "Patient", "Ward / bed", "Status", "Action"]}>{openAdmissions.map((x) => <tr key={x.id}><Cell>{x.admission_number}</Cell><Cell>{data.patients.find((p) => p.id === x.patient_record_id)?.patient_name || "Patient"}</Cell><Cell>{data.wards.find((w) => w.id === x.ward_id)?.name || "—"} / {data.beds.find((b) => b.id === x.bed_id)?.bed_code || "—"}</Cell><Cell><Badge tone={statusTone(x.status)}>{x.status}</Badge></Cell><Cell><div className="flex min-w-[190px] flex-col gap-2"><select className={input} value={transferBedIds[x.id] || ""} onChange={(e) => setTransferBedIds((old) => ({ ...old, [x.id]: e.target.value }))}><option value="">Choose destination bed</option>{data.beds.filter((b) => b.status === "available" && !b.current_admission_id).map((b) => <option key={b.id} value={b.id}>{data.wards.find((w) => w.id === b.ward_id)?.name || "Ward"} · {b.bed_code}</option>)}</select><button className={outline} disabled={busy || !transferBedIds[x.id]} onClick={() => { const target = data.beds.find((b) => b.id === transferBedIds[x.id]); if (!target) return; run("transfer_patient", { admission_id: x.id, ward_id: target.ward_id, bed_id: target.id }, "Patient transferred. Previous bed moved to cleaning."); }}><ArrowLeftRight className="h-3.5 w-3.5"/>Transfer</button><button className={outline} disabled={busy} onClick={() => run("discharge_patient", { admission_id: x.id, discharge_note: dischargeNotes[x.id] || "" }, "Patient discharged. Bed moved to cleaning.")}>Discharge</button><textarea rows="1" className={input} placeholder="Discharge note" value={dischargeNotes[x.id] || ""} onChange={(e) => setDischargeNotes((old) => ({ ...old, [x.id]: e.target.value }))}/></div></Cell></tr>)}</Table>
      </section>
    </div>}
  </div>;

  const encounterView = <div className="space-y-4">
    {caps.register_encounters && <form className={panel + " space-y-3"} onSubmit={(e) => {
      e.preventDefault();
      run("encounter_create", encounter, "Patient checked in and encounter created.");
      setEncounter({ patient_record_id: "", encounter_type: "outpatient", department: "", chief_complaint: "", provider_name: "" });
    }}>
      <SectionTitle title="OPD / emergency registration" description="Register an arrival against an existing patient record. Inpatient admissions are created from the Beds & admissions tab."/>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Field label="Patient"><select required className={input} value={encounter.patient_record_id} onChange={(e) => setEncounter({ ...encounter, patient_record_id: e.target.value })}><option value="">Select patient</option>{patientOptions}</select></Field>
        <Field label="Encounter type"><select className={input} value={encounter.encounter_type} onChange={(e) => setEncounter({ ...encounter, encounter_type: e.target.value })}><option value="outpatient">OPD</option><option value="emergency">Emergency</option><option value="inpatient">Inpatient</option></select></Field>
        <Field label="Department"><input className={input} value={encounter.department} onChange={(e) => setEncounter({ ...encounter, department: e.target.value })}/></Field>
        <Field label="Provider name"><input className={input} value={encounter.provider_name} onChange={(e) => setEncounter({ ...encounter, provider_name: e.target.value })}/></Field>
        <Field label="Chief complaint"><input className={input} value={encounter.chief_complaint} onChange={(e) => setEncounter({ ...encounter, chief_complaint: e.target.value })}/></Field>
      </div>
      <button className={button} disabled={busy}>Check in patient</button>
    </form>}
    <section className={panel + " space-y-3"}>
      <SectionTitle title="Encounter queue" description="Recent OPD, inpatient and emergency encounters. Closing an encounter is a controlled action."/>
      <Table headers={["Encounter", "Patient", "Type", "Department", "Complaint", "Status", "Action"]}>{data.encounters.map((x) => <tr key={x.id}><Cell>{x.encounter_number}</Cell><Cell>{data.patients.find((p) => p.id === x.patient_record_id)?.patient_name || "Patient"}</Cell><Cell>{x.encounter_type}</Cell><Cell>{x.department || "—"}</Cell><Cell>{x.chief_complaint || "—"}</Cell><Cell><Badge tone={statusTone(x.status)}>{x.status}</Badge></Cell><Cell>{caps.register_encounters && !["completed","cancelled"].includes(x.status) ? <div className="flex flex-wrap gap-1"><button className={outline} disabled={busy} onClick={() => run("encounter_status_update", { encounter_id: x.id, status: "waiting" }, "Encounter moved to waiting.")}>Waiting</button>{caps.manage_consultation && <button className={outline} disabled={busy} onClick={() => run("encounter_status_update", { encounter_id: x.id, status: "in_consultation" }, "Consultation started.")}>Consult</button>}</div> : "—"}</Cell></tr>)}</Table>
    </section>
  </div>;

  const notesView = <div className="space-y-4">
    {caps.write_clinical_notes && <form className={panel + " space-y-3"} onSubmit={(e) => {
      e.preventDefault();
      run("clinical_note_create", note, "Clinical note saved as a draft. Sign it after review.");
      setNote({ patient_record_id: "", encounter_id: "", note_type: "consultation", title: "", subjective: "", objective: "", assessment: "", plan: "" });
    }}>
      <SectionTitle title="Clinical documentation" description="Create a structured SOAP-style note. Signed notes are immutable; use a linked amendment for corrections."/>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Patient"><select required className={input} value={note.patient_record_id} onChange={(e) => setNote({ ...note, patient_record_id: e.target.value, encounter_id: "" })}><option value="">Select patient</option>{patientOptions}</select></Field>
        <Field label="Encounter"><select required className={input} value={note.encounter_id} onChange={(e) => setNote({ ...note, encounter_id: e.target.value })}><option value="">Select encounter</option>{activeEncounters.filter((x) => x.patient_record_id === note.patient_record_id).map((x) => <option key={x.id} value={x.id}>{x.encounter_number} · {x.encounter_type}</option>)}</select></Field>
        <Field label="Note type"><select className={input} value={note.note_type} onChange={(e) => setNote({ ...note, note_type: e.target.value })}>{(staff?.role === "nurse" ? ["nursing"] : ["consultation","progress","nursing","discharge","procedure","other"]).map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Title"><input className={input} value={note.title} onChange={(e) => setNote({ ...note, title: e.target.value })}/></Field>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Subjective"><textarea rows="3" className={input} value={note.subjective} onChange={(e) => setNote({ ...note, subjective: e.target.value })}/></Field>
        <Field label="Objective"><textarea rows="3" className={input} value={note.objective} onChange={(e) => setNote({ ...note, objective: e.target.value })}/></Field>
        <Field label="Assessment"><textarea rows="3" className={input} value={note.assessment} onChange={(e) => setNote({ ...note, assessment: e.target.value })}/></Field>
        <Field label="Plan"><textarea rows="3" className={input} value={note.plan} onChange={(e) => setNote({ ...note, plan: e.target.value })}/></Field>
      </div>
      <button className={button} disabled={busy}>Save draft note</button>
    </form>}
    <section className={panel + " space-y-3"}>
      <SectionTitle title="Clinical notes" description="Only the author can sign their own draft. Signed notes cannot be edited in place."/>
      <Table headers={["Created", "Patient", "Encounter", "Type", "Author", "Status", "Action"]}>{data.clinical_notes.map((x) => <tr key={x.id}><Cell>{x.created_date ? new Date(x.created_date).toLocaleString() : "—"}</Cell><Cell>{data.patients.find((p) => p.id === x.patient_record_id)?.patient_name || "Patient"}</Cell><Cell>{data.encounters.find((e) => e.id === x.encounter_id)?.encounter_number || "—"}</Cell><Cell>{x.note_type}</Cell><Cell>{x.author_user_id === staff?.user_id ? "You" : "Clinical staff"}</Cell><Cell><Badge tone={statusTone(x.status)}>{x.status}</Badge></Cell><Cell>{x.status === "draft" && caps.write_clinical_notes ? <button className={outline} disabled={busy} onClick={() => run("clinical_note_sign", { note_id: x.id }, "Clinical note signed and locked.")}>Sign note</button> : "—"}</Cell></tr>)}</Table>
    </section>
  </div>;

  const labsView = <div className="space-y-4">
    {caps.clinical_orders && <form className={panel + " space-y-3"} onSubmit={(e) => {
      e.preventDefault();
      run("lab_order_create", labOrder, "Lab order created.");
      setLabOrder({ patient_record_id: "", encounter_id: "", test_name: "", test_code: "", specimen_type: "", priority: "routine", clinical_indication: "" });
    }}>
      <SectionTitle title="Order laboratory test" description="A clinician must link each lab order to an open patient encounter."/>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Field label="Patient"><select required className={input} value={labOrder.patient_record_id} onChange={(e) => setLabOrder({ ...labOrder, patient_record_id: e.target.value, encounter_id: "" })}><option value="">Select patient</option>{patientOptions}</select></Field>
        <Field label="Encounter"><select required className={input} value={labOrder.encounter_id} onChange={(e) => setLabOrder({ ...labOrder, encounter_id: e.target.value })}><option value="">Select encounter</option>{activeEncounters.filter((x) => x.patient_record_id === labOrder.patient_record_id).map((x) => <option key={x.id} value={x.id}>{x.encounter_number}</option>)}</select></Field>
        <Field label="Test name"><input required className={input} value={labOrder.test_name} onChange={(e) => setLabOrder({ ...labOrder, test_name: e.target.value })}/></Field>
        <Field label="LOINC / local code"><input className={input} value={labOrder.test_code} onChange={(e) => setLabOrder({ ...labOrder, test_code: e.target.value })}/></Field>
        <Field label="Specimen type"><input className={input} value={labOrder.specimen_type} onChange={(e) => setLabOrder({ ...labOrder, specimen_type: e.target.value })}/></Field>
        <Field label="Priority"><select className={input} value={labOrder.priority} onChange={(e) => setLabOrder({ ...labOrder, priority: e.target.value })}><option value="routine">Routine</option><option value="urgent">Urgent</option><option value="stat">STAT</option></select></Field>
      </div>
      <Field label="Clinical indication"><textarea rows="2" className={input} value={labOrder.clinical_indication} onChange={(e) => setLabOrder({ ...labOrder, clinical_indication: e.target.value })}/></Field>
      <button className={button} disabled={busy}>Create lab order</button>
    </form>}
    {caps.manage_lab && <div className="grid gap-4 xl:grid-cols-2">
      <form className={panel + " space-y-3"} onSubmit={(e) => {
        e.preventDefault();
        run("lab_specimen_collect", labSpecimen, "Specimen barcode generated.");
        setLabSpecimen({ lab_order_id: "", specimen_type: "", collection_site: "" });
      }}>
        <SectionTitle title="Collect specimen" description="Generate a unique specimen barcode against an ordered test."/>
        <Field label="Lab order"><select required className={input} value={labSpecimen.lab_order_id} onChange={(e) => setLabSpecimen({ ...labSpecimen, lab_order_id: e.target.value })}><option value="">Select order</option>{data.lab_orders.filter((x) => !["cancelled","completed"].includes(x.status)).map((x) => <option key={x.id} value={x.id}>{x.order_number} · {x.test_name}</option>)}</select></Field>
        <Field label="Specimen type"><input className={input} value={labSpecimen.specimen_type} onChange={(e) => setLabSpecimen({ ...labSpecimen, specimen_type: e.target.value })}/></Field>
        <Field label="Collection site"><input className={input} value={labSpecimen.collection_site} onChange={(e) => setLabSpecimen({ ...labSpecimen, collection_site: e.target.value })}/></Field>
        <button className={button} disabled={busy}>Create barcode</button>
      </form>
      <form className={panel + " space-y-3"} onSubmit={(e) => {
        e.preventDefault();
        run("lab_result_enter", { ...labResult, numeric_value: labResult.numeric_value === "" ? null : Number(labResult.numeric_value) }, "Lab result saved as a draft for verification.");
        setLabResult({ lab_order_id: "", specimen_id: "", analyte: "", value: "", numeric_value: "", unit: "", reference_range: "", abnormal_flag: "unknown", method: "", comments: "" });
      }}>
        <SectionTitle title="Enter laboratory result" description="Results remain draft until a qualified reviewer verifies them."/>
        <Field label="Lab order"><select required className={input} value={labResult.lab_order_id} onChange={(e) => setLabResult({ ...labResult, lab_order_id: e.target.value, specimen_id: "" })}><option value="">Select order</option>{data.lab_orders.map((x) => <option key={x.id} value={x.id}>{x.order_number} · {x.test_name}</option>)}</select></Field>
        <Field label="Specimen"><select required className={input} value={labResult.specimen_id} onChange={(e) => setLabResult({ ...labResult, specimen_id: e.target.value })}><option value="">Select specimen</option>{specimensByOrder.filter((x) => ["received","processing"].includes(x.status)).map((x) => <option key={x.id} value={x.id}>{x.barcode} · {x.status}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Analyte"><input required className={input} value={labResult.analyte} onChange={(e) => setLabResult({ ...labResult, analyte: e.target.value })}/></Field><Field label="Result value"><input className={input} value={labResult.value} onChange={(e) => setLabResult({ ...labResult, value: e.target.value })}/></Field></div>
        <div className="grid grid-cols-2 gap-3"><Field label="Numeric value (optional)"><input type="number" step="any" className={input} value={labResult.numeric_value} onChange={(e) => setLabResult({ ...labResult, numeric_value: e.target.value })}/></Field><Field label="Unit"><input className={input} value={labResult.unit} onChange={(e) => setLabResult({ ...labResult, unit: e.target.value })}/></Field></div>
        <div className="grid grid-cols-2 gap-3"><Field label="Reference range"><input className={input} value={labResult.reference_range} onChange={(e) => setLabResult({ ...labResult, reference_range: e.target.value })}/></Field><Field label="Flag"><select className={input} value={labResult.abnormal_flag} onChange={(e) => setLabResult({ ...labResult, abnormal_flag: e.target.value })}>{["none","low","high","critical","unknown"].map((x) => <option key={x}>{x}</option>)}</select></Field></div>
        <Field label="Comments"><textarea rows="2" className={input} value={labResult.comments} onChange={(e) => setLabResult({ ...labResult, comments: e.target.value })}/></Field>
        <button className={button} disabled={busy || !labResult.specimen_id}>Save lab result</button>
      </form>
    </div>}
    <section className={panel + " space-y-3"}>
      <SectionTitle title="Laboratory worklist" description="Specimen tracking and verification status; actual analyzer interfaces and reference-range governance require LIS integration."/>
      <Table headers={["Order", "Patient", "Test", "Priority", "Status", "Specimen / action"]}>{data.lab_orders.map((x) => {
        const specimen = data.lab_specimens.find((s) => s.lab_order_id === x.id);
        const result = data.lab_results.find((r) => r.lab_order_id === x.id);
        return <tr key={x.id}><Cell>{x.order_number}</Cell><Cell>{data.patients.find((p) => p.id === x.patient_record_id)?.patient_name || "Patient"}</Cell><Cell>{x.test_name}</Cell><Cell><Badge tone={x.priority === "stat" ? "red" : x.priority === "urgent" ? "amber" : "slate"}>{x.priority}</Badge></Cell><Cell><Badge tone={statusTone(x.status)}>{x.status}</Badge></Cell><Cell>{specimen ? <div><p className="font-mono text-xs">{specimen.barcode}</p><Badge tone={statusTone(specimen.status)}>{specimen.status}</Badge>{caps.manage_lab && specimen.status === "collected" && <button className={outline + " mt-2"} disabled={busy} onClick={() => run("lab_specimen_receive", { specimen_id: specimen.id, status: "received" }, "Specimen received.")}>Receive</button>}{caps.manage_lab && specimen.status === "collected" && <button className={outline + " mt-2 ml-1"} disabled={busy} onClick={() => { const reason = window.prompt("Reason for specimen rejection:"); if (reason?.trim()) run("lab_specimen_receive", { specimen_id: specimen.id, status: "rejected", rejection_reason: reason }, "Specimen rejected with reason."); }}>Reject</button>}</div> : "Awaiting collection"}{result && <p className="mt-1 text-xs text-slate-400">{result.analyte}: {result.value || result.numeric_value} {result.unit} · {result.status}</p>}</Cell></tr>;
      })}</Table>
      <Table headers={["Analyte", "Patient", "Value", "Range", "Flag", "Status", "Action"]}>{data.lab_results.map((x) => <tr key={x.id}><Cell>{x.analyte}</Cell><Cell>{data.patients.find((p) => p.id === x.patient_record_id)?.patient_name || "Patient"}</Cell><Cell>{x.value || x.numeric_value} {x.unit}</Cell><Cell>{x.reference_range || "—"}</Cell><Cell><Badge tone={x.abnormal_flag === "critical" ? "red" : x.abnormal_flag === "high" || x.abnormal_flag === "low" ? "amber" : "slate"}>{x.abnormal_flag}</Badge></Cell><Cell><Badge tone={statusTone(x.status)}>{x.status}</Badge></Cell><Cell>{caps.verify_lab && x.status === "draft" ? <button className={outline} disabled={busy} onClick={() => run("lab_result_verify", { lab_result_id: x.id }, "Lab result verified.")}>Verify</button> : "—"}</Cell></tr>)}</Table>
    </section>
  </div>;

  const radiologyView = <div className="space-y-4">
    {caps.clinical_orders && <form className={panel + " space-y-3"} onSubmit={(e) => {
      e.preventDefault();
      run("radiology_order_create", radiologyOrder, "Radiology order created.");
      setRadiologyOrder({ patient_record_id: "", encounter_id: "", modality: "XR", body_site: "", clinical_indication: "", priority: "routine" });
    }}>
      <SectionTitle title="Order imaging" description="Clinician orders are linked to a patient encounter and include the clinical indication."/>
      <div className="grid gap-3 md:grid-cols-3"><Field label="Patient"><select required className={input} value={radiologyOrder.patient_record_id} onChange={(e) => setRadiologyOrder({ ...radiologyOrder, patient_record_id: e.target.value, encounter_id: "" })}><option value="">Select patient</option>{patientOptions}</select></Field><Field label="Encounter"><select required className={input} value={radiologyOrder.encounter_id} onChange={(e) => setRadiologyOrder({ ...radiologyOrder, encounter_id: e.target.value })}><option value="">Select encounter</option>{activeEncounters.filter((x) => x.patient_record_id === radiologyOrder.patient_record_id).map((x) => <option key={x.id} value={x.id}>{x.encounter_number}</option>)}</select></Field><Field label="Modality"><select className={input} value={radiologyOrder.modality} onChange={(e) => setRadiologyOrder({ ...radiologyOrder, modality: e.target.value })}>{["XR","CT","MR","US","DX","MG","other"].map((x) => <option key={x}>{x}</option>)}</select></Field></div>
      <div className="grid gap-3 md:grid-cols-2"><Field label="Body site"><input className={input} value={radiologyOrder.body_site} onChange={(e) => setRadiologyOrder({ ...radiologyOrder, body_site: e.target.value })}/></Field><Field label="Priority"><select className={input} value={radiologyOrder.priority} onChange={(e) => setRadiologyOrder({ ...radiologyOrder, priority: e.target.value })}><option value="routine">Routine</option><option value="urgent">Urgent</option><option value="stat">STAT</option></select></Field></div>
      <Field label="Clinical indication"><textarea required rows="2" className={input} value={radiologyOrder.clinical_indication} onChange={(e) => setRadiologyOrder({ ...radiologyOrder, clinical_indication: e.target.value })}/></Field>
      <button className={button} disabled={busy}>Create imaging order</button>
    </form>}
    {caps.manage_radiology && <form className={panel + " space-y-3"} onSubmit={(e) => {
      e.preventDefault();
      run("radiology_report_draft", radiologyReport, "Radiology report draft saved.");
      setRadiologyReport({ radiology_order_id: "", findings: "", impression: "", comparison: "", report_text: "" });
    }}>
      <SectionTitle title="Radiologist reporting" description="Draft findings and impression; only the radiologist author can finalize the report."/>
      <Field label="Radiology order"><select required className={input} value={radiologyReport.radiology_order_id} onChange={(e) => setRadiologyReport({ ...radiologyReport, radiology_order_id: e.target.value })}><option value="">Select order</option>{data.radiology_orders.filter((x) => !["reported","cancelled"].includes(x.status)).map((x) => <option key={x.id} value={x.id}>{x.order_number} · {x.modality} · {x.body_site}</option>)}</select></Field>
      <div className="grid gap-3 md:grid-cols-2"><Field label="Findings"><textarea rows="4" className={input} value={radiologyReport.findings} onChange={(e) => setRadiologyReport({ ...radiologyReport, findings: e.target.value })}/></Field><Field label="Impression"><textarea rows="4" className={input} value={radiologyReport.impression} onChange={(e) => setRadiologyReport({ ...radiologyReport, impression: e.target.value })}/></Field></div>
      <Field label="Comparison / context"><textarea rows="2" className={input} value={radiologyReport.comparison} onChange={(e) => setRadiologyReport({ ...radiologyReport, comparison: e.target.value })}/></Field>
      <button className={button} disabled={busy}>Save report draft</button>
    </form>}
    <section className={panel + " space-y-3"}>
      <SectionTitle title="Radiology worklist" description="This stores orders and reports. DICOM image retrieval and an actual diagnostic viewer still require PACS credentials and a validated DICOMweb viewer."/>
      <Table headers={["Order", "Patient", "Modality", "Site", "Priority", "Status", "Report"]}>{data.radiology_orders.map((x) => {
        const report = data.radiology_reports.find((r) => r.radiology_order_id === x.id);
        return <tr key={x.id}><Cell>{x.order_number}</Cell><Cell>{data.patients.find((p) => p.id === x.patient_record_id)?.patient_name || "Patient"}</Cell><Cell>{x.modality}</Cell><Cell>{x.body_site || "—"}</Cell><Cell>{x.priority}</Cell><Cell><Badge tone={statusTone(x.status)}>{x.status}</Badge></Cell><Cell>{report ? <div><Badge tone={statusTone(report.status)}>{report.status}</Badge>{caps.manage_radiology && report.status === "draft" && <button className={outline + " mt-2"} disabled={busy} onClick={() => run("radiology_report_finalize", { report_id: report.id }, "Radiology report finalized and signed.")}>Finalize</button>}</div> : "Awaiting report"}</Cell></tr>;
      })}</Table>
    </section>
  </div>;

  const pharmacyView = <div className="space-y-4">
    {caps.inventory && <div className="grid gap-4 xl:grid-cols-2">
      <form className={panel + " space-y-3"} onSubmit={(e) => {
        e.preventDefault();
        run("stock_item_create", stockItem, "Stock item created with zero opening quantity. Record a receipt to increase stock.");
        setStockItem({ sku: "", name: "", generic_name: "", strength: "", dosage_form: "", batch_number: "", expiry_date: "", unit_of_measure: "unit", reorder_level: "10", unit_cost: "0", selling_price: "0" });
      }}>
        <SectionTitle title="Create inventory item" description="Create a medicine or supply item, then record a receipt movement to set stock on hand."/>
        <div className="grid grid-cols-2 gap-3"><Field label="SKU"><input required className={input} value={stockItem.sku} onChange={(e) => setStockItem({ ...stockItem, sku: e.target.value })}/></Field><Field label="Item name"><input required className={input} value={stockItem.name} onChange={(e) => setStockItem({ ...stockItem, name: e.target.value })}/></Field><Field label="Generic name"><input className={input} value={stockItem.generic_name} onChange={(e) => setStockItem({ ...stockItem, generic_name: e.target.value })}/></Field><Field label="Strength"><input className={input} value={stockItem.strength} onChange={(e) => setStockItem({ ...stockItem, strength: e.target.value })}/></Field><Field label="Dosage form"><input className={input} value={stockItem.dosage_form} onChange={(e) => setStockItem({ ...stockItem, dosage_form: e.target.value })}/></Field><Field label="Batch"><input className={input} value={stockItem.batch_number} onChange={(e) => setStockItem({ ...stockItem, batch_number: e.target.value })}/></Field><Field label="Expiry"><input type="date" className={input} value={stockItem.expiry_date} onChange={(e) => setStockItem({ ...stockItem, expiry_date: e.target.value })}/></Field><Field label="Reorder level"><input type="number" min="0" className={input} value={stockItem.reorder_level} onChange={(e) => setStockItem({ ...stockItem, reorder_level: e.target.value })}/></Field><Field label="Unit cost (INR)"><input type="number" min="0" step="0.01" className={input} value={stockItem.unit_cost} onChange={(e) => setStockItem({ ...stockItem, unit_cost: e.target.value })}/></Field><Field label="Selling price (INR)"><input type="number" min="0" step="0.01" className={input} value={stockItem.selling_price} onChange={(e) => setStockItem({ ...stockItem, selling_price: e.target.value })}/></Field></div>
        <button className={button} disabled={busy}>Create inventory item</button>
      </form>
      <form className={panel + " space-y-3"} onSubmit={(e) => {
        e.preventDefault();
        run("stock_movement_record", {
          ...stockMovement,
          quantity: Number(stockMovement.quantity),
          patient_record_id: data.medication_orders.find((x) => x.id === stockMovement.medication_order_id)?.patient_record_id || ""
        }, "Stock movement recorded.");
        setStockMovement({ stock_item_id: "", movement_type: "receive", quantity: "1", medication_order_id: "", patient_record_id: "", reference_number: "", notes: "" });
      }}>
        <SectionTitle title="Stock movement / dispensing" description="Dispensing requires a verified prescription and sufficient on-hand quantity. Negative inventory is blocked."/>
        <Field label="Stock item"><select required className={input} value={stockMovement.stock_item_id} onChange={(e) => setStockMovement({ ...stockMovement, stock_item_id: e.target.value })}><option value="">Select item</option>{data.stock_items.map((x) => <option key={x.id} value={x.id}>{x.sku} · {x.name} · qty {x.on_hand_quantity}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Movement"><select className={input} value={stockMovement.movement_type} onChange={(e) => setStockMovement({ ...stockMovement, movement_type: e.target.value })}>{["receive","return","dispense","adjustment_increase","adjustment_decrease","write_off"].map((x) => <option key={x}>{x}</option>)}</select></Field><Field label="Quantity"><input type="number" min="1" step="1" required className={input} value={stockMovement.quantity} onChange={(e) => setStockMovement({ ...stockMovement, quantity: e.target.value })}/></Field></div>
        {stockMovement.movement_type === "dispense" && <Field label="Verified medication order"><select required className={input} value={stockMovement.medication_order_id} onChange={(e) => setStockMovement({ ...stockMovement, medication_order_id: e.target.value })}><option value="">Select verified order</option>{data.medication_orders.filter((x) => x.verification_status === "verified" && x.dispensing_status !== "dispensed").map((x) => <option key={x.id} value={x.id}>{x.medicine_name} · {x.patient_name || x.patient_record_id}</option>)}</select></Field>}
        <Field label="Reference / GRN"><input className={input} value={stockMovement.reference_number} onChange={(e) => setStockMovement({ ...stockMovement, reference_number: e.target.value })}/></Field>
        <Field label="Notes"><textarea rows="2" className={input} value={stockMovement.notes} onChange={(e) => setStockMovement({ ...stockMovement, notes: e.target.value })}/></Field>
        <button className={button} disabled={busy}>Record movement</button>
      </form>
    </div>}
    <section className={panel + " space-y-3"}>
      <SectionTitle title="Inventory and reorder watch" description="Batch, expiry and reorder information. Physical inventory reconciliation is still required."/>
      {lowStockItems.length > 0 && <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-sm text-amber-200"><AlertTriangle className="mr-2 inline h-4 w-4"/> {lowStockItems.length} item(s) are at or below their reorder level.</div>}
      <Table headers={["SKU", "Medicine / supply", "Batch", "Expiry", "On hand", "Reorder at", "Status"]}>{data.stock_items.map((x) => <tr key={x.id}><Cell>{x.sku}</Cell><Cell>{x.name}<p className={muted}>{x.generic_name} {x.strength}</p></Cell><Cell>{x.batch_number || "—"}</Cell><Cell>{x.expiry_date || "—"}</Cell><Cell>{x.on_hand_quantity} {x.unit_of_measure}</Cell><Cell>{x.reorder_level}</Cell><Cell><Badge tone={Number(x.on_hand_quantity || 0) <= Number(x.reorder_level || 0) ? "amber" : statusTone(x.status)}>{Number(x.on_hand_quantity || 0) <= Number(x.reorder_level || 0) ? "reorder" : x.status}</Badge></Cell></tr>)}</Table>
    </section>
  </div>;

  const billingView = <div className="space-y-4">
    {caps.billing && <div className="grid gap-4 xl:grid-cols-2">
      <form className={panel + " space-y-3"} onSubmit={(e) => {
        e.preventDefault();
        run("invoice_create", {
          patient_record_id: invoiceForm.patient_record_id, encounter_id: invoiceForm.encounter_id,
          line_items: [{ description: invoiceForm.description, quantity: Number(invoiceForm.quantity), unit_price: Number(invoiceForm.unit_price) }],
          discount_amount: Number(invoiceForm.discount_amount), tax_rate: Number(invoiceForm.tax_rate),
          due_date: invoiceForm.due_date, notes: invoiceForm.notes
        }, "Invoice issued. Amounts were calculated on the server.");
        setInvoiceForm({ patient_record_id: "", encounter_id: "", description: "", quantity: "1", unit_price: "", discount_amount: "0", tax_rate: "0", due_date: "", notes: "" });
      }}>
        <SectionTitle title="Issue patient invoice" description="Server calculates line totals, discount, tax and final amount. Currency is currently INR."/>
        <Field label="Patient"><select required className={input} value={invoiceForm.patient_record_id} onChange={(e) => setInvoiceForm({ ...invoiceForm, patient_record_id: e.target.value, encounter_id: "" })}><option value="">Select patient</option>{patientOptions}</select></Field>
        <Field label="Encounter (optional)"><select className={input} value={invoiceForm.encounter_id} onChange={(e) => setInvoiceForm({ ...invoiceForm, encounter_id: e.target.value })}><option value="">Not linked</option>{data.encounters.filter((x) => x.patient_record_id === invoiceForm.patient_record_id).map((x) => <option key={x.id} value={x.id}>{x.encounter_number}</option>)}</select></Field>
        <Field label="Service / charge description"><input required className={input} value={invoiceForm.description} onChange={(e) => setInvoiceForm({ ...invoiceForm, description: e.target.value })}/></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Quantity"><input type="number" min="1" step="1" className={input} value={invoiceForm.quantity} onChange={(e) => setInvoiceForm({ ...invoiceForm, quantity: e.target.value })}/></Field><Field label="Unit price (INR)"><input type="number" min="0" step="0.01" required className={input} value={invoiceForm.unit_price} onChange={(e) => setInvoiceForm({ ...invoiceForm, unit_price: e.target.value })}/></Field></div>
        <div className="grid grid-cols-2 gap-3"><Field label="Discount (INR)"><input type="number" min="0" step="0.01" className={input} value={invoiceForm.discount_amount} onChange={(e) => setInvoiceForm({ ...invoiceForm, discount_amount: e.target.value })}/></Field><Field label="Tax rate (%)"><input type="number" min="0" max="100" step="0.01" className={input} value={invoiceForm.tax_rate} onChange={(e) => setInvoiceForm({ ...invoiceForm, tax_rate: e.target.value })}/></Field></div>
        <div className="grid grid-cols-2 gap-3"><Field label="Due date"><input type="date" className={input} value={invoiceForm.due_date} onChange={(e) => setInvoiceForm({ ...invoiceForm, due_date: e.target.value })}/></Field><Field label="Notes"><input className={input} value={invoiceForm.notes} onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })}/></Field></div>
        <button className={button} disabled={busy}>Issue invoice</button>
      </form>
      <div className="space-y-4">
        <form className={panel + " space-y-3"} onSubmit={(e) => {
          e.preventDefault();
          run("invoice_payment_record", { ...paymentForm, amount: Number(paymentForm.amount) }, "Payment recorded and invoice balance recalculated.");
          setPaymentForm({ invoice_id: "", amount: "", payment_method: "upi", transaction_reference: "" });
        }}>
          <SectionTitle title="Record payment" description="Record cash, card, UPI, bank transfer or insurance receipts against an invoice."/>
          <Field label="Invoice"><select required className={input} value={paymentForm.invoice_id} onChange={(e) => setPaymentForm({ ...paymentForm, invoice_id: e.target.value })}><option value="">Select invoice</option>{activeInvoices.map((x) => <option key={x.id} value={x.id}>{x.invoice_number} · due ₹{(Number(x.total) - Number(x.amount_paid || 0)).toFixed(2)}</option>)}</select></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Amount (INR)"><input type="number" min="0.01" step="0.01" required className={input} value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}/></Field><Field label="Method"><select className={input} value={paymentForm.payment_method} onChange={(e) => setPaymentForm({ ...paymentForm, payment_method: e.target.value })}>{["cash","card","upi","bank_transfer","insurance","other"].map((x) => <option key={x}>{x}</option>)}</select></Field></div>
          <Field label="Transaction reference"><input className={input} value={paymentForm.transaction_reference} onChange={(e) => setPaymentForm({ ...paymentForm, transaction_reference: e.target.value })}/></Field>
          <button className={button} disabled={busy}>Record payment</button>
        </form>
        <form className={panel + " space-y-3"} onSubmit={(e) => {
          e.preventDefault();
          run("insurance_claim_create", { ...claimForm, claimed_amount: Number(claimForm.claimed_amount) }, "Insurance claim registered. Submission to an insurer is not automatic.");
          setClaimForm({ invoice_id: "", insurer_name: "", policy_number: "", preauthorization_reference: "", claimed_amount: "" });
        }}>
          <SectionTitle title="Register insurance claim" description="Track pre-authorisation and claim status. Live NHCX/insurer submission requires a configured partner."/>
          <Field label="Invoice"><select required className={input} value={claimForm.invoice_id} onChange={(e) => {
            const invoice = data.invoices.find((x) => x.id === e.target.value);
            setClaimForm({ ...claimForm, invoice_id: e.target.value, claimed_amount: invoice ? String(Number(invoice.total) - Number(invoice.amount_paid || 0)) : "" });
          }}><option value="">Select invoice</option>{data.invoices.filter((x) => x.status !== "void").map((x) => <option key={x.id} value={x.id}>{x.invoice_number} · ₹{x.total}</option>)}</select></Field>
          <Field label="Insurer"><input required className={input} value={claimForm.insurer_name} onChange={(e) => setClaimForm({ ...claimForm, insurer_name: e.target.value })}/></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Policy number"><input className={input} value={claimForm.policy_number} onChange={(e) => setClaimForm({ ...claimForm, policy_number: e.target.value })}/></Field><Field label="Pre-authorisation"><input className={input} value={claimForm.preauthorization_reference} onChange={(e) => setClaimForm({ ...claimForm, preauthorization_reference: e.target.value })}/></Field></div>
          <Field label="Claim amount (INR)"><input type="number" min="0.01" step="0.01" required className={input} value={claimForm.claimed_amount} onChange={(e) => setClaimForm({ ...claimForm, claimed_amount: e.target.value })}/></Field>
          <button className={button} disabled={busy}>Register claim</button>
        </form>
      </div>
    </div>}
    <section className={panel + " space-y-3"}>
      <SectionTitle title="Invoices and claims" description="Operational billing ledger sample. Reconcile receipts with your finance system before accounting close."/>
      <Table headers={["Invoice", "Patient", "Total", "Paid", "Balance", "Status"]}>{data.invoices.map((x) => <tr key={x.id}><Cell>{x.invoice_number}</Cell><Cell>{data.patients.find((p) => p.id === x.patient_record_id)?.patient_name || "Patient"}</Cell><Cell>₹{Number(x.total).toFixed(2)}</Cell><Cell>₹{Number(x.amount_paid || 0).toFixed(2)}</Cell><Cell>₹{Math.max(0,Number(x.total)-Number(x.amount_paid||0)).toFixed(2)}</Cell><Cell><Badge tone={statusTone(x.status)}>{x.status}</Badge></Cell></tr>)}</Table>
      <Table headers={["Claim", "Insurer", "Invoice", "Claimed", "Approved", "Status", "Action"]}>{data.insurance_claims.map((x) => <tr key={x.id}><Cell>{x.claim_number}</Cell><Cell>{x.insurer_name}</Cell><Cell>{data.invoices.find((i) => i.id === x.invoice_id)?.invoice_number || "—"}</Cell><Cell>₹{Number(x.claimed_amount).toFixed(2)}</Cell><Cell>₹{Number(x.approved_amount || 0).toFixed(2)}</Cell><Cell><Badge tone={statusTone(x.status)}>{x.status}</Badge></Cell><Cell>{caps.billing && !["rejected","settled"].includes(x.status) ? <button className={outline} disabled={busy} onClick={() => {
        const status = window.prompt("Update claim status (submitted, acknowledged, under_review, approved, partially_approved, rejected, settled):");
        if (!status) return;
        const approved = ["approved","partially_approved"].includes(status) ? window.prompt("Approved amount in INR:", String(x.claimed_amount)) : String(x.approved_amount || 0);
        run("insurance_claim_update", { claim_id: x.id, status, approved_amount: approved === null ? x.approved_amount : Number(approved) }, "Insurance claim status updated.");
      }}>Update</button> : "—"}</Cell></tr>)}</Table>
    </section>
  </div>;

  const commandView = <div className="space-y-4">
    <section className={panel}>
      <SectionTitle title="Hospital command centre" description="Operational overview for the latest 250 records per category. These are not certified full-hospital census, service-level or accounting totals."/>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Today's encounters" value={metrics.todays_encounters ?? 0} note="Latest encounter sample" icon={CalendarDays}/>
        <Stat label="Active admissions" value={metrics.active_admissions_loaded ?? 0} note="Latest admission sample" icon={Hospital}/>
        <Stat label="Bed occupancy" value={metrics.bed_occupancy_rate == null ? "—" : metrics.bed_occupancy_rate + "%"} note={metrics.occupied_beds_loaded + " occupied / " + metrics.beds_loaded + " beds loaded"} icon={BedDouble} tone="blue"/>
        <Stat label="Pending lab orders" value={caps.manage_lab || caps.clinical_orders ? (metrics.pending_lab_orders_loaded ?? 0) : "—"} note="Latest order sample" icon={FlaskConical} tone="amber"/>
        <Stat label="Radiology queue" value={caps.manage_radiology || caps.clinical_orders ? (metrics.pending_radiology_orders_loaded ?? 0) : "—"} note="Awaiting final report" icon={ScanLine} tone="amber"/>
        <Stat label="Low stock items" value={caps.inventory ? (metrics.low_stock_items_loaded ?? 0) : "—"} note="At or below reorder point" icon={Pill} tone="red"/>
        <Stat label="Outstanding invoice balance" value={caps.billing ? ("₹" + Number(metrics.outstanding_invoice_balance_loaded || 0).toLocaleString("en-IN")) : "—"} note={caps.billing ? "Invoice sample only" : "Billing role required"} icon={CreditCard} tone="blue"/>
        <Stat label="Claims in progress" value={caps.billing ? (metrics.claims_open_loaded ?? 0) : "—"} note={caps.billing ? "Latest claim sample" : "Billing role required"} icon={ClipboardList}/>
      </div>
      <p className={"mt-3 " + muted}>{metrics.caveat}</p>
    </section>
    <div className="grid gap-4 xl:grid-cols-2">
      <section className={panel + " space-y-3"}><SectionTitle title="Encounter queue" description="Current encounters from the recent operational sample."/><Table headers={["Encounter", "Patient", "Department", "Status"]}>{data.encounters.slice(0,8).map((x) => <tr key={x.id}><Cell>{x.encounter_number}</Cell><Cell>{data.patients.find((p) => p.id === x.patient_record_id)?.patient_name || "Patient"}</Cell><Cell>{x.department || "—"}</Cell><Cell><Badge tone={statusTone(x.status)}>{x.status}</Badge></Cell></tr>)}</Table></section>
      <section className={panel + " space-y-3"}><SectionTitle title="Available beds" description="Bed availability snapshot."/><Table headers={["Ward", "Bed", "Type", "Status"]}>{data.beds.filter((x) => x.status === "available").slice(0,8).map((x) => <tr key={x.id}><Cell>{data.wards.find((w) => w.id === x.ward_id)?.name || "Ward"}</Cell><Cell>{x.bed_code}</Cell><Cell>{x.bed_type}</Cell><Cell><Badge tone="green">available</Badge></Cell></tr>)}</Table></section>
    </div>
  </div>;

  if (!orgId) return <div className="min-h-full bg-[#080e0d] px-4 py-10 text-slate-100 md:px-8"><div className="mx-auto max-w-xl"><div className="mb-6"><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-emerald-300"><Hospital className="h-4 w-4"/>NEXORA HIS Core</p><h1 className="mt-2 text-3xl font-semibold">Hospital Operations</h1><p className="mt-2 text-sm text-slate-400">Enter your organization ID. Your active staff membership and role are checked server-side.</p></div><form className={panel + " space-y-3"} onSubmit={(e) => { e.preventDefault(); setOrgId(orgDraft.trim()); }}><Field label="Organization ID"><input required className={input} value={orgDraft} onChange={(e) => setOrgDraft(e.target.value)} placeholder="Organization identifier"/></Field><button className={button}>Open hospital workspace</button></form><a className="mt-4 inline-block text-sm text-emerald-300 underline" href="/enterprise">Back to enterprise dashboard</a></div></div>;

  return <div className="min-h-full bg-[#080e0d] px-3 py-5 text-slate-100 md:px-8 md:py-8"><div className="mx-auto max-w-[1500px]">
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5"><div><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-emerald-300"><Hospital className="h-4 w-4"/>NEXORA HIS Core</p><h1 className="mt-2 text-2xl font-semibold md:text-3xl">Hospital operations</h1><p className="mt-1 text-sm text-slate-400">{staff?.display_name || "Staff"} · {(staff?.role || "").replaceAll("_"," ")} · {orgId}</p></div><div className="flex gap-2"><a className={outline} href="/enterprise">Enterprise dashboard</a><button className={outline} onClick={refresh} disabled={loading}><RefreshCw className={"h-4 w-4 " + (loading ? "animate-spin" : "")}/>Refresh</button></div></header>
    <nav className="mb-5 flex gap-2 overflow-x-auto pb-1">{navigation.filter((x) => x[3]).map(([idValue,label,Icon]) => <button key={idValue} onClick={() => setTab(idValue)} className={"inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm " + (tab === idValue ? "bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-400/20" : "bg-white/[0.035] text-slate-400 hover:text-white")}><Icon className="h-4 w-4"/>{label}</button>)}</nav>
    {error && <div className="mb-3 rounded-xl border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-sm text-rose-200">{error}</div>}
    {message && <div className="mb-3 rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-sm text-emerald-200">{message}</div>}
    {loading ? <div className="py-20 text-center text-sm text-slate-400">Loading hospital records…</div> : tab === "command" ? commandView : tab === "encounters" ? encounterView : tab === "beds" ? <><div className="mb-4">{facilityView}</div>{wardBedView}</> : tab === "notes" ? notesView : tab === "labs" ? labsView : tab === "radiology" ? radiologyView : tab === "pharmacy" ? pharmacyView : billingView}
    <footer className="mt-6 flex flex-wrap justify-between gap-2 border-t border-white/10 pt-4 text-[11px] text-slate-500"><span>Organization-scoped access · {staff?.role}</span><button className="underline" onClick={() => { setOrgId(""); setOrgDraft(""); setData(emptyData); setStaff(null); }}>Switch organization</button></footer>
  </div></div>;
}
