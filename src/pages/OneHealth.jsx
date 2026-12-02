import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Download, FileUp, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_OBSERVATIONS, normalizeIncident, normalizeObservation, timeline, buildHandoff } from "@/lib/oneHealth.mjs";

const emptyJournal = () => ({ version: 1, title: "", context: "", observations: [] });
const emptyEntry = () => ({ kind: "human", alias: "", time: "", note: "" });

function downloadFile(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Allow the browser to start reading the object URL before releasing it.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function OneHealth() {
  const [journal, setJournal] = useState(emptyJournal);
  const [entry, setEntry] = useState(emptyEntry);
  const [filter, setFilter] = useState("all");
  const [message, setMessage] = useState("");
  const [pendingImport, setPendingImport] = useState(null);
  const fileInput = useRef(null);
  const importRequest = useRef(0);
  const observations = timeline(journal, filter);
  const humanCount = journal.observations.filter(e => e.kind === "human").length;
  const petCount = journal.observations.length - humanCount;
  const patch = (key, value) => setJournal(j => ({ ...j, [key]: value }));
  const patchEntry = (key, value) => setEntry(e => ({ ...e, [key]: value }));

  function addObservation(event) {
    event.preventDefault();
    try {
      if (journal.observations.length >= MAX_OBSERVATIONS) throw new Error("Journal is full. Export it before starting a new journal.");
      const time = new Date(entry.time);
      if (!Number.isFinite(time.getTime())) throw new Error("Enter the observation date and time.");
      const normalized = normalizeObservation({ ...entry, time: time.toISOString() });
      setJournal(j => ({ ...j, observations: [...j.observations, normalized] }));
      setEntry(e => ({ ...emptyEntry(), kind: e.kind }));
      setFilter("all");
      setMessage("Observation added to this session.");
    } catch (error) { setMessage(error.message); }
  }

  function exportJournal(kind) {
    try {
      const valid = normalizeIncident(journal);
      if (kind === "json") downloadFile(JSON.stringify(valid, null, 2), "vitalkin-incident.json", "application/json");
      else downloadFile(buildHandoff(valid, kind), "vitalkin-" + kind + "-handoff.txt", "text/plain;charset=utf-8");
      setMessage("Download requested. Check your device's downloads.");
    } catch (error) { setMessage(error.message); }
  }

  async function readImport(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const request = ++importRequest.current;
    setPendingImport(null);
    try {
      if (file.size > 1024 * 1024) throw new Error("Journal file exceeds 1 MB.");
      const data = normalizeIncident(JSON.parse(await file.text()));
      if (request !== importRequest.current) return;
      setPendingImport(data);
      setMessage("Import checked. Confirm below to replace the current journal.");
    } catch (error) {
      if (request === importRequest.current) setMessage("Import failed: " + error.message);
    }
  }

  return (
    <div className="px-4 py-5 space-y-5 max-w-2xl mx-auto">
      <header>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Activity className="w-6 h-6 text-[#8fb347]" /> One Health Incident Timeline</h1>
        <p className="text-sm text-white/60 mt-2">Document human and pet observations around one shared event, then prepare separate reports for a doctor or veterinarian.</p>
      </header>
      <Link to="/health-intelligence" className="block text-sm text-[#8fb347] underline">Open Health Intelligence workspace (export this journal first)</Link>
      <div className="rounded-xl border border-neutral-700 p-3 text-xs text-white/70 space-y-2">
        <p>This is a record of observations, not a diagnostic or emergency service. A shared event does not prove a shared cause. For urgent concerns, seek appropriate medical or veterinary care promptly.</p>
        <p>Entries stay in this page session. Export a journal file before leaving or refreshing. Files are not encrypted; use aliases and share only with the intended recipient. Shared context appears in both handoffs, so keep private details in individual observations.</p>
      </div>
      <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 space-y-3">
        <h2 className="font-semibold">Shared event</h2>
        <Label htmlFor="incident-title">Event title (required for export)</Label>
        <Input id="incident-title" value={journal.title} maxLength={120} onChange={e=>patch("title",e.target.value)} placeholder="e.g. Family park visit" />
        <Label htmlFor="incident-context">Shared context (optional)</Label>
        <Textarea id="incident-context" value={journal.context} maxLength={2000} onChange={e=>patch("context",e.target.value)} placeholder="What happened, where, and when? Record facts rather than assumptions." />
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl border border-neutral-800 p-3"><p className="text-white/60 text-xs">Human observations</p><p className="text-xl font-bold">{humanCount}</p></div>
          <div className="rounded-xl border border-neutral-800 p-3"><p className="text-white/60 text-xs">Pet observations</p><p className="text-xl font-bold">{petCount}</p></div>
        </div>
      </section>
      <form onSubmit={addObservation} className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 space-y-3">
        <h2 className="font-semibold">Add an observation</h2>
        <Label htmlFor="observation-kind">Subject type</Label>
        <select id="observation-kind" value={entry.kind} onChange={e=>patchEntry("kind",e.target.value)} className="w-full rounded-lg bg-neutral-800 p-2 text-sm">
          <option value="human">Human</option><option value="pet">Pet</option>
        </select>
        <Label htmlFor="observation-alias">Person or pet alias</Label>
        <Input id="observation-alias" required maxLength={80} value={entry.alias} onChange={e=>patchEntry("alias",e.target.value)} placeholder="e.g. Adult A or Dog A" />
        <Label htmlFor="observation-time">Observation date and time (device local time)</Label>
        <Input id="observation-time" type="datetime-local" required value={entry.time} onChange={e=>patchEntry("time",e.target.value)} />
        <Label htmlFor="observation-note">Observed changes or facts</Label>
        <Textarea id="observation-note" required maxLength={1000} value={entry.note} onChange={e=>patchEntry("note",e.target.value)} placeholder="Record what you observed; include relevant timing or measurements." />
        <Button type="submit" disabled={journal.observations.length>=MAX_OBSERVATIONS} className="w-full bg-[#418E66] hover:bg-[#367653]">Add to timeline ({journal.observations.length}/{MAX_OBSERVATIONS})</Button>
      </form>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Event timeline</h2>
          <select aria-label="Filter observations" value={filter} onChange={e=>setFilter(e.target.value)} className="rounded-lg bg-neutral-800 p-2 text-sm">
            <option value="all">All observations</option><option value="human">Humans only</option><option value="pet">Pets only</option>
          </select>
        </div>
        {!observations.length && <p className="text-sm text-white/50">No matching observations yet.</p>}
        {observations.map(({entry: observation,index}) => (
          <article key={index} className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-3 space-y-2">
            <div className="flex justify-between items-start gap-2">
              <div className="min-w-0"><p className="font-medium break-words">{observation.alias} <span className="text-xs text-[#8fb347]">· {observation.kind}</span></p>
                <p className="text-xs text-white/60"><time dateTime={observation.time}>{new Date(observation.time).toLocaleString()}</time></p></div>
              <button type="button" aria-label={"Remove observation by " + observation.alias} onClick={()=>{setJournal(j=>({...j,observations:j.observations.filter((_,i)=>i!==index)}));setMessage("Observation removed.");}} className="p-1 text-white/50 hover:text-red-400"><Trash2 className="w-4 h-4" /></button>
            </div>
            <p className="text-sm whitespace-pre-wrap break-words">{observation.note}</p>
          </article>
        ))}
      </section>
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 space-y-3">
        <h2 className="font-semibold">Private handoff and backup</h2>
        <p className="text-xs text-white/60">The doctor report contains human notes only; the vet report contains pet notes only. Both include shared context and the other category's observation count. The JSON backup contains all entries.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Button type="button" variant="outline" onClick={()=>exportJournal("human")}><Download className="w-4 h-4 mr-2" /> Doctor report</Button>
          <Button type="button" variant="outline" onClick={()=>exportJournal("pet")}><Download className="w-4 h-4 mr-2" /> Vet report</Button>
          <Button type="button" variant="outline" onClick={()=>exportJournal("json")}><Download className="w-4 h-4 mr-2" /> Save journal file</Button>
          <Button type="button" variant="outline" onClick={()=>fileInput.current?.click()}><FileUp className="w-4 h-4 mr-2" /> Import journal file</Button>
        </div>
        <input ref={fileInput} type="file" accept=".json,application/json" onChange={readImport} hidden />
        {pendingImport && <div className="rounded-xl border border-neutral-700 p-3 space-y-2">
          <p className="text-sm break-words">Replace current entries with “{pendingImport.title}” ({pendingImport.observations.length} observations)? Export the current journal first if needed.</p>
          <div className="flex gap-2"><Button type="button" onClick={()=>{setJournal(pendingImport);setPendingImport(null);setEntry(emptyEntry());setFilter("all");setMessage("Journal imported.");}}>Replace journal</Button><Button type="button" variant="outline" onClick={()=>{setPendingImport(null);setMessage("Import cancelled.");}}>Cancel</Button></div>
        </div>}
        <Button type="button" variant="ghost" onClick={()=>{if(window.confirm("Clear the current journal and unsaved entries?")){importRequest.current++;setJournal(emptyJournal());setEntry(emptyEntry());setFilter("all");setPendingImport(null);setMessage("Journal cleared.");}}}>Clear session</Button>
      </section>
      <p role="status" aria-live="polite" className="text-sm text-white/70">{message}</p>
    </div>
  );
}
