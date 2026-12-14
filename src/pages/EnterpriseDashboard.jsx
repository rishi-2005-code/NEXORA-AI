import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, AlertTriangle, ArrowDownToLine, Building2, CalendarDays, CheckCircle2, ClipboardCheck, Database, Hospital, LockKeyhole, Pill, Plus, RefreshCw, Search, Stethoscope, Users, Watch, XCircle } from "lucide-react";
import { base44 } from "@/api/base44Client";


const initialData = { patients: [], appointments: [], consents: [], privacy_requests: [], ai_quality_reviews: [], reviews: [], integrations: [], devices: [], imaging: [], evidence: [], incidents: [], medication_orders: [], medication_safety_assessments: [], vitals: [], tasks: [], staff: [], audit_events: [], integration_health_events: [] };
const roles = ["clinician", "nurse", "pharmacist", "operations", "analyst", "receptionist", "admissions_officer", "lab_technician", "radiologist", "billing_officer", "inventory_manager", "hospital_admin"];
const input = "w-full rounded-xl border border-white/10 bg-[#091210] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500";
const button = "inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40";
const outline = "inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-200 hover:bg-white/5 disabled:opacity-40";
const panel = "rounded-2xl border border-white/10 bg-[#111a18] p-4 md:p-5";

function Field({ label, children }) { return <label className="block space-y-1.5"><span className="text-xs text-slate-400">{label}</span>{children}</label>; }
function Badge({ children, tone = "slate" }) {
  const tones = { slate: "bg-white/5 text-slate-300", green: "bg-emerald-400/10 text-emerald-300", amber: "bg-amber-400/10 text-amber-300", red: "bg-rose-400/10 text-rose-300", blue: "bg-sky-400/10 text-sky-300" };
  return <span className={"inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium " + (tones[tone] || tones.slate)}>{children}</span>;
}
function Stat({ label, value, note, icon: Icon, tone = "green" }) {
  const colors = { green: "text-emerald-300 bg-emerald-400/10", amber: "text-amber-300 bg-amber-400/10", red: "text-rose-300 bg-rose-400/10", blue: "text-sky-300 bg-sky-400/10" };
  return <div className={panel}><div className="flex items-start justify-between gap-3"><div><p className="text-xs text-slate-400">{label}</p><p className="mt-2 text-3xl font-semibold">{value}</p><p className="mt-1 text-xs text-slate-500">{note}</p></div><span className={"rounded-xl p-2.5 " + colors[tone]}><Icon className="h-5 w-5"/></span></div></div>;
}
function Table({ headers, children, empty = "No records available." }) {
  return <div className="overflow-x-auto rounded-xl border border-white/10"><table className="w-full min-w-[640px] text-left text-sm"><thead className="bg-white/[0.035] text-xs text-slate-400"><tr>{headers.map((h) => <th key={h} className="px-3 py-3 font-medium">{h}</th>)}</tr></thead><tbody className="divide-y divide-white/5">{children || <tr><td colSpan={headers.length} className="px-3 py-8 text-center text-slate-500">{empty}</td></tr>}</tbody></table></div>;
}
function Cell({ children }) { return <td className="px-3 py-3 align-middle">{children}</td>; }

export default function EnterpriseDashboard() {
  const navigate = useNavigate();
  const [orgDraft, setOrgDraft] = useState("");
  const [orgId, setOrgId] = useState("");
  const [workspace, setWorkspace] = useState(null);
  const [data, setData] = useState(initialData);
  const [metrics, setMetrics] = useState({});
  const [caps, setCaps] = useState({});
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [fhirNote, setFhirNote] = useState("");
  const [patient, setPatient] = useState({ mrn: "", patient_name: "", date_of_birth: "", sex: "unknown", phone: "", blood_group: "", allergies: "", conditions: "", medications: "" });
  const [review, setReview] = useState({ patient_record_id: "", ai_severity: "unknown", ai_summary: "" });
  const [notes, setNotes] = useState({});
  const [integration, setIntegration] = useState({ integration_key: "ehr_fhir", display_name: "Hospital EHR / FHIR", standard: "HL7 FHIR R4", endpoint_url: "", secret_env_key: "" });
  const [device, setDevice] = useState({ device_name: "", device_type: "pulse_oximeter", source_protocol: "bluetooth_le", patient_record_id: "" });
  const [task, setTask] = useState({ title: "", task_type: "follow_up", due_at: "", patient_record_id: "" });
  const [incident, setIncident] = useState({ incident_type: "medical", patient_name: "", location_description: "", notes: "" });
  const [staff, setStaff] = useState({ user_id: "", display_name: "", email: "", role: "clinician", specialty: "" });
  const [evidence, setEvidence] = useState({ title: "", source_organization: "", specialty: "", url: "", version_or_date: "" });
  const [medication, setMedication] = useState({ patient_record_id: "", medicine_name: "", rxnorm_cui: "", strength: "", dosage_instructions: "", prescription_reference: "" });
  const [selectedPatient, setSelectedPatient] = useState("");
  const [appointment, setAppointment] = useState({ patient_record_id: "", patient_name: "", type: "in-person", specialty: "General physician", provider: "", date: "", time: "09:00" });
  const [consentForm, setConsentForm] = useState({ patient_record_id: "", consent_type: "care_delivery", purpose: "", expires_at: "", source: "digital", external_consent_reference: "" });
  const [privacyForm, setPrivacyForm] = useState({ patient_record_id: "", request_type: "access", requester_name: "", requester_contact: "", description: "" });
  const [privacyResolutionNotes, setPrivacyResolutionNotes] = useState({});
  const [exportingPrivacyRequestId, setExportingPrivacyRequestId] = useState("");
  const [qualityForm, setQualityForm] = useState({ clinical_review_id: "", patient_record_id: "", model_name: "", model_version: "", use_case: "Symptom triage", review_outcome: "accepted", issue_category: "", reviewer_notes: "" });
  const [medChecks, setMedChecks] = useState({});
  const [pacsPatientId, setPacsPatientId] = useState("");
  const [pacsStudies, setPacsStudies] = useState([]);
  const [integrationResult, setIntegrationResult] = useState(null);
  const [rxnormTerm, setRxnormTerm] = useState("");
  const [rxnormCandidates, setRxnormCandidates] = useState([]);

  const invoke = useCallback(async (action, fields = {}) => {
    const result = await base44.functions.invoke("HospitalWorkspace", { action, organization_id: orgId, ...fields });
    const body = result?.data?.result || result?.data || result;
    if (result?.status >= 400 || body?.error) throw new Error(body?.error || "Workspace request failed.");
    return body;
  }, [orgId]);

  const invokeIntegration = useCallback(async (action, fields = {}) => {
    const result = await base44.functions.invoke("HealthcareIntegration", { action, organization_id: orgId, ...fields });
    const body = result?.data?.result || result?.data || result;
    if (result?.status >= 400 || body?.error) throw new Error(body?.error || "Integration request failed.");
    return body;
  }, [orgId]);

  const runIntegration = async (action, fields, success) => {
    setBusy(true); setError(""); setMessage(""); setIntegrationResult(null);
    try {
      const result = await invokeIntegration(action, fields);
      setIntegrationResult(result);
      setMessage(success);
      await refresh();
      return result;
    } catch (e) {
      setError(e.message || "Integration request failed.");
      return null;
    } finally { setBusy(false); }
  };

  const refresh = useCallback(async () => {
    if (!orgId) return;
    setLoading(true); setError("");
    try {
      const result = await invoke("dashboard");
      setWorkspace(result);
      setData({ ...initialData, ...(result.data || {}) });
      setMetrics(result.metrics || {});
      setCaps(result.capabilities || {});
    } catch (e) { setError(e.message || "Could not load the hospital workspace."); }
    finally { setLoading(false); }
  }, [orgId, invoke]);

  useEffect(() => { if (orgId) refresh(); }, [orgId, refresh]);

  const run = async (action, fields, success) => {
    setBusy(true); setError(""); setMessage("");
    try { await invoke(action, fields); setMessage(success); await refresh(); return true; }
    catch (e) { setError(e.message || "Action failed."); return false; }
    finally { setBusy(false); }
  };

  const preparePrivacyExport = async (privacyRequest) => {
    if (!window.confirm("Prepare a patient-data export for this access/export request? Verify the requester identity before securely delivering the downloaded file.")) return;
    setBusy(true); setExportingPrivacyRequestId(privacyRequest.id); setError(""); setMessage("");
    try {
      const result = await invoke("privacy_export_package", { id: privacyRequest.id });
      if (!result?.export_package) throw new Error("The server did not return an export package.");
      const file = new Blob([JSON.stringify(result.export_package, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = "nexora-privacy-export-" + String(privacyRequest.id).replace(/[^A-Za-z0-9_-]/g, "-") + ".json";
      a.click();
      URL.revokeObjectURL(url);
      const truncated = result.export_package.possibly_truncated_categories || [];
      setMessage("Export package downloaded. The request remains in review until identity is verified, secure delivery is completed and a delivery note is recorded." +
        (truncated.length ? " Review possible record limits in: " + truncated.join(", ") + "." : ""));
      await refresh();
    } catch (e) {
      setError(e.message || "Could not prepare the patient-data export.");
    } finally {
      setBusy(false);
      setExportingPrivacyRequestId("");
    }
  };

  const patients = useMemo(() => data.patients.filter((p) => [p.patient_name, p.mrn, p.phone].some((v) => String(v || "").toLowerCase().includes(query.toLowerCase()))), [data.patients, query]);
  const person = data.patients.find((p) => p.id === selectedPatient);
  const nav = [
    ["overview", "Overview", Activity, true],
    ["patients", "Patients", Users, caps.patients],
    ["appointments", "Appointments", CalendarDays, caps.appointments],
    ["clinical", "Clinical AI", Stethoscope, caps.clinical_reviews],
    ["operations", "Operations", CalendarDays, caps.operations],
    ["pharmacy", "Pharmacy", Pill, caps.pharmacy],
    ["integrations", "Integrations", Database, caps.integrations],
    ["devices", "Devices", Watch, caps.devices],
    ["analytics", "Analytics", Activity, caps.analytics],
    ["governance", "Governance", Shield, true]
  ];

  const exportPatient = async (p) => {
    const result = await runIntegration("fhir_export_patient", { patient_record_id: p.id }, "FHIR R4 clinical bundle exported.");
    if (!result?.bundle) return;
    const file = new Blob([JSON.stringify(result.bundle, null, 2)], { type: "application/fhir+json" });
    const url = URL.createObjectURL(file);
    const a = document.createElement("a"); a.href = url; a.download = "nexora-" + (p.mrn || p.id) + ".fhir.json"; a.click(); URL.revokeObjectURL(url);
    setFhirNote("FHIR R4 Bundle exported with available linked clinical resources. Confirm mappings before use.");
  };

  const importFhir = async (event) => {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const result = await runIntegration("fhir_import_bundle", { bundle: parsed, source_system: "FHIR file import" }, "FHIR import completed.");
      if (result) {
        const quality = result.quality_report;
        const warnings = quality?.warnings || [];
        setFhirNote(
          "Imported " + result.imported_patients + " patient(s) and " + result.imported_resources +
          " linked clinical resource(s). " + result.unresolved_resources + " resource(s) need patient-link review. " +
          (quality ? "FHIR quality check: " + quality.counts.total_entries + " entries; " + warnings.length +
            " warning(s). " + warnings.slice(0, 3).join(" ") : "")
        );
      }
    } catch (e) { setFhirNote(e.message || "FHIR import failed."); }
  };

  const contentHeader = (title, detail) => <div className="mb-4"><h2 className="text-lg font-semibold">{title}</h2><p className="mt-1 text-sm text-slate-400">{detail}</p></div>;
  const notice = (text, red = false) => <div className={"rounded-xl border px-3.5 py-3 text-xs leading-relaxed " + (red ? "border-rose-400/20 bg-rose-400/5 text-rose-200" : "border-amber-300/20 bg-amber-300/5 text-amber-100")}>{text}</div>;

  const overview = <div className="space-y-5">
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Stat label="Patient records" value={metrics.patient_count ?? "—"} note="Up to 250 recent records loaded" icon={Users}/><Stat label="Upcoming appointments" value={metrics.upcoming_appointments ?? "—"} note="Requested or confirmed" icon={CalendarDays} tone="blue"/>
      <Stat label="Pending clinical reviews" value={metrics.pending_reviews ?? "—"} note="Requires clinician oversight" icon={ClipboardCheck} tone="amber"/>
      <Stat label="Open incidents" value={metrics.open_incidents ?? "—"} note="Internal response log" icon={AlertTriangle} tone="red"/>
      <Stat label="Open care tasks" value={metrics.open_tasks ?? "—"} note="Follow-ups and care gaps" icon={CalendarDays} tone="blue"/>
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      <section className={panel}>{contentHeader("Operational queues", "Live counts from your organization's records.")}<div className="grid grid-cols-2 gap-3"><div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-slate-400">Medication verification</p><p className="mt-2 text-2xl font-semibold">{metrics.pending_medication_verification ?? "—"}</p></div><div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-slate-400">Imaging metadata review</p><p className="mt-2 text-2xl font-semibold">{metrics.imaging_to_review ?? "—"}</p></div></div><div className="mt-4 space-y-2">{data.tasks.slice(0, 5).map((x) => <div key={x.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/5 p-3"><div><p className="text-sm font-medium">{x.title}</p><p className="text-xs text-slate-500">{x.patient_name || "Organization task"}</p></div><Badge tone={x.status === "completed" ? "green" : "amber"}>{x.status}</Badge></div>)}</div></section>
      <section className={panel}>{contentHeader("Integration readiness", "A saved endpoint is not a live connection.")}{[["ABDM / ABHA", "Credentials, consent flows and certification required"], ["EHR / FHIR", "Configure endpoint and validate resource mapping"], ["LIS / PACS", "Vendor or standards-based integration required"], ["Telehealth", "Approved video provider and session lifecycle required"], ["Drug safety", "Licensed interaction and allergy reference required"]].map(([name, detail]) => <div key={name} className="border-b border-white/5 py-3 last:border-0"><div className="flex items-center justify-between gap-2"><p className="text-sm font-medium">{name}</p><Badge tone="amber">Not verified</Badge></div><p className="mt-1 text-xs text-slate-500">{detail}</p></div>)}</section>
    </div>
    <section className={panel}>{contentHeader("Recent AI review records", "These are clinician-review records, not automated diagnoses.")}<Table headers={["Patient", "AI label", "Status", "Created"]}>{data.reviews.slice(0, 8).map((x) => <tr key={x.id}><Cell>{x.patient_name || "Unlinked patient"}</Cell><Cell><Badge tone={x.ai_severity === "red" ? "red" : x.ai_severity === "yellow" ? "amber" : "slate"}>{x.ai_severity}</Badge></Cell><Cell>{x.review_status}</Cell><Cell>{x.created_date ? new Date(x.created_date).toLocaleDateString() : "—"}</Cell></tr>)}</Table></section>
  </div>;

  const patientView = <div className="grid gap-4 xl:grid-cols-[.8fr_1.2fr]">
    <form className={panel + " space-y-3"} onSubmit={async (e) => { e.preventDefault(); const ok = await run("create_patient", patient, "Patient record created."); if (ok) setPatient({ mrn: "", patient_name: "", date_of_birth: "", sex: "unknown", phone: "", blood_group: "", allergies: "", conditions: "", medications: "" }); }}>
      {contentHeader("Register patient", "Create an organization-scoped medical record.")}
      <div className="grid grid-cols-2 gap-3"><Field label="MRN"><input required className={input} value={patient.mrn} onChange={(e) => setPatient({ ...patient, mrn: e.target.value })}/></Field><Field label="Patient name"><input required className={input} value={patient.patient_name} onChange={(e) => setPatient({ ...patient, patient_name: e.target.value })}/></Field></div>
      <div className="grid grid-cols-2 gap-3"><Field label="Date of birth"><input type="date" className={input} value={patient.date_of_birth} onChange={(e) => setPatient({ ...patient, date_of_birth: e.target.value })}/></Field><Field label="Sex"><select className={input} value={patient.sex} onChange={(e) => setPatient({ ...patient, sex: e.target.value })}><option value="unknown">Unknown</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select></Field></div>
      <Field label="Phone"><input className={input} value={patient.phone} onChange={(e) => setPatient({ ...patient, phone: e.target.value })}/></Field>
      <Field label="Blood group"><input className={input} value={patient.blood_group} onChange={(e) => setPatient({ ...patient, blood_group: e.target.value })}/></Field>
      <Field label="Allergies"><textarea rows="2" className={input} value={patient.allergies} onChange={(e) => setPatient({ ...patient, allergies: e.target.value })}/></Field>
      <Field label="Known conditions"><textarea rows="2" className={input} value={patient.conditions} onChange={(e) => setPatient({ ...patient, conditions: e.target.value })}/></Field>
      <Field label="Medication list (reconciled by staff)"><textarea rows="2" className={input} value={patient.medications} onChange={(e) => setPatient({ ...patient, medications: e.target.value })}/></Field>
      <button className={button} disabled={busy}><Plus className="h-4 w-4"/>Create patient</button>
    </form>
    <section className={panel}>{contentHeader("Patient directory", data.patients.length + " records") }<div className="mb-3 flex flex-wrap gap-2"><div className="relative min-w-[180px] flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-500"/><input className={input + " pl-9"} placeholder="Search name, MRN or phone" value={query} onChange={(e) => setQuery(e.target.value)}/></div><label className={outline}>Import FHIR<input className="hidden" type="file" accept=".json,application/json" onChange={importFhir}/></label></div><Table headers={["MRN", "Patient", "Status", "FHIR export"]} empty="No patients registered yet.">{patients.map((p) => <tr key={p.id}><Cell><span className="font-mono text-xs">{p.mrn}</span></Cell><Cell><button className="font-medium hover:text-emerald-300" onClick={() => setSelectedPatient(p.id)}>{p.patient_name}</button></Cell><Cell><Badge tone={p.status === "active" ? "green" : "slate"}>{p.status}</Badge></Cell><Cell><button className={outline} onClick={() => exportPatient(p)}>Export</button></Cell></tr>)}</Table>{person && <div className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4"><div className="flex justify-between"><h3 className="font-semibold">{person.patient_name}</h3><button onClick={() => setSelectedPatient("")} aria-label="Close patient"><XCircle className="h-4 w-4"/></button></div><p className="mt-1 text-xs text-slate-400">{person.mrn} · {person.date_of_birth || "DOB not recorded"} · {person.sex}</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><div><p className="text-xs text-slate-500">Allergies</p><p className="text-sm">{person.allergies || "Not recorded"}</p></div><div><p className="text-xs text-slate-500">Conditions</p><p className="text-sm">{person.conditions || "Not recorded"}</p></div><div><p className="text-xs text-slate-500">Medication list</p><p className="text-sm">{person.medications || "Not recorded"}</p></div></div></div>}{fhirNote && <p className="mt-3 text-xs text-slate-400">{fhirNote}</p>}</section>
    <section className={panel + " mt-4 space-y-3"}>
      {contentHeader("Patient consent register", "Record care, AI processing, health-information exchange and remote-care consent events.")}
      {notice("This is an operational consent register, not a legally sufficient e-signature or ABDM consent manager. Verify identity, notices, purpose, scope, proof and applicable legal requirements separately.")}
      <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run("create_consent", consentForm, "Consent record saved."); setConsentForm({ patient_record_id: "", consent_type: "care_delivery", purpose: "", expires_at: "", source: "digital", external_consent_reference: "" }); }}>
        <Field label="Patient"><select required className={input} value={consentForm.patient_record_id} onChange={(e) => setConsentForm({ ...consentForm, patient_record_id: e.target.value })}><option value="">Select patient</option>{data.patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} · {p.patient_name}</option>)}</select></Field>
        <Field label="Consent purpose"><select className={input} value={consentForm.consent_type} onChange={(e) => setConsentForm({ ...consentForm, consent_type: e.target.value })}><option value="care_delivery">Care delivery</option><option value="ai_processing">AI processing</option><option value="health_information_exchange">Health information exchange</option><option value="telehealth">Telehealth</option><option value="remote_monitoring">Remote monitoring</option><option value="research">Research</option></select></Field>
        <Field label="Purpose / scope"><input required className={input} value={consentForm.purpose} onChange={(e) => setConsentForm({ ...consentForm, purpose: e.target.value })}/></Field>
        <Field label="Expiry date (optional)"><input type="date" className={input} value={consentForm.expires_at} onChange={(e) => setConsentForm({ ...consentForm, expires_at: e.target.value ? new Date(e.target.value).toISOString() : "" })}/></Field>
        <Field label="Capture source"><select className={input} value={consentForm.source} onChange={(e) => setConsentForm({ ...consentForm, source: e.target.value })}><option value="digital">Digital</option><option value="paper">Paper</option><option value="verbal_documented">Verbal documented</option><option value="external">External system</option><option value="other">Other</option></select></Field>
        <Field label="External proof / reference (optional)"><input className={input} value={consentForm.external_consent_reference} onChange={(e) => setConsentForm({ ...consentForm, external_consent_reference: e.target.value })}/></Field>
        <div className="md:col-span-2"><button className={button} disabled={busy}>Record consent</button></div>
      </form>
      <Table headers={["Patient", "Purpose", "Status", "Granted", "Action"]} empty="No consent records yet.">{data.consents.map((x) => <tr key={x.id}><Cell>{data.patients.find((p) => p.id === x.patient_record_id)?.patient_name || x.patient_record_id}</Cell><Cell>{x.consent_type}</Cell><Cell><Badge tone={x.status === "active" ? "green" : "amber"}>{x.status}</Badge></Cell><Cell>{x.granted_at ? new Date(x.granted_at).toLocaleDateString() : "—"}</Cell><Cell>{x.status === "active" ? <button className={outline} disabled={busy} onClick={() => run("withdraw_consent", { id: x.id }, "Consent marked withdrawn. External systems must also receive the withdrawal.")}>Withdraw</button> : "—"}</Cell></tr>)}</Table>
    </section>
  </div>;

  const clinicalView = <div className="space-y-4">
    {notice("AI review is an administrative human-in-the-loop workflow. It does not validate the clinical correctness of a model output. The clinician must verify sources and make the clinical decision.")}
    <section className={panel}><form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const ok = await run("create_review", review, "Review queued for clinician oversight."); if (ok) setReview({ patient_record_id: "", ai_severity: "unknown", ai_summary: "" }); }}>{contentHeader("Add AI output to clinical review", "Attach a patient record and preserve the clinician review trail.")}<Field label="Patient (optional)"><select className={input} value={review.patient_record_id} onChange={(e) => setReview({ ...review, patient_record_id: e.target.value })}><option value="">Unlinked patient</option>{data.patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} · {p.patient_name}</option>)}</select></Field><Field label="AI severity label"><select className={input} value={review.ai_severity} onChange={(e) => setReview({ ...review, ai_severity: e.target.value })}><option value="unknown">Unknown</option><option value="red">Red</option><option value="yellow">Yellow</option><option value="green">Green</option></select></Field><Field label="AI summary / source context"><textarea required rows="4" className={input} value={review.ai_summary} onChange={(e) => setReview({ ...review, ai_summary: e.target.value })}/></Field><button className={button} disabled={busy}>Add to review queue</button></form></section>
    <section className={panel}>{contentHeader("Clinician review queue", data.reviews.length + " records")}<div className="space-y-3">{data.reviews.map((r) => <div key={r.id} className="rounded-xl border border-white/10 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{r.patient_name || "Unlinked patient"}</p><p className="text-xs text-slate-500">{r.created_date ? new Date(r.created_date).toLocaleString() : ""}</p></div><div className="flex gap-2"><Badge tone={r.ai_severity === "red" ? "red" : r.ai_severity === "yellow" ? "amber" : "slate"}>{r.ai_severity}</Badge><Badge tone={r.review_status === "reviewed" ? "green" : "amber"}>{r.review_status}</Badge></div></div><p className="mt-3 whitespace-pre-wrap text-sm text-slate-300">{r.ai_summary}</p><textarea className={input + " mt-3"} rows="2" placeholder="Clinician review notes and rationale" value={notes[r.id] ?? r.reviewer_notes ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}/><div className="mt-3 flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={() => run("review_update", { id: r.id, review_status: "reviewed", reviewer_notes: notes[r.id] ?? r.reviewer_notes ?? "" }, "Clinician review saved.")}><CheckCircle2 className="h-4 w-4"/>Mark reviewed</button><button className={outline} disabled={busy} onClick={() => run("review_update", { id: r.id, review_status: "requires_followup", reviewer_notes: notes[r.id] ?? r.reviewer_notes ?? "" }, "Follow-up flagged.")}>Needs follow-up</button><button className={outline} disabled={busy} onClick={() => run("review_update", { id: r.id, review_status: "rejected", reviewer_notes: notes[r.id] ?? r.reviewer_notes ?? "" }, "AI output rejected.")}><XCircle className="h-4 w-4"/>Reject</button></div></div>)}</div></section>
    <section className={panel + " space-y-3"}>
      <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run("create_ai_quality_review", qualityForm, "AI quality review recorded."); setQualityForm({ clinical_review_id: "", patient_record_id: "", model_name: "", model_version: "", use_case: "Symptom triage", review_outcome: "accepted", issue_category: "", reviewer_notes: "" }); }}>
        <div className="md:col-span-2"><h3 className="font-semibold">AI model quality monitoring</h3><p className="mt-1 text-xs text-slate-500">Record a clinician's observed outcome for a specific AI output. This is human-entered monitoring, not automatic model evaluation.</p></div>
        <Field label="Model / provider label"><input required className={input} value={qualityForm.model_name} onChange={(e) => setQualityForm({ ...qualityForm, model_name: e.target.value })}/></Field>
        <Field label="Model version"><input className={input} value={qualityForm.model_version} onChange={(e) => setQualityForm({ ...qualityForm, model_version: e.target.value })}/></Field>
        <Field label="Use case"><select className={input} value={qualityForm.use_case} onChange={(e) => setQualityForm({ ...qualityForm, use_case: e.target.value })}><option>Symptom triage</option><option>Visit preparation</option><option>Clinical summarization</option><option>Evidence retrieval</option><option>Other</option></select></Field>
        <Field label="Outcome"><select className={input} value={qualityForm.review_outcome} onChange={(e) => setQualityForm({ ...qualityForm, review_outcome: e.target.value })}><option value="accepted">Accepted</option><option value="edited">Edited by clinician</option><option value="rejected">Rejected</option><option value="unsafe">Potentially unsafe output</option></select></Field>
        <Field label="Issue category (optional)"><input className={input} value={qualityForm.issue_category} onChange={(e) => setQualityForm({ ...qualityForm, issue_category: e.target.value })}/></Field>
        <Field label="Linked clinical review (optional)"><select className={input} value={qualityForm.clinical_review_id} onChange={(e) => setQualityForm({ ...qualityForm, clinical_review_id: e.target.value })}><option value="">Not linked</option>{data.reviews.map((x) => <option key={x.id} value={x.id}>{x.patient_name || "Review"} · {x.review_status}</option>)}</select></Field>
        <Field label="Patient (optional)"><select className={input} value={qualityForm.patient_record_id} onChange={(e) => setQualityForm({ ...qualityForm, patient_record_id: e.target.value })}><option value="">Not linked</option>{data.patients.map((x) => <option key={x.id} value={x.id}>{x.mrn} · {x.patient_name}</option>)}</select></Field>
        <div className="md:col-span-2"><Field label="Clinician notes / observed issue"><textarea rows="2" className={input} value={qualityForm.reviewer_notes} onChange={(e) => setQualityForm({ ...qualityForm, reviewer_notes: e.target.value })}/></Field></div>
        <div className="md:col-span-2"><button className={button} disabled={busy}>Save AI quality review</button></div>
      </form>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Quality reviews logged" value={metrics.ai_quality_review_count ?? "—"} note="Latest 100 records loaded" icon={ClipboardCheck}/>
        <Stat label="Rejected / unsafe" value={metrics.ai_outputs_rejected ?? "—"} note="Review records loaded" icon={AlertTriangle} tone="red"/>
        <Stat label="Clinician intervention rate" value={metrics.ai_quality_summary?.clinician_intervention_rate == null ? "—" : metrics.ai_quality_summary.clinician_intervention_rate + "%"} note="Edited, rejected or unsafe · 30 days" icon={Activity} tone="amber"/>
        <Stat label="Unsafe observations" value={metrics.ai_quality_summary?.unsafe_count ?? "—"} note="Human-entered review label" icon={AlertTriangle} tone="red"/>
      </div>
      <p className="text-xs text-slate-500">30-day descriptive metrics from up to 100 recent human-entered reviews. These are not model accuracy, clinical effectiveness or a safety certification. Sample size: {metrics.ai_quality_summary?.sample_size ?? 0}.</p>
      <Table headers={["Model", "Version", "Use case", "Reviews", "Edited", "Rejected", "Unsafe", "Intervention"]} empty="No model-level review data in this period.">
        {(metrics.ai_quality_summary?.by_model || []).map((row) => <tr key={[row.model_name,row.model_version,row.use_case].join("|")}><Cell>{row.model_name}</Cell><Cell>{row.model_version}</Cell><Cell>{row.use_case}</Cell><Cell>{row.sample_size}</Cell><Cell>{row.edited}</Cell><Cell>{row.rejected}</Cell><Cell>{row.unsafe}</Cell><Cell>{row.clinician_intervention_rate == null ? "—" : row.clinician_intervention_rate + "%"}</Cell></tr>)}
      </Table>
      <Table headers={["Model", "Version", "Use case", "Outcome", "Reviewed"]} empty="No AI quality reviews logged.">{data.ai_quality_reviews.map((x) => <tr key={x.id}><Cell>{x.model_name}</Cell><Cell>{x.model_version || "Not recorded"}</Cell><Cell>{x.use_case}</Cell><Cell><Badge tone={x.review_outcome === "unsafe" || x.review_outcome === "rejected" ? "red" : x.review_outcome === "edited" ? "amber" : "green"}>{x.review_outcome}</Badge></Cell><Cell>{x.reviewed_at ? new Date(x.reviewed_at).toLocaleDateString() : "—"}</Cell></tr>)}</Table>
    </section>
    <div className="grid gap-4 xl:grid-cols-2">
      <section className={panel}><form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const ok = await run("create_evidence", evidence, "Evidence reference submitted for validation."); if (ok) setEvidence({ title: "", source_organization: "", specialty: "", url: "", version_or_date: "" }); }}>{contentHeader("Clinical evidence library", "References are unverified until formally reviewed.")}<Field label="Guideline / evidence title"><input required className={input} value={evidence.title} onChange={(e) => setEvidence({ ...evidence, title: e.target.value })}/></Field><Field label="Issuing organization"><input className={input} value={evidence.source_organization} onChange={(e) => setEvidence({ ...evidence, source_organization: e.target.value })}/></Field><Field label="Specialty"><input className={input} value={evidence.specialty} onChange={(e) => setEvidence({ ...evidence, specialty: e.target.value })}/></Field><Field label="HTTPS source"><input type="url" className={input} value={evidence.url} onChange={(e) => setEvidence({ ...evidence, url: e.target.value })}/></Field><Field label="Version / date"><input className={input} value={evidence.version_or_date} onChange={(e) => setEvidence({ ...evidence, version_or_date: e.target.value })}/></Field><button className={button} disabled={busy}>Submit reference</button></form><div className="mt-4 space-y-2">{data.evidence.map((x) => <div key={x.id} className="rounded-lg border border-white/5 p-3"><p className="text-sm font-medium">{x.title}</p><p className="text-xs text-slate-500">{x.source_organization} · {x.version_or_date}</p><Badge tone="amber">{x.review_status}</Badge></div>)}</div></section>
      <section className={panel}>{contentHeader("Imaging and diagnostic workflow", "Metadata review only; no DICOM viewer or diagnostic AI is included.")}<div className="space-y-2">{data.imaging.map((x) => <div key={x.id} className="rounded-lg border border-white/5 p-3"><p className="text-sm font-medium">{x.modality} · {x.accession_number || "No accession"}</p><p className="text-xs text-slate-500">{x.study_date || "Date not recorded"} · {x.status}</p></div>)}</div></section>
    </div>
  </div>;

  const appointmentsView = <div className="grid gap-4 xl:grid-cols-[.8fr_1.2fr]">
    <form className={panel + " space-y-3"} onSubmit={(e) => { e.preventDefault(); run("create_appointment", appointment, "Appointment request created. Video session metadata is pending a connected provider."); setAppointment({ patient_record_id: "", patient_name: "", type: "in-person", specialty: "General physician", provider: "", date: "", time: "09:00" }); }}>
      <div><h2 className="text-lg font-semibold">Schedule a consultation</h2><p className="mt-1 text-sm text-slate-400">Create a facility appointment request.</p></div>
      <Field label="Existing patient (optional)"><select className={input} value={appointment.patient_record_id} onChange={(e) => { const p = data.patients.find((item) => item.id === e.target.value); setAppointment({ ...appointment, patient_record_id: e.target.value, patient_name: p?.patient_name || "" }); }}><option value="">Enter patient name manually</option>{data.patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} · {p.patient_name}</option>)}</select></Field>
      {!appointment.patient_record_id && <Field label="Patient name"><input required className={input} value={appointment.patient_name} onChange={(e) => setAppointment({ ...appointment, patient_name: e.target.value })}/></Field>}
      <Field label="Consultation type"><select className={input} value={appointment.type} onChange={(e) => setAppointment({ ...appointment, type: e.target.value })}><option value="in-person">In person</option><option value="video">Video (provider integration required)</option></select></Field>
      <Field label="Specialty"><select className={input} value={appointment.specialty} onChange={(e) => setAppointment({ ...appointment, specialty: e.target.value })}>{["General physician","Cardiology","Pediatrics","Dermatology","Orthopedics","Neurology","Other"].map((x) => <option key={x}>{x}</option>)}</select></Field>
      <Field label="Provider / clinician"><input className={input} value={appointment.provider} onChange={(e) => setAppointment({ ...appointment, provider: e.target.value })}/></Field>
      <div className="grid grid-cols-2 gap-3"><Field label="Date"><input required type="date" min={new Date().toISOString().slice(0,10)} className={input} value={appointment.date} onChange={(e) => setAppointment({ ...appointment, date: e.target.value })}/></Field><Field label="Time"><input required type="time" className={input} value={appointment.time} onChange={(e) => setAppointment({ ...appointment, time: e.target.value })}/></Field></div>
      <button className={button} disabled={busy}>Request appointment</button>
    </form>
    <section className={panel}><div className="mb-4"><h2 className="text-lg font-semibold">Appointment schedule</h2><p className="mt-1 text-sm text-slate-400">Organization-scoped appointment requests and confirmations.</p></div>
      <Table headers={["Patient", "Visit", "Scheduled", "Status", "Actions"]} empty="No appointments in this organization.">{data.appointments.map((x) => <tr key={x.id}><Cell><p className="font-medium">{x.patient_name}</p><p className="text-xs text-slate-500">{x.specialty || "General"}</p></Cell><Cell>{x.type}</Cell><Cell>{x.date} · {x.time}</Cell><Cell><Badge tone={x.status === "confirmed" ? "green" : x.status === "cancelled" ? "red" : "amber"}>{x.status}</Badge></Cell><Cell>{x.status === "requested" ? <div className="flex gap-1"><button className={button} disabled={busy} onClick={() => run("appointment_update", { id: x.id, status: "confirmed" }, "Appointment confirmed.")}>Confirm</button><button className={outline} disabled={busy} onClick={() => run("appointment_update", { id: x.id, status: "cancelled" }, "Appointment cancelled.")}>Cancel</button></div> : x.type === "video" && x.status === "confirmed" ? <button className={outline} disabled={busy || !x.patient_record_id} onClick={() => runIntegration("telehealth_create", { appointment_id: x.id }, "Telehealth session created; share its secure join link with the intended participants.")}>Create video session</button> : "—"}</Cell></tr>)}</Table>
      {integrationResult?.join_url && <div className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3"><p className="text-sm font-medium">Telehealth session ready</p><a className="mt-1 inline-block text-sm text-emerald-300 underline" href={integrationResult.join_url} target="_blank" rel="noopener noreferrer">Open secure provider session</a><p className="mt-1 text-xs text-slate-400">Share the session link only with the verified patient and clinician.</p></div>}
      <div className="mt-4">{notice("Video session creation calls the configured provider only for a confirmed patient-linked appointment with active telehealth consent. Provider authentication, secure media, identity verification and consent evidence must still be validated before live use.")}</div>
    </section>
  </div>;

  const analyticsView = <div className="space-y-4">
    <div><h2 className="text-lg font-semibold">Population health overview</h2><p className="mt-1 text-sm text-slate-400">Aggregate-only indicators based on up to 250 most-recent patient records. No patient-level records are exposed in the analyst view.</p></div>
    <div className="grid gap-3 sm:grid-cols-3"><Stat label="Recent records loaded" value={metrics.analytics?.registered_patients ?? metrics.patient_count ?? "—"} note="Latest 250 records at most" icon={Users}/><Stat label="Active in sample" value={metrics.analytics?.active_patients ?? "—"} note="Among loaded records" icon={Activity} tone="blue"/><Stat label="New in sample · 30d" value={metrics.analytics?.new_patients_30d ?? "—"} note="Among loaded records" icon={Activity} tone="amber"/></div>
    <section className={panel}><h3 className="font-semibold">Operational indicators</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-slate-400">Pending clinician review</p><p className="mt-2 text-2xl font-semibold">{metrics.pending_reviews ?? "—"}</p></div><div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-slate-400">Upcoming appointments</p><p className="mt-2 text-2xl font-semibold">{metrics.upcoming_appointments ?? "—"}</p></div><div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-slate-400">Open care tasks</p><p className="mt-2 text-2xl font-semibold">{metrics.open_tasks ?? "—"}</p></div><div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-slate-400">Open internal incidents</p><p className="mt-2 text-2xl font-semibold">{metrics.open_incidents ?? "—"}</p></div></div></section>
    {notice("These are operational counts, not risk scores or clinical outcome predictions. More advanced population health reporting requires approved definitions, data-quality review, appropriate de-identification and privacy controls.")}
  </div>;

  const operationsView = <div className="grid gap-4 xl:grid-cols-2">
    <form className={panel + " space-y-3"} onSubmit={(e) => { e.preventDefault(); run("create_task", { ...task, due_at: task.due_at ? new Date(task.due_at).toISOString() : "" }, "Follow-up task created."); setTask({ title: "", task_type: "follow_up", due_at: "", patient_record_id: "" }); }}>{contentHeader("Clinical tasks and care gaps", "Coordinate referrals, laboratory reviews and follow-ups.")}<Field label="Task title"><input required className={input} value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })}/></Field><Field label="Task type"><select className={input} value={task.task_type} onChange={(e) => setTask({ ...task, task_type: e.target.value })}><option value="follow_up">Follow-up</option><option value="lab_review">Lab review</option><option value="referral">Referral</option><option value="care_gap">Care gap</option><option value="other">Other</option></select></Field><Field label="Patient"><select className={input} value={task.patient_record_id} onChange={(e) => setTask({ ...task, patient_record_id: e.target.value })}><option value="">Organization-level</option>{data.patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} · {p.patient_name}</option>)}</select></Field><Field label="Due date"><input type="datetime-local" className={input} value={task.due_at} onChange={(e) => setTask({ ...task, due_at: e.target.value })}/></Field><button className={button} disabled={busy}>Create task</button></form>
    <form className={panel + " space-y-3"} onSubmit={(e) => { e.preventDefault(); run("create_incident", incident, "Internal incident logged. Dispatch is a separate, explicitly confirmed action."); setIncident({ incident_type: "medical", patient_name: "", location_description: "", notes: "" }); }}>{contentHeader("Internal emergency incident", "Record and coordinate a facility incident.")}{notice("This workflow does not contact emergency services, dispatch an ambulance or replace facility protocols.", true)}<Field label="Incident type"><select className={input} value={incident.incident_type} onChange={(e) => setIncident({ ...incident, incident_type: e.target.value })}><option value="medical">Medical</option><option value="fall">Fall</option><option value="missing_patient">Missing patient</option><option value="other">Other</option></select></Field><Field label="Patient / person"><input className={input} value={incident.patient_name} onChange={(e) => setIncident({ ...incident, patient_name: e.target.value })}/></Field><Field label="Location"><input className={input} value={incident.location_description} onChange={(e) => setIncident({ ...incident, location_description: e.target.value })}/></Field><Field label="Notes"><textarea rows="2" className={input} value={incident.notes} onChange={(e) => setIncident({ ...incident, notes: e.target.value })}/></Field><button className={button} disabled={busy}>Log incident</button></form>
    <section className={panel}>{contentHeader("Incident queue", "Facility response log.")}<div className="space-y-2">{data.incidents.map((x) => <div key={x.id} className="rounded-lg border border-white/5 p-3"><div className="flex justify-between gap-2"><p className="text-sm font-medium">{x.incident_type} · {x.patient_name || "Unspecified"}</p><Badge tone="red">{x.status}</Badge></div><p className="text-xs text-slate-500">{x.location_description} · {x.created_date ? new Date(x.created_date).toLocaleString() : ""}</p><div className="mt-2 flex flex-wrap items-center gap-2"><Badge tone={x.dispatch_status === "submitted" ? "green" : "amber"}>{x.dispatch_status || "not submitted"}</Badge>{caps.operations && <button className={outline} disabled={busy || x.dispatch_status === "submitted"} onClick={() => { if (window.confirm("Send this incident to the configured dispatch provider now? Confirm the details and destination.")) runIntegration("dispatch_incident", { incident_id: x.id, confirm_dispatch: true }, "Dispatch request accepted by the configured provider. Confirm real-world response separately."); }}>Submit dispatch</button>}</div></div>)}</div></section>
    <section className={panel}>{contentHeader("Care task board", "Follow-up work visible to your role.")}<div className="space-y-2">{data.tasks.map((x) => <div key={x.id} className="rounded-lg border border-white/5 p-3"><p className="text-sm font-medium">{x.title}</p><p className="text-xs text-slate-500">{x.patient_name || "Organization-level"} · {x.due_at ? new Date(x.due_at).toLocaleString() : "No due date"} · {x.status}</p></div>)}</div></section>
    <section className={panel + " xl:col-span-2"}>{contentHeader("Telehealth readiness", "Session tracking foundation; not an active video service.")}<p className="text-sm text-slate-300">A production telehealth connection still needs an approved video provider, server-issued join tokens, verified clinician identity, patient consent, secure media transport, session retention rules and integration testing. No video stream or dispatch service is created by this dashboard.</p></section>
  </div>;

  const pharmacyView = <div className="space-y-4">
    <section className={panel}>{contentHeader("Medication safety queue", "Prescriber-to-pharmacist review workflow. No drug interaction database is connected.")}<div className="mb-3 grid grid-cols-2 gap-3"><Stat label="Pending verification" value={metrics.pending_medication_verification ?? "—"} note="Awaiting pharmacist review" icon={Pill} tone="amber"/><Stat label="Medication records" value={data.medication_orders.length} note="Visible to your role" icon={ClipboardCheck}/></div><Table headers={["Patient", "Medicine", "Allergy check", "Interaction check", "Verification"]}>{data.medication_orders.map((x) => {
      const check = medChecks[x.id] || { allergy_check_status: x.allergy_check_status || "not_checked", interaction_check_status: x.interaction_check_status || "not_checked", pharmacist_notes: x.pharmacist_notes || "" };
      const safetyAssessment = data.medication_safety_assessments.find((item) => item.medication_order_id === x.id);
      const patchCheck = (field, value) => setMedChecks((old) => ({ ...old, [x.id]: { ...check, [field]: value } }));
      const hasIssue = check.allergy_check_status === "issue_flagged" || check.interaction_check_status === "issue_flagged";
      const ready = check.allergy_check_status !== "not_checked" && check.interaction_check_status !== "not_checked";
      return <tr key={x.id}><Cell>{x.patient_name || x.patient_record_id}</Cell><Cell>{x.medicine_name} · {x.strength}<div className="mt-2 flex flex-wrap items-center gap-2">{safetyAssessment && <Badge tone={safetyAssessment.overall_status === "alert" ? "red" : safetyAssessment.overall_status === "clear" ? "green" : "amber"}>Safety: {safetyAssessment.overall_status}</Badge>}<button type="button" className={outline} disabled={busy || !caps.pharmacy_verification} onClick={() => runIntegration("medication_safety_check", { medication_order_id: x.id }, "External medication-safety assessment received for pharmacist review.")}>Run safety check</button></div>{safetyAssessment?.alerts_json && <p className="mt-1 text-xs text-amber-200">{(() => { try { return JSON.parse(safetyAssessment.alerts_json).map((item) => item.summary).filter(Boolean).join(" · "); } catch { return "Provider alert details are stored; unable to parse display summary."; } })()}</p>}</Cell><Cell><select className={input} value={check.allergy_check_status} onChange={(e) => patchCheck("allergy_check_status", e.target.value)}><option value="not_checked">Not checked</option><option value="reviewed_no_issue">Reviewed · no issue</option><option value="issue_flagged">Issue identified</option></select></Cell><Cell><select className={input} value={check.interaction_check_status} onChange={(e) => patchCheck("interaction_check_status", e.target.value)}><option value="not_checked">Not checked</option><option value="reviewed_no_issue">Reviewed · no issue</option><option value="issue_flagged">Issue identified</option></select><textarea className={input + " mt-2"} rows="1" placeholder="Review notes" value={check.pharmacist_notes} onChange={(e) => patchCheck("pharmacist_notes", e.target.value)}/></Cell><Cell>{x.verification_status === "pending" ? <button className={hasIssue ? outline : button} disabled={busy || !ready || !caps.pharmacy_verification} onClick={() => run("medication_verify", { id: x.id, verification_status: hasIssue ? "rejected" : "verified", allergy_check_status: check.allergy_check_status, interaction_check_status: check.interaction_check_status, pharmacist_notes: check.pharmacist_notes }, hasIssue ? "Medication order flagged for prescriber review." : "Pharmacist verification recorded.")}>{!caps.pharmacy_verification ? "Pharmacist only" : hasIssue ? "Flag issue" : "Confirm review"}</button> : <Badge tone={x.verification_status === "verified" ? "green" : "red"}>{x.verification_status}</Badge>}</Cell></tr>;
    })}</Table></section>
    {caps.clinical_reviews && <form className={panel + " space-y-3"} onSubmit={(e) => { e.preventDefault(); run("create_medication_order", medication, "Prescription request sent to the pharmacist queue."); setMedication({ patient_record_id: "", medicine_name: "", rxnorm_cui: "", strength: "", dosage_instructions: "", prescription_reference: "" }); }}>{contentHeader("Create medication request", "Prescriber entry; pharmacist verification is required before dispensing.")}<Field label="Patient"><select required className={input} value={medication.patient_record_id} onChange={(e) => setMedication({ ...medication, patient_record_id: e.target.value })}><option value="">Select patient</option>{data.patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} · {p.patient_name}</option>)}</select></Field><Field label="Medicine name"><input required className={input} value={medication.medicine_name} onChange={(e) => setMedication({ ...medication, medicine_name: e.target.value, rxnorm_cui: "" })}/></Field>{medication.rxnorm_cui && <p className="text-xs text-emerald-300">Selected RxNorm CUI: {medication.rxnorm_cui}</p>}<Field label="Strength"><input className={input} value={medication.strength} onChange={(e) => setMedication({ ...medication, strength: e.target.value })}/></Field><Field label="Prescription reference"><input className={input} value={medication.prescription_reference} onChange={(e) => setMedication({ ...medication, prescription_reference: e.target.value })}/></Field><Field label="Dosage instructions exactly as prescribed"><textarea rows="2" className={input} value={medication.dosage_instructions} onChange={(e) => setMedication({ ...medication, dosage_instructions: e.target.value })}/></Field><button className={button} disabled={busy}>Submit to pharmacist</button></form>}
    {notice("Only mark checks as reviewed after a qualified pharmacist verifies a current, validated reference. External decision-support results are advisory and never auto-verify a prescription.", true)}
    {integrationResult?.assessment && <section className={panel + " space-y-3"}>
      {contentHeader("External medication-safety assessment", "Provider response for pharmacist review only.")}
      <div className="flex flex-wrap items-center gap-2"><Badge tone={integrationResult.assessment.overall_status === "alert" ? "red" : integrationResult.assessment.overall_status === "clear" ? "green" : "amber"}>{integrationResult.assessment.overall_status}</Badge><span className="text-xs text-slate-400">{integrationResult.assessment.provider || "Configured provider"} · {integrationResult.assessment.provider_version || "Version not supplied"}</span></div>
      <div className="grid gap-2 sm:grid-cols-2"><p className="text-sm">Allergy status: <strong>{integrationResult.assessment.allergy_status}</strong></p><p className="text-sm">Interaction status: <strong>{integrationResult.assessment.interaction_status}</strong></p></div>
      {integrationResult.assessment.alerts?.length > 0 ? <div className="space-y-2">{integrationResult.assessment.alerts.map((alert, index) => <div key={index} className="rounded-lg border border-amber-400/20 p-3"><div className="flex flex-wrap gap-2"><Badge tone={alert.severity === "critical" || alert.severity === "high" ? "red" : "amber"}>{alert.severity}</Badge><span className="text-xs text-slate-400">{alert.type}</span></div><p className="mt-1 text-sm">{alert.summary}</p>{alert.reference && <p className="mt-1 break-all text-xs text-slate-500">{alert.reference}</p>}</div>)}</div> : <p className="text-xs text-slate-400">No alert text was returned. A clear or indeterminate result is still subject to pharmacist review.</p>}
    </section>}
    <section className={panel + " space-y-3"}>
      {contentHeader("RxNorm medicine terminology lookup", "Normalize medicine names and find candidate RxCUIs. This is not an interaction or allergy check.")}
      <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); const result = await runIntegration("rxnorm_lookup", { term: rxnormTerm }, "RxNorm terminology search completed."); setRxnormCandidates(result?.candidates || []); }}>
        <input className={input + " min-w-[180px] flex-1"} value={rxnormTerm} onChange={(e) => setRxnormTerm(e.target.value)} placeholder="Enter medicine name"/>
        <button className={button} disabled={busy || rxnormTerm.trim().length < 2}>Find RxNorm match</button>
      </form>
      {rxnormCandidates.length > 0 && <Table headers={["Medicine concept", "RxCUI", "Match score", "Action"]}>{rxnormCandidates.map((item) => <tr key={item.rxcui}><Cell>{item.name}</Cell><Cell>{item.rxcui}</Cell><Cell>{item.score ?? "—"}</Cell><Cell><button type="button" className={outline} onClick={() => setMedication((old) => ({ ...old, medicine_name: item.name, rxnorm_cui: item.rxcui }))}>Use in prescription</button></Cell></tr>)}</Table>}
      <p className="text-xs text-slate-500">RxNorm terminology mapping is not a clinical decision-support result. NEXORA does not use the discontinued RxNav drug-interaction service.</p>
    </section>
  </div>;

  const integrationsView = <div className="space-y-4">
    {notice("Configure HTTPS partner endpoints and reference backend-only secrets by name. Never paste a token or password here. Live endpoint hostnames must be added to NEXORA_ALLOWED_INTEGRATION_HOSTS in Base44 backend secrets.")}
    <form className={panel + " space-y-3"} onSubmit={async (e) => { e.preventDefault(); const result = await runIntegration("configure_integration", integration, "Integration configuration saved. Run a health probe before using it."); if (result) setIntegration({ integration_key: "ehr_fhir", display_name: "", standard: "HL7 FHIR R4", endpoint_url: "", secret_env_key: "" }); }}>
      {contentHeader("Configure partner integration", "EHR/FHIR, ABDM adapter, LIS, PACS/DICOMweb, telehealth, medication safety, wearable gateway or emergency dispatch.")}
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Integration"><select className={input} value={integration.integration_key} onChange={(e) => setIntegration({ ...integration, integration_key: e.target.value })}>
          <option value="ehr_fhir">Hospital EHR / FHIR</option><option value="abdm_abha">ABDM / ABHA adapter</option><option value="hl7_v2">HL7 v2 interface engine</option><option value="lis">Laboratory (FHIR / LIS adapter)</option><option value="pacs">Imaging / PACS (DICOMweb)</option><option value="terminology_service">SNOMED CT / LOINC terminology service</option><option value="nhcx">NHCX claims exchange</option><option value="payment_gateway">Payment gateway</option><option value="insurer_claims">Insurer claims adapter</option><option value="telehealth">Telehealth provider adapter</option><option value="pharmacy">Medication safety provider</option><option value="wearable_vendor">Wearable vendor adapter</option><option value="analytics">Analytics warehouse</option><option value="emergency_dispatch">Emergency dispatch adapter</option>
        </select></Field>
        <Field label="Display name"><input required className={input} value={integration.display_name} onChange={(e) => setIntegration({ ...integration, display_name: e.target.value })}/></Field>
        <Field label="Standard / protocol"><input className={input} value={integration.standard} onChange={(e) => setIntegration({ ...integration, standard: e.target.value })}/></Field>
        <Field label="HTTPS base endpoint"><input required type="url" className={input} value={integration.endpoint_url} onChange={(e) => setIntegration({ ...integration, endpoint_url: e.target.value })}/></Field>
        <Field label="Backend secret variable name (optional)"><input className={input} value={integration.secret_env_key} onChange={(e) => setIntegration({ ...integration, secret_env_key: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_") })} placeholder="NEXORA_INTEGRATION_HOSPITAL_A"/></Field>
      </div>
      <p className="text-xs text-slate-500">Store the actual token in Base44 backend secrets. The database stores only the variable name, which must begin with NEXORA_INTEGRATION_.</p>
      <button className={button} disabled={busy}>Save integration</button>
    </form>
    <Table headers={["Integration", "Standard", "Endpoint", "Status", "Last test", "Action"]}>{data.integrations.map((x) => <tr key={x.id}>
      <Cell>{x.display_name}</Cell><Cell>{x.standard}</Cell><Cell><span className="break-all text-xs">{x.endpoint_url || "Not set"}</span></Cell>
      <Cell><Badge tone={x.status === "connected" ? "green" : x.status === "error" ? "red" : "amber"}>{x.status}</Badge></Cell>
      <Cell>{x.last_sync_at ? new Date(x.last_sync_at).toLocaleString() : "Never"}</Cell>
      <Cell><button className={outline} disabled={busy} onClick={() => runIntegration("integration_test", { integration_id: x.id }, "Integration health probe completed.")}>Test</button></Cell>
    </tr>)}</Table>
    <section className={panel + " space-y-3"}>
      {contentHeader("Integration reliability history", "Recent health probes and partner adapter calls. The sample is limited to the latest 100 events; it is not an uptime SLA.")}
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Recorded calls" value={metrics.integration_health?.sample_size ?? 0} note="Latest 100 events at most" icon={Activity}/>
        <Stat label="Success rate" value={metrics.integration_health?.success_rate == null ? "—" : metrics.integration_health.success_rate + "%"} note="Observed sample only" icon={CheckCircle2} tone={metrics.integration_health?.success_rate >= 95 ? "green" : "amber"}/>
        <Stat label="Average latency" value={metrics.integration_health?.average_duration_ms == null ? "—" : metrics.integration_health.average_duration_ms + " ms"} note="Across recorded events" icon={Database}/>
      </div>
      <Table headers={["Checked", "Integration", "Operation", "Result", "HTTP", "Duration"]} empty="No integration events recorded yet. Run a connection test or use a configured partner adapter.">
        {(data.integration_health_events || []).map((event) => <tr key={event.id}>
          <Cell>{event.checked_at ? new Date(event.checked_at).toLocaleString() : "—"}</Cell>
          <Cell>{event.integration_key}</Cell><Cell>{event.operation}</Cell>
          <Cell><Badge tone={event.outcome === "success" ? "green" : "red"}>{event.outcome}</Badge>{event.failure_code ? <p className="mt-1 text-[11px] text-slate-500">{event.failure_code}</p> : null}</Cell>
          <Cell>{event.status_code ?? "—"}</Cell><Cell>{event.duration_ms ?? "—"} ms</Cell>
        </tr>)}
      </Table>
    </section>
    <section className={panel + " space-y-3"}>
      {contentHeader("FHIR R4 exchange and PACS study lookup", "Import supported clinical resources, export a patient collection, sync it to the EHR using a FHIR transaction, or query DICOMweb study metadata.")}
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Patient for FHIR / PACS actions"><select className={input} value={pacsPatientId} onChange={(e) => setPacsPatientId(e.target.value)}><option value="">Select patient</option>{data.patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} · {p.patient_name}</option>)}</select></Field>
        <div className="flex flex-wrap items-end gap-2">
          <button type="button" className={button} disabled={busy || !pacsPatientId} onClick={() => runIntegration("fhir_sync_patient", { patient_record_id: pacsPatientId }, "FHIR transaction sent to the configured EHR.")}>Sync to EHR</button>
          <button type="button" className={outline} disabled={busy || !pacsPatientId} onClick={async () => { const result = await runIntegration("pacs_search", { patient_record_id: pacsPatientId }, "PACS study search completed."); setPacsStudies(result?.studies || []); }}>Search PACS</button>
        </div>
      </div>
      {pacsStudies.length > 0 && <Table headers={["Study date", "Modality", "Accession", "Description"]}>{pacsStudies.map((study, index) => <tr key={study.study_instance_uid || index}><Cell>{study.study_date}</Cell><Cell>{study.modality}</Cell><Cell>{study.accession_number}</Cell><Cell>{study.description}</Cell></tr>)}</Table>}
      {integrationResult?.message && <p className="text-xs text-slate-400">{integrationResult.message}</p>}
    </section>
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{[
      ["FHIR R4", "Multi-resource import, encrypted resource store, collection export and server-side transaction sync."],
      ["PACS / DICOMweb", "QIDO-RS study metadata search; no diagnostic image viewer or AI interpretation."],
      ["ABDM / ABHA", "API adapter onboarding only; official sandbox, HIP/HIU workflows, consent artefacts and certification remain mandatory."],
      ["Telehealth", "Provider adapter creates a session only after a confirmed appointment and active telehealth consent."],
      ["Medication safety", "RxNorm term normalization plus a configurable, licensed external clinical decision-support provider."],
      ["Dispatch", "Configured dispatch adapter is called only after explicit human confirmation; provider acknowledgement is separate."]
    ].map(([title, detail]) => <div key={title} className={panel}><h3 className="font-semibold">{title}</h3><p className="mt-2 text-xs text-slate-400">{detail}</p><Badge tone="amber">Partner setup required</Badge></div>)}</div>
  </div>;

  const devicesView = <div className="space-y-4">
    {caps.device_admin && <form className={panel + " space-y-3"} onSubmit={(e) => { e.preventDefault(); run("create_device", device, "Device registered. Assign active remote-monitoring consent before the device sends readings."); setDevice({ device_name: "", device_type: "pulse_oximeter", source_protocol: "bluetooth_le", patient_record_id: "" }); }}>
      {contentHeader("Register remote-monitoring device", "Register device metadata; signed data ingestion is provided through the DeviceIngest gateway.")}
      <div className="grid gap-3 md:grid-cols-2"><Field label="Device name"><input required className={input} value={device.device_name} onChange={(e) => setDevice({ ...device, device_name: e.target.value })}/></Field><Field label="Device type"><select className={input} value={device.device_type} onChange={(e) => setDevice({ ...device, device_type: e.target.value })}>{["pulse_oximeter", "blood_pressure", "glucose_meter", "wearable", "ecg", "other"].map((x) => <option key={x} value={x}>{x.replaceAll("_", " ")}</option>)}</select></Field><Field label="Source protocol"><select className={input} value={device.source_protocol} onChange={(e) => setDevice({ ...device, source_protocol: e.target.value })}><option value="bluetooth_le">Bluetooth LE</option><option value="fhir">FHIR</option><option value="vendor_api">Vendor API</option><option value="manual">Manual</option></select></Field><Field label="Patient (optional)"><select className={input} value={device.patient_record_id} onChange={(e) => setDevice({ ...device, patient_record_id: e.target.value })}><option value="">Unassigned</option>{data.patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} · {p.patient_name}</option>)}</select></Field></div>
      <button className={button} disabled={busy}>Register device</button>
    </form>}
    <section className={panel}>{contentHeader("Registered devices", "Device inventory visible to patient-care roles. Only administrators can register new devices.")}<Table headers={["Device", "Type", "Protocol", "Patient", "Status", "Last seen"]}>{data.devices.map((x) => <tr key={x.id}><Cell>{x.device_name}</Cell><Cell>{x.device_type}</Cell><Cell>{x.source_protocol}</Cell><Cell>{data.patients.find((p) => p.id === x.patient_record_id)?.patient_name || "Assigned patient"}</Cell><Cell><Badge tone={x.status === "connected" ? "green" : "amber"}>{x.status}</Badge></Cell><Cell>{x.last_seen_at ? new Date(x.last_seen_at).toLocaleString() : "Never"}</Cell></tr>)}</Table></section>
    <section className={panel}>{contentHeader("Recent device observations", "Up to 250 recent organization-scoped vital readings; values are source-labelled and are not diagnoses.")}<Table headers={["Observed", "Patient", "Device", "Measurement", "Value", "Source"]}>{data.vitals.map((x) => <tr key={x.id}><Cell>{x.observed_at ? new Date(x.observed_at).toLocaleString() : x.created_date ? new Date(x.created_date).toLocaleString() : "—"}</Cell><Cell>{data.patients.find((p) => p.id === x.patient_record_id)?.patient_name || "Assigned patient"}</Cell><Cell>{data.devices.find((d) => d.id === x.device_connection_id)?.device_name || "External / manual"}</Cell><Cell>{String(x.type || "").replaceAll("_", " ")}</Cell><Cell>{x.value ?? "—"} {x.unit || ""}</Cell><Cell><Badge>{x.source || "unknown"}</Badge></Cell></tr>)}</Table></section>
    {notice("The signed gateway validates HMAC-SHA256, replay window, device assignment, remote-monitoring consent, deduplication and basic technical ranges. It does not continuously monitor patients, issue clinical alerts or validate device accuracy.")}
  </div>;

  const governanceView = <div className="space-y-4">
    {caps.staff && <section className={panel + " space-y-3"}><form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run("staff_invite", staff, "Invited staff profile created. Account invitation is a separate identity-management step."); setStaff({ user_id: "", display_name: "", email: "", role: "clinician", specialty: "" }); }}>{contentHeader("Staff access administration", "Provision existing authenticated users. Roles cannot be self-selected.")}{notice("Only enter a user ID that has been verified by your hospital administrator. The first hospital administrator must be seeded by a trusted Base44 operator.")}<div className="grid gap-3 md:grid-cols-2"><Field label="Existing user ID"><input required className={input} value={staff.user_id} onChange={(e) => setStaff({ ...staff, user_id: e.target.value })}/></Field><Field label="Display name"><input className={input} value={staff.display_name} onChange={(e) => setStaff({ ...staff, display_name: e.target.value })}/></Field><Field label="Email"><input type="email" className={input} value={staff.email} onChange={(e) => setStaff({ ...staff, email: e.target.value })}/></Field><Field label="Role"><select className={input} value={staff.role} onChange={(e) => setStaff({ ...staff, role: e.target.value })}>{roles.map((r) => <option key={r} value={r}>{r.replaceAll("_", " ")}</option>)}</select></Field><Field label="Specialty"><input className={input} value={staff.specialty} onChange={(e) => setStaff({ ...staff, specialty: e.target.value })}/></Field></div><button className={button} disabled={busy}>Create invited profile</button></form><Table headers={["Name", "Email", "Role", "Status", "Action"]}>{data.staff.map((x) => <tr key={x.id}><Cell>{x.display_name || x.id}</Cell><Cell>{x.email}</Cell><Cell>{x.role}</Cell><Cell><Badge tone={x.status === "active" ? "green" : "amber"}>{x.status}</Badge></Cell><Cell><button className={outline} disabled={busy || x.status === "active"} onClick={() => run("staff_status", { id: x.id, status: "active" }, "Staff membership activated.")}>Activate</button> <button className={outline} disabled={busy || x.status === "suspended"} onClick={() => run("staff_status", { id: x.id, status: "suspended" }, "Staff membership suspended.")}>Suspend</button></Cell></tr>)}</Table></section>}
    <section className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Audit event log</h3><p className="text-xs text-slate-500">Application-level activity. Not a tamper-proof regulatory audit vault.</p></div>{caps.audit && <button className={outline} onClick={() => { const rows = ["time,actor,role,action,resource,id", ...data.audit_events.map((x) => [x.occurred_at,x.actor_user_id,x.actor_role,x.action,x.resource_type,x.resource_id].map((v) => '"' + String(v || "").replaceAll('"', '""') + '"').join(","))]; const url = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" })); const a = document.createElement("a"); a.href = url; a.download = "nexora-audit.csv"; a.click(); URL.revokeObjectURL(url); }}><ArrowDownToLine className="h-4 w-4"/>Export CSV</button>}</div>{caps.audit ? <div className="mt-3"><Table headers={["Time", "Actor", "Role", "Action", "Resource"]}>{data.audit_events.map((x) => <tr key={x.id}><Cell>{x.occurred_at ? new Date(x.occurred_at).toLocaleString() : ""}</Cell><Cell>{x.actor_user_id}</Cell><Cell>{x.actor_role}</Cell><Cell>{x.action}</Cell><Cell>{x.resource_type} · {x.resource_id}</Cell></tr>)}</Table></div> : <p className="mt-3 text-sm text-slate-400">Audit records are restricted to hospital administrators.</p>}</section>
    <section className={panel}>{contentHeader("Security and compliance checklist", "Complete before real patient data or live clinical use.")}<div className="grid gap-3 md:grid-cols-2">{["Set entity-level tenant isolation and prevent direct client access to clinical entities.","Seed the initial administrator through a trusted operator; prohibit self-service role escalation.","Configure MFA/SSO, identity proofing, offboarding and periodic access reviews.","Use encryption, backups, key rotation, a secrets manager and incident response.","Enable tamper-resistant audit retention and monitor privileged access.","Complete privacy impact assessment, patient notice, consent withdrawal and retention controls.","Validate ABDM/FHIR profiles and complete official sandbox and partner conformance tests.","Validate clinical AI intended use, performance, bias, human factors and change management.","Perform penetration testing, vulnerability scanning and disaster-recovery exercises.","Obtain regulatory assessment before clinical triage, diagnosis or treatment claims."].map((s) => <div key={s} className="flex items-start gap-2 text-sm text-slate-300"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300"/>{s}</div>)}</div></section>
{caps.staff && <section className={panel + " space-y-3"}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run("create_privacy_request", privacyForm, "Privacy request entered into the administrator queue."); setPrivacyForm({ patient_record_id: "", request_type: "access", requester_name: "", requester_contact: "", description: "" }); }}>
        <div><h3 className="font-semibold">Privacy request register</h3><p className="mt-1 text-xs text-slate-500">Manually register access, export, correction, deletion and consent-withdrawal requests received by the hospital.</p></div>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Request type"><select className={input} value={privacyForm.request_type} onChange={(e) => setPrivacyForm({ ...privacyForm, request_type: e.target.value })}><option value="access">Access</option><option value="export">Export</option><option value="correction">Correction</option><option value="deletion">Deletion</option><option value="withdraw_consent">Withdraw consent</option><option value="other">Other</option></select></Field>
          <Field label="Related patient"><select className={input} value={privacyForm.patient_record_id} onChange={(e) => setPrivacyForm({ ...privacyForm, patient_record_id: e.target.value })}><option value="">Not linked</option>{data.patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} · {p.patient_name}</option>)}</select></Field>
          <Field label="Requester name"><input className={input} value={privacyForm.requester_name} onChange={(e) => setPrivacyForm({ ...privacyForm, requester_name: e.target.value })}/></Field>
          <Field label="Requester contact"><input className={input} value={privacyForm.requester_contact} onChange={(e) => setPrivacyForm({ ...privacyForm, requester_contact: e.target.value })}/></Field>
        </div>
        <Field label="Request details"><textarea rows="2" className={input} value={privacyForm.description} onChange={(e) => setPrivacyForm({ ...privacyForm, description: e.target.value })}/></Field>
        <button className={button} disabled={busy}>Register privacy request</button>
      </form>
      <Table headers={["Type", "Requester", "Status", "Created", "Delivery / resolution note", "Action"]} empty="No privacy requests recorded.">{data.privacy_requests.map((x) => {
        const isExport = ["access", "export"].includes(x.request_type);
        const note = privacyResolutionNotes[x.id] || "";
        const canComplete = x.status === "in_review" && note.trim().length >= (isExport ? 30 : 1) && (!isExport || Boolean(x.export_package_generated_at));
        return <tr key={x.id}>
          <Cell>{x.request_type}</Cell><Cell>{x.requester_name || x.requester_contact || "Not supplied"}</Cell>
          <Cell><Badge tone={x.status === "completed" ? "green" : "amber"}>{x.status}</Badge>{x.export_package_generated_at && <p className="mt-1 text-[11px] text-slate-500">Package prepared {new Date(x.export_package_generated_at).toLocaleDateString()}</p>}</Cell>
          <Cell>{x.requested_at ? new Date(x.requested_at).toLocaleDateString() : "—"}</Cell>
          <Cell><textarea rows="2" className={input} value={note} onChange={(e) => setPrivacyResolutionNotes((old) => ({ ...old, [x.id]: e.target.value }))} placeholder={isExport ? "After secure delivery, record the channel and date (minimum 30 characters)." : "Record actual resolution details."}/></Cell>
          <Cell><div className="flex min-w-[150px] flex-wrap gap-1">
            <button className={outline} disabled={busy || x.status === "in_review" || x.status === "completed"} onClick={() => run("privacy_request_update", { id: x.id, status: "in_review" }, "Request moved to review.")}>Review</button>
            {isExport && <button className={outline} disabled={busy || x.status !== "in_review" || !x.patient_record_id || exportingPrivacyRequestId === x.id} onClick={() => preparePrivacyExport(x)}>{exportingPrivacyRequestId === x.id ? "Preparing…" : "Prepare export"}</button>}
            <button className={button} disabled={busy || !canComplete} onClick={() => run("privacy_request_update", { id: x.id, status: "completed", resolution_note: note }, "Privacy request completion recorded. Preserve the actual delivery record.")}>Complete</button>
          </div></Cell>
        </tr>;
      })}</Table>
    </section>}
    </div>;

  if (!orgId) return <div className="min-h-full bg-[#080e0d] px-4 py-8 text-slate-100 md:px-8"><div className="mx-auto max-w-xl"><div className="mb-6 border-b border-white/10 pb-5"><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-emerald-300"><Building2 className="h-4 w-4"/>NEXORA Enterprise</p><h1 className="mt-2 text-3xl font-semibold">Healthcare Operations</h1><p className="mt-2 text-sm text-slate-400">Enter your organization's workspace ID. Your active staff membership is checked by the backend.</p></div><form className={panel + " space-y-3"} onSubmit={(e) => { e.preventDefault(); setOrgId(orgDraft.trim()); }}><Field label="Organization ID"><input required className={input} value={orgDraft} onChange={(e) => setOrgDraft(e.target.value)} placeholder="Provided by your hospital administrator"/></Field><button className={button}>Continue to workspace</button>{notice("Knowing an organization ID does not grant access. You need an active HospitalStaff membership. An operator must create the Organization and provision the first hospital administrator in trusted Base44 administration tools.")}</form></div></div>;

  return <div className="min-h-full bg-[#080e0d] px-3 py-5 text-slate-100 md:px-6 md:py-8"><div className="mx-auto max-w-[1500px]"><header className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-5"><div><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-emerald-300"><Hospital className="h-4 w-4"/>Enterprise workspace</p><h1 className="mt-2 text-2xl font-semibold md:text-3xl">Healthcare Operations</h1><p className="mt-1 text-sm text-slate-400">{workspace?.organization_name || "Organization"} · {workspace?.staff?.display_name || "Staff"} · {(workspace?.staff?.role || "").replaceAll("_", " ")}</p></div><div className="flex flex-wrap gap-2"><button className={outline} onClick={() => navigate("/hospital-operations?org=" + encodeURIComponent(orgId))}><Building2 className="h-4 w-4"/>Open HIS Core</button><button className={outline} onClick={refresh} disabled={loading}><RefreshCw className={"h-4 w-4 " + (loading ? "animate-spin" : "")}/>Refresh</button></div></header>
    <nav className="mb-5 flex gap-2 overflow-x-auto pb-1">{nav.filter((x) => x[3]).map(([id, label, Icon]) => <button key={id} onClick={() => setTab(id)} className={"inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm " + (tab === id ? "bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-400/20" : "bg-white/[0.035] text-slate-400 hover:text-white")}><Icon className="h-4 w-4"/>{label}</button>)}</nav>
    {error && <div className="mb-3">{notice(error, true)}</div>}{message && <p className="mb-3 rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-sm text-emerald-200">{message}</p>}
    {loading ? <div className="py-20 text-center text-sm text-slate-400">Loading organization workspace…</div> : tab === "overview" ? overview : tab === "patients" ? patientView : tab === "appointments" ? appointmentsView : tab === "clinical" ? clinicalView : tab === "operations" ? operationsView : tab === "analytics" ? analyticsView : tab === "pharmacy" ? pharmacyView : tab === "integrations" ? integrationsView : tab === "devices" ? devicesView : governanceView}
    <footer className="mt-6 flex flex-wrap justify-between gap-2 border-t border-white/10 pt-4 text-[11px] text-slate-500"><span>Organization-scoped access · {workspace?.staff?.role}</span><button className="underline" onClick={() => { setOrgId(""); setOrgDraft(""); setWorkspace(null); setData(initialData); }}>Switch organization</button></footer>
  </div></div>;
}
