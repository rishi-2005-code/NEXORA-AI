import { useCallback, useEffect, useRef, useState } from "react";
import { ShieldCheck, HeartPulse, Activity, Footprints, PersonStanding, Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import PullToRefresh from "@/components/PullToRefresh";
import VitalHistoryChart from "@/components/VitalHistoryChart";
import NativeWatchConnect from "@/components/NativeWatchConnect";
import { normalizeVital, summarizeVitals, VITAL_UNITS as UNITS } from "@/lib/vitalHistory.mjs";

const QUICK = {
  heart_rate: [60, 72, 80, 100, 120],
  spo2: [98, 95, 92],
  steps: [3000, 5000, 8000, 10000],
};

const ICONS = { heart_rate: HeartPulse, spo2: Activity, steps: Footprints, fall: PersonStanding };

export default function Watch() {
  const [subject, setSubject] = useState("human");
  // Remount on subject changes to reset history, inputs and BLE connection.
  return <SubjectWatch key={subject} subject={subject} setSubject={setSubject} />;
}

function SubjectWatch({ subject, setSubject }) {
  const { toast } = useToast();
  const [fallArmed, setFallArmed] = useState(false);
  const [hr, setHr] = useState("");
  const [spo2, setSpo2] = useState("");
  const [vitals, setVitals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const mounted = useRef(false);
  const request = useRef(0);
  const saveLock = useRef(false);

  const loadVitals = useCallback(async () => {
    if (!mounted.current) return;
    const id = ++request.current;
    setLoading(true);
    setLoadError(false);
    try {
      const list = await base44.entities.Vital.filter({ subject }, "-created_date", 30);
      if (mounted.current && id === request.current) {
        setVitals(list.filter(v => v.subject === subject));
      }
    } catch {
      if (mounted.current && id === request.current) setLoadError(true);
    } finally {
      if (mounted.current && id === request.current) setLoading(false);
    }
  }, [subject]);

  useEffect(() => {
    mounted.current = true;
    loadVitals();
    return () => {
      mounted.current = false;
      request.current++;
    };
  }, [loadVitals]);

  const logVital = async (type, input, source = "manual") => {
    if (saveLock.current) return;
    const reading = normalizeVital(type, input);
    if (!reading) {
      toast({ title: "Invalid reading", description: "Enter a valid numeric reading for this metric.", variant: "destructive" });
      return;
    }
    saveLock.current = true;
    setSaving(true);
    try {
      await base44.entities.Vital.create({ subject, ...reading, source });
      if (mounted.current) {
        await loadVitals();
        if (mounted.current) toast({ title: type === "fall" ? "Fall event logged" : "Reading saved" });
      }
    } catch {
      if (mounted.current) toast({ title: "Save failed", description: "Your reading was not confirmed. Check your connection and history before retrying.", variant: "destructive" });
    } finally {
      saveLock.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const summary = summarizeVitals(vitals, subject);

  return (
    <PullToRefresh onRefresh={loadVitals}>
      <div className="px-4 pt-4 pb-6 space-y-5 max-w-2xl mx-auto">
        <div>
          <h2 className="text-2xl font-bold">Smartwatch</h2>
          <p className="text-white/50 text-sm">Connect via Bluetooth to view live heart rate, or log vitals manually.</p>
          
        </div>

        <div className="flex bg-neutral-900 rounded-full p-1 w-56 select-none">
          {["human", "Pet collar"].map((s, i) => {
            const key = i === 0 ? "human" : "pet";
            return (
              <button key={s} disabled={saving} onClick={() => setSubject(key)} className={`flex-1 py-2 rounded-full text-sm font-semibold transition ${subject === key ? "bg-[#2c5e4a] text-white" : "text-white/50"}`}>{s}</button>
            );
          })}
        </div>
        
      <NativeWatchConnect saving={saving} onSaveReading={(value) => logVital("heart_rate", value, "watch")} />
        
        {/* Quick add */}
        <section className="space-y-3">
          <h3 className="font-semibold flex items-center gap-2"><Plus className="w-4 h-4 text-[#8fb347]" /> Quick add</h3>
          {Object.entries(QUICK).map(([type, vals]) => {
            const Icon = ICONS[type];
            return (
              <div key={type} className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs text-white/60 w-24 shrink-0 capitalize">
                  <Icon className="w-4 h-4" /> {type.replace("_", " ")}
                </div>
                <div className="flex flex-wrap gap-2">
                  {vals.map((v) => (
                    <button key={v} disabled={saving} onClick={() => logVital(type, v)}
                      className="px-3 py-1.5 rounded-full bg-neutral-900 border border-neutral-800 text-sm text-white/85 active:scale-90 hover:border-[#418E66]/60 transition">
                      {v}<span className="text-white/40 text-xs ml-1">{UNITS[type]}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          <button disabled={saving} onClick={() => logVital("fall", 1)} className="w-full py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm font-semibold flex items-center justify-center gap-2 active:scale-95 transition">
            <PersonStanding className="w-4 h-4" /> Log fall event
          </button>
        </section>

        {/* Manual entry */}
        <section className="grid grid-cols-2 gap-3">
          {[
            { label: "heart_rate", val: hr, set: setHr, icon: HeartPulse, unit: "bpm" },
            { label: "spo2", val: spo2, set: setSpo2, icon: Activity, unit: "%" },
          ].map(({ label, val, set, icon: Icon, unit }) => (
            <div key={label} className="rounded-2xl border border-neutral-800 p-4">
              <div className="flex items-center gap-2 text-white/60 text-xs capitalize"><Icon className="w-4 h-4" /> {label.replace("_", " ")}</div>
              <div className="flex items-center justify-between mt-2">
                <input type="number" aria-label={label.replace("_", " ")} step={label === "spo2" ? "any" : "1"} value={val} onChange={(e) => set(e.target.value)} className="w-20 bg-transparent text-2xl font-bold outline-none" />
                <button aria-label={`Save ${label.replace("_", " ")}`} disabled={saving} onClick={() => logVital(label, val)} className="w-9 h-9 rounded-full bg-[#418E66] grid place-items-center active:scale-90 transition">
                  <span className="text-white text-sm">✓</span>
                </button>
              </div>
              <span className="text-xs text-white/40">{unit}</span>
            </div>
          ))}
        </section>

        {/* Descriptive statistics for the loaded history only. */}
        <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 space-y-3">
          <h3 className="font-semibold">Health history summary</h3>
          <p className="text-xs text-white/60">Based on up to 30 recent saved readings for {subject === "human" ? "human" : "pet"}; not a diagnosis or alert system.</p>
          {loading ? <p className="text-sm text-white/50" role="status">Loading history…</p> :
           loadError ? <div className="space-y-2"><p role="alert" className="text-sm text-red-300">Could not refresh history.</p><button type="button" onClick={loadVitals} className="text-sm underline">Retry</button></div> :
           summary.count === 0 ? <p className="text-sm text-white/50">No valid saved readings yet.</p> :
           <div className="grid grid-cols-2 gap-3">
             {[["heart_rate", "Heart rate"], ["spo2", "SpO2"]].map(([type, label]) => {
               const metric = summary[type];
               return (
                 <div key={type} className="rounded-xl border border-neutral-800 p-3 space-y-1">
                   <p className="text-xs text-white/60">{label}</p>
                   {metric ? <>
                     <p className="text-xl font-bold">{metric.latest} <span className="text-xs font-normal">{UNITS[type]}</span></p>
                     <p className="text-xs text-white/60">Average {metric.average} · {metric.count} readings</p>
                     <p className="text-xs text-white/60">Range {metric.min}–{metric.max}</p>
                   </> : <p className="text-sm text-white/50">No readings</p>}
                 </div>
               );
             })}
             <div className="rounded-xl border border-neutral-800 p-3">
               <p className="text-xs text-white/60">Latest steps reading</p>
               <p className="text-xl font-bold">{summary.latestSteps ?? "—"}</p>
             </div>
             <div className="rounded-xl border border-neutral-800 p-3">
               <p className="text-xs text-white/60">Logged fall events</p>
               <p className="text-xl font-bold">{summary.fallCount}</p>
             </div>
           </div>}
        </section>

        {/* History chart */}
        <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-semibold flex items-center gap-2"><Activity className="w-4 h-4 text-[#8fb347]" /> Vitals trend</h3>
            <div className="flex gap-3 text-xs">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#ef4444]" /> HR</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#418E66]" /> SpO2</span>
            </div>
          </div>
          <VitalHistoryChart vitals={loading || loadError ? [] : vitals} />
        </section>

        {/* Recent list */}
        <section>
          <h3 className="font-semibold mb-2">Recent readings</h3>
          {loading ? <p className="text-sm text-white/40">Loading…</p> :
           loadError ? <p className="text-sm text-white/50">History is unavailable. Retry above.</p> :
           vitals.length === 0 ? <p className="text-sm text-white/40 text-center py-6">No readings yet.</p> :
           <div className="space-y-2">
             {vitals.slice(0, 8).map((v) => {
               const Icon = ICONS[v.type] || Activity;
               return (
                 <div key={v.id} className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-3 flex items-center justify-between">
                   <div className="flex items-center gap-2">
                     <Icon className="w-4 h-4 text-white/50" />
                     <div><span className="text-sm capitalize">{v.type.replace("_", " ")}</span><p className="text-[10px] text-white/40">{v.source === "watch" ? "Bluetooth device" : v.source === "manual" ? "Manual entry" : "Source unspecified"}</p></div>
                   </div>
                   <div className="text-right">
                     <span className="font-semibold">{v.value}{v.unit ? ` ${v.unit}` : UNITS[v.type] ? ` ${UNITS[v.type]}` : ""}</span>
                     <p className="text-[10px] text-white/40">{new Date(v.created_date).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                   </div>
                 </div>
               );
             })}
           </div>}
        </section>

        <div className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="w-5 h-5 text-[#8fb347]" /> Fall detection</div>
            <button onClick={() => setFallArmed(!fallArmed)} className={`px-4 py-1.5 rounded-full text-sm font-semibold transition ${fallArmed ? "bg-[#418E66] text-white" : "bg-white/10 text-white/70"}`}>
              {fallArmed ? "Armed" : "Arm"}
            </button>
          </div>
          <p className="text-white/50 text-xs mt-2">Automatic fall detection and SOS are under development.</p>
        </div>
      </div>
    </PullToRefresh>
  );
}
