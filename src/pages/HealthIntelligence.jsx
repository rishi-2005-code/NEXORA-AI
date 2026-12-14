import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Network, ShieldCheck, Brain, FileText, Leaf } from "lucide-react";
import { independentModuleUrl } from "@/lib/independentModuleUrl";
import { useAuth } from "@/lib/AuthContext";
import { simulateCirculation, validateGraphCandidates, normalizeOpinion } from "@/lib/healthResearch.mjs";
import { saveDevice, restoreDevice, deleteDevice } from "@/lib/deviceHealthVault.mjs";
import { emptyWorkspace, normalizeWorkspace, normalizeReading, addJournal, buildGraph, subjects, memory, baseline, environmental, makePassport, reviewPayload } from "@/lib/healthIntelligence.mjs";
import { seal, unseal } from "@/lib/healthVault.mjs";

const field="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm";
const button="rounded-lg bg-[#418E66] px-3 py-2 text-sm font-semibold disabled:opacity-40";
const secondary="rounded-lg border border-neutral-700 px-3 py-2 text-sm disabled:opacity-40";
const panel="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 space-y-3";
const labels={memory:"AI timeline summary",reviewer:"Question reviewer",skeptic:"Uncertainty reviewer"};
const initialReading={kind:"human",alias:"",type:"heart_rate",value:"",time:""};

function download(data,name){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function Field({label,children}) {return <label className="block space-y-1"><span className="text-xs text-white/65">{label}</span>{children}</label>;}
function Section({icon:Icon,title,children}) {return <section className={panel}><h2 className="font-semibold flex gap-2 items-center"><Icon className="w-5 h-5 text-[#8fb347]" />{title}</h2>{children}</section>;}

export default function HealthIntelligence(){
  const { user }=useAuth();
  const account=user?.id;
  const [workspace,setWorkspace]=useState(emptyWorkspace);
  const [opinions,setOpinions]=useState([]);
  const [opinion,setOpinion]=useState({clinician:"",date:"",opinion:""});
  const [candidates,setCandidates]=useState([]);
  const [accepted,setAccepted]=useState([]);
  const [sim,setSim]=useState({resistance:1,compliance:1,inflow:1});
  const model=useMemo(()=>simulateCirculation(sim),[sim]);
  const [reading,setReading]=useState(initialReading);
  const [subjectKey,setSubjectKey]=useState("");
  const [query,setQuery]=useState("");
  const [selected,setSelected]=useState([]);
  const [pass,setPass]=useState("");
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [review,setReview]=useState(null);
  const [passport,setPassport]=useState(null);
  const [pending,setPending]=useState(null);
  const lock=useRef(false);
  const people=useMemo(()=>subjects(workspace),[workspace]);
  const graph=useMemo(()=>buildGraph(workspace),[workspace]);
  const key=people.some(p=>p.key===subjectKey)?subjectKey:(people[0]?.key||"");
  const rows=useMemo(()=>memory(workspace,key,query),[workspace,key,query]);
  const fullRows=useMemo(()=>memory(workspace,key),[workspace,key]);
  const reports=useMemo(()=>environmental(workspace),[workspace]);
  const selectedPerson=people.find(p=>p.key===key);
  const selectedRows=fullRows.filter(r=>selected.includes(r.id));
  const clearReview=()=>{setSelected([]);setConsent(false);setReview(null);setCandidates([]);setAccepted([]);};
  const replaceWorkspace=w=>{setWorkspace(w);setSubjectKey("");setQuery("");clearReview();setPassport(null);setOpinions([]);};
  const patch=(name,value)=>setReading(r=>({...r,[name]:value}));
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  const graphSubject=key?"subject:"+key:"";
  const direct=graph.edges.filter(e=>e.from===graphSubject);
  const relationships=direct.map(e=>({edge:e,target:nodes.get(e.to),event:graph.edges.find(x=>x.from===e.to)}));
  async function run(task){
    if(lock.current)return;
    lock.current=true;setBusy(true);setMessage("");
    try{await task();}catch(e){setMessage(e?.message||"Operation failed.");}finally{lock.current=false;setBusy(false);}
  }
  function addMeasurement(e){
    e.preventDefault();if(lock.current)return;
    try{
      const time=new Date(reading.time);
      if(!Number.isFinite(time.getTime()))throw new Error("Enter a valid measurement time.");
      const r=normalizeReading({...reading,time:time.toISOString()});
      setWorkspace(normalizeWorkspace({...workspace,readings:[...workspace.readings,r]}));
      setSubjectKey(JSON.stringify([r.kind,r.alias]));setReading({...initialReading,kind:r.kind,alias:r.alias});clearReview();setMessage("Measurement added.");
    }catch(e){setMessage(e.message);}
  }
  function importFile(e,encrypted){
    const file=e.target.files?.[0];e.target.value="";
    if(!file)return;
    run(async()=>{
      if(file.size>(encrypted?9000000:1000000))throw new Error("File is too large.");
      let value=JSON.parse(await file.text());
      if(encrypted){
        value=await unseal(value,pass);
        if(value?.type==="workspace"){setPending({workspace:normalizeWorkspace(value.data),opinions:Array.isArray(value.opinions)&&value.opinions.length<=100?value.opinions.map(normalizeOpinion):[]});setMessage("Workspace decrypted. Confirm replacement below.");}
        else if(value?.type==="passport"){
          const p=value.data;
          if(!p||p.version!==1||!["human","pet"].includes(p.kind)||typeof p.alias!=="string"||p.alias.length>80||!Array.isArray(p.records)||p.records.length>3500||p.records.some(r=>!r||typeof r.text!=="string"||r.text.length>1000||typeof r.id!=="string"||typeof r.time!=="string"||!Number.isFinite(Date.parse(r.time))))throw new Error("Invalid passport.");
          setPassport(p);setMessage("Passport decrypted locally. Information is self-reported.");
        }else throw new Error("Unsupported encrypted content.");
        setPass("");
      }else{
        setWorkspace(addJournal(workspace,value));clearReview();setMessage("Journal imported. Reuse aliases only for the same subject.");
      }
    });
  }
  function saveEncrypted(kind){
    run(async()=>{
      const data=kind==="workspace"?normalizeWorkspace(workspace):makePassport(workspace,key,selected);
      const encrypted=await seal({type:kind,data,...(kind==="workspace"?{opinions}: {})},pass);
      download(encrypted,"nexora-"+kind+".encrypted.json");setPass("");setMessage("Encrypted file download requested. Keep the passphrase separately.");
    });
  }
  function prepareIndependentReview(mode){
    run(async()=>{
      if(!consent)throw new Error("Confirm fictional records only.");
      const target=independentModuleUrl("review",mode);
      if(!target)throw new Error("Independent service not configured.");
      const payload=reviewPayload(workspace,key,selected);
      await navigator.clipboard.writeText(JSON.stringify(payload,null,2));
      setConsent(false);
      setMessage("Fictional records copied. Open the independent module and paste into the records field; confirm OpenAI consent there.");
    });
  }
  function requestReview(){prepareIndependentReview("review");}
  function requestGraph(){prepareIndependentReview("graph");}
  function importIndependentResult(event){
    const file=event.target.files?.[0];
    event.target.value="";
    if(!file)return;
    run(async()=>{
      if(file.size>100000)throw new Error("Result file too large.");
      const data=JSON.parse(await file.text());
      const payload=reviewPayload(workspace,key,selected), ids=new Set(payload.records.map(r=>r.id));
      if(Array.isArray(data.candidates)){
        setCandidates(validateGraphCandidates(payload.records,data.candidates));setAccepted([]);
        setMessage("Imported candidate quotes; verify against the currently selected fictional records.");
      }else if(Array.isArray(data.panels)){
        setReview(["memory","reviewer","skeptic"].map(id=>{
          const panel=data.panels.find(p=>p?.id===id);
          const items=Array.isArray(panel?.items)?panel.items.slice(0,5).filter(x=>typeof x?.text==="string"&&x.text.trim()&&x.text.length<=800&&Array.isArray(x.record_ids)&&x.record_ids.length&&x.record_ids.every(id=>ids.has(id))).map(x=>({text:x.text,record_ids:[...new Set(x.record_ids)]})):[];
          return {id,status:items.length?"ok":"unavailable",items};
        }));
        setMessage("Imported review; verify every statement against the selected fictional records.");
      }else throw new Error("Invalid review result.");
    });
  }

  function addOpinion(){
    try{if(opinions.length>=100)throw new Error("Maximum 100 clinician notes.");const item=normalizeOpinion({...opinion,subjectKey:key});setOpinions([...opinions,item]);setOpinion({clinician:"",date:"",opinion:""});setMessage("External opinion recorded as user-transcribed, unverified.");}catch(e){setMessage(e.message);}
  }
  const toggle=id=>{setSelected(ids=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]);setConsent(false);setReview(null);setCandidates([]);setAccepted([]);};
  return <div className="px-4 py-5 space-y-5 max-w-3xl mx-auto">
    <header><h1 className="text-2xl font-bold">NEXORA Health Intelligence</h1><p className="text-sm text-white/60 mt-1">One Health research and visit preparation workspace.</p></header>
    <div className="rounded-xl border border-neutral-700 p-3 text-xs text-white/75 space-y-2">
      <p>Not a diagnostic, predictive, or emergency system. If urgent symptoms occur, seek appropriate medical or veterinary care without waiting for AI.</p>
      <p>Data stays in this page session unless you explicitly save an encrypted device copy, export a file, or request AI review. Save before leaving. Aliases are case-sensitive; use a distinct alias for each person or pet. AI-selected notes may contain identifying details even when aliases are omitted.</p>
    </div>
    <fieldset disabled={busy} className="space-y-5 min-w-0">
      <Section icon={FileText} title="1 · Import and collect">
        <p className="text-xs text-white/60">Export a JSON journal from <Link to="/one-health" className="underline text-[#8fb347]">One Health Timeline</Link> and import it here. Only import journals you are authorized to use.</p>
        <Field label="Import incident journal (JSON)"><input type="file" accept=".json,application/json" onChange={e=>importFile(e,false)} className={field}/></Field>
        <p className="text-xs text-white/60">{workspace.journals.length} journals · {workspace.readings.length} measurements · {people.length} subject aliases</p>
        <form onSubmit={addMeasurement} className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Subject type"><select className={field} value={reading.kind} onChange={e=>patch("kind",e.target.value)}><option value="human">Human</option><option value="pet">Pet</option></select></Field>
            <Field label="Unique alias"><input className={field} value={reading.alias} maxLength={80} required onChange={e=>patch("alias",e.target.value)}/></Field>
            <Field label="Metric"><select className={field} value={reading.type} onChange={e=>patch("type",e.target.value)}><option value="heart_rate">Heart rate (bpm)</option><option value="spo2">SpO2 (%)</option></select></Field>
            <Field label="Measured value"><input type="number" step="any" className={field} required value={reading.value} onChange={e=>patch("value",e.target.value)}/></Field>
          </div>
          <Field label="Measurement time (local)"><input type="datetime-local" className={field} required value={reading.time} onChange={e=>patch("time",e.target.value)}/></Field>
          <button type="submit" className={button}>Add manual measurement</button>
        </form>
        <Field label="Active subject"><select className={field} value={key} onChange={e=>{setSubjectKey(e.target.value);setQuery("");clearReview();}}><option value="" disabled>Select a subject</option>{people.map(p=><option key={p.key} value={p.key}>{p.alias} ({p.kind})</option>)}</select></Field>
      </Section>
      <Section icon={Network} title="2 · One Health knowledge graph">
        <p className="text-xs text-white/60">{graph.nodes.length} nodes · {graph.edges.length} documented edges. Edges represent recorded facts, not inferred diseases or causes.</p>
        {!selectedPerson?<p className="text-sm text-white/50">Import records to explore relationships.</p>:<div className="space-y-2">
          <p className="font-semibold text-sm">{selectedPerson.alias} ({selectedPerson.kind})</p>
          <div className="max-h-64 overflow-y-auto space-y-2">{relationships.map(({edge,target,event})=><div key={edge.to} className="border-l-2 border-[#418E66] pl-3 py-1 text-sm">
            <p className="text-xs text-white/50">{edge.relation} → {target?.type}</p><p className="break-words">{target?.label}</p>
            {event&&<p className="text-xs text-[#8fb347]">Recorded in → {nodes.get(event.to)?.label}</p>}
          </div>)}</div>
        </div>}
      </Section>
      <Section icon={Network} title="AI-assisted graph extraction">
        <p className="text-xs text-white/60">Select notes below and give AI consent, then extract exact source quotes into candidate categories. Accept only accurate categories; this adds session-only evidence links, not clinical inferences.</p>
        <button type="button" className={button} disabled={!consent||!selectedRows.length||selectedRows.length>20} onClick={requestGraph}>Copy fictional records for graph extraction</button>
        {independentModuleUrl("review","graph")&&<a className={secondary} href={independentModuleUrl("review","graph")} target="_blank" rel="noreferrer">Open independent graph extraction</a>}
        {candidates.map((c,i)=><div key={i} className="rounded-xl border border-neutral-800 p-3 space-y-1"><p className="text-xs text-[#8fb347]">{c.record_id} · {c.category.replaceAll("_"," ")}</p><p className="text-sm break-words">{c.quote}</p><button type="button" className={secondary} onClick={()=>setAccepted(a=>a.includes(i)?a.filter(x=>x!==i):[...a,i])}>{accepted.includes(i)?"Remove accepted link":"Accept evidence link"}</button></div>)}
        {accepted.length>0&&<div className="space-y-1"><p className="text-sm font-semibold">Accepted evidence edges (session only)</p>{accepted.map(i=><p key={i} className="text-xs break-words">{candidates[i].record_id} → {candidates[i].category} → “{candidates[i].quote}”</p>)}</div>}
      </Section>
      <Section icon={Activity} title="3 · Personal baseline (digital twin prototype)">
        <p className="text-xs text-white/60">Compares the latest measurement with the median of at least three earlier measurements for this subject. No physiological simulation, normal ranges, or risk predictions.</p>
        <div className="grid sm:grid-cols-2 gap-3">{["heart_rate","spo2"].map(type=>{
          const b=baseline(workspace,key,type);
          return <div key={type} className="border border-neutral-800 rounded-xl p-3 space-y-2">
            <p className="text-sm font-medium">{type==="heart_rate"?"Heart rate":"SpO2"}</p>
            {!b?<p className="text-xs text-white/50">No measurements.</p>:<>
              <p className="text-xl font-bold">{b.latest} {b.unit}</p><p className="text-xs text-white/60">{b.count} measurements · {b.priorCount} earlier readings</p>
              <p className="text-sm">{b.median===null?"Need three earlier readings":"Prior median: "+b.median+" "+b.unit+" · Change: "+(b.delta>0?"+":"")+Number(b.delta.toFixed(2))+" "+b.unit}</p>
              <div className="max-h-28 overflow-auto text-xs text-white/60">{b.points.slice().reverse().map((p,i)=><div key={i} className="flex justify-between gap-2"><time>{new Date(p.time).toLocaleString()}</time><span>{p.value}</span></div>)}</div>
            </>}
          </div>;
        })}</div>
      </Section>
      <Section icon={Activity} title="Circulation model research sandbox">
        <p className="text-xs text-white/60">Educational two-element Windkessel analogue in dimensionless units. Synthetic pulsatile input and adjustable resistance/compliance; not personalized, clinically validated or suitable for treatment decisions.</p>
        {Object.keys(sim).map(k=><Field key={k} label={k+" · "+sim[k].toFixed(1)}><input type="range" min="0.5" max="2" step="0.1" value={sim[k]} onChange={e=>setSim(s=>({...s,[k]:Number(e.target.value)}))} className="w-full"/></Field>)}
        <p className="text-xs">Model time constant: {model.tau.toFixed(2)} (dimensionless)</p>
        <svg viewBox="0 0 320 120" role="img" aria-label="Synthetic pressure response, dimensionless" className="w-full bg-neutral-950 rounded-lg">
          <path d="M10 10 V110 H310" fill="none" stroke="#737373"/>
          <polyline fill="none" stroke="#8fb347" strokeWidth="2" points={model.points.map(p=>(10+30*p.t)+","+(110-100*p.pressure/6)).join(" ")}/>
        </svg><p className="text-xs text-white/60">Horizontal: simulated time 0–10 · Vertical: dimensionless pressure 0–6</p>
      </Section>
      <Section icon={FileText} title="4 · Longitudinal health memory">
        <input className={field} aria-label="Search selected subject history" placeholder="Search notes or event titles" value={query} onChange={e=>setQuery(e.target.value)}/>
        <div className="flex flex-wrap gap-2 items-center text-xs text-white/60"><span>{selectedRows.length} selected · {rows.length} matching records</span><button type="button" className={secondary} onClick={()=>{clearReview();setSelected(rows.slice(0,20).map(r=>r.id));}}>Select up to 20 visible</button><button type="button" className={secondary} onClick={clearReview}>Clear selection</button></div>
        <div className="max-h-72 overflow-y-auto space-y-2">{rows.map(r=><label key={r.id} className="flex items-start gap-2 border border-neutral-800 rounded-lg p-2 text-sm"><input type="checkbox" checked={selected.includes(r.id)} onChange={()=>toggle(r.id)} className="mt-1"/><span className="min-w-0 break-words"><span className="text-xs text-white/50 block">{r.id} · {new Date(r.time).toLocaleString()} · {r.event}</span>{r.text}</span></label>)}</div>
        {!rows.length&&<p className="text-xs text-white/50">No matching records.</p>}
      </Section>
      <Section icon={Brain} title="5 · AI memory and multi-agent visit review">
        <p className="text-xs text-white/60">Three OpenAI calls in the independent module prepare a timeline summary, clinician questions and missing-context notes. They use the same configured model and are not a medical second opinion. Copy fictional records only; import the resulting JSON here.</p>
        <details className="text-xs text-white/70"><summary className="cursor-pointer">Preview exactly which record text will be sent ({selectedRows.length})</summary><div className="max-h-48 overflow-auto space-y-2 mt-2">{selectedRows.map(r=><p key={r.id} className="break-words">{r.id} · {r.time} · {r.text}</p>)}</div></details>
        <label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} className="mt-1"/>I confirm these are fictional records only, and consent to copying them for independent OpenAI processing.</label>
        <button type="button" className={button} disabled={!consent||!selectedRows.length||selectedRows.length>20} onClick={requestReview}>Copy fictional records for AI review</button>
        {independentModuleUrl("review")&&<a className={secondary} href={independentModuleUrl("review")} target="_blank" rel="noreferrer">Open independent review</a>}
        <label className="block text-xs">Import independent review or graph result JSON<input type="file" accept=".json,application/json" onChange={importIndependentResult}/></label>
        {review&&<div className="space-y-2">{review.map(p=><div key={p.id} className="rounded-xl border border-neutral-800 p-3 space-y-2"><p className="font-semibold text-sm">{labels[p.id]||"Review"}</p>{p.status!=="ok"?<p className="text-xs text-white/50">Unavailable; no result was fabricated.</p>:p.items.map((item,i)=><p key={i} className="text-sm break-words">{item.text}<span className="block text-xs text-[#8fb347]">Record IDs: {item.record_ids.join(", ")} (verify against memory)</span></p>)}</div>)}</div>}
      </Section>
      <Section icon={FileText} title="Independent clinician opinion record">
        <p className="text-xs text-white/60">Export selected records using the encrypted passport below and arrange a consultation with a licensed doctor or veterinarian. Transcribe their written opinion here with attribution. NEXORA does not verify the clinician, contact them, or generate their opinion.</p>
        <Field label="Clinician or clinic name"><input className={field} value={opinion.clinician} maxLength={160} onChange={e=>setOpinion(o=>({...o,clinician:e.target.value}))}/></Field>
        <Field label="Consultation date"><input className={field} type="date" value={opinion.date} onChange={e=>setOpinion(o=>({...o,date:e.target.value}))}/></Field>
        <Field label="Written opinion (transcribed with permission)"><textarea className={field} maxLength={4000} value={opinion.opinion} onChange={e=>setOpinion(o=>({...o,opinion:e.target.value}))}/></Field>
        <button type="button" className={button} disabled={!key} onClick={addOpinion}>Record external opinion for selected subject</button>
        {opinions.map((o,i)=>o.subjectKey===key&&<div key={i} className="border border-neutral-800 rounded-xl p-3 space-y-2"><p className="text-xs text-white/60">{o.date} · {o.clinician} · User-transcribed, not verified</p><p className="text-sm whitespace-pre-wrap break-words">{o.opinion}</p><button type="button" className={secondary} onClick={()=>setOpinions(a=>a.filter((_,j)=>j!==i))}>Remove note</button></div>)}
      </Section>
      <Section icon={Leaf} title="6 · Human–pet environmental event analytics">
        <p className="text-xs text-white/60">Counts self-reported observations and measures the closest time gap between human and pet entries in each event. A small gap does not imply exposure, infection, or causation.</p>
        {!reports.length&&<p className="text-xs text-white/50">Import incident journals first.</p>}
        {reports.map(r=><div key={r.id} className="rounded-xl border border-neutral-800 p-3"><p className="font-medium text-sm break-words">{r.title}</p><p className="text-xs text-white/65">Human: {r.human} · Pet: {r.pet} · Closest gap: {r.nearestHours===null?"Not available":r.nearestHours+" hours"}</p></div>)}
      </Section>
      <Section icon={ShieldCheck} title="7 · Encrypted medical passport and workspace">
        <p className="text-xs text-white/60">Choose specific records in the memory panel to create a minimal passport. AES-256-GCM protects exported files with a passphrase; it does not verify the medical information. Share the passphrase separately. No recovery is available.</p>
        <Field label="Passphrase (12+ characters)"><input type="password" autoComplete="off" className={field} value={pass} onChange={e=>setPass(e.target.value)} maxLength={256}/></Field>
        <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={pass.length<12||!selectedRows.length} onClick={()=>saveEncrypted("passport")}>Export selected passport</button><button type="button" className={secondary} disabled={pass.length<12} onClick={()=>saveEncrypted("workspace")}>Export encrypted workspace</button></div>
        <div className="border border-neutral-800 rounded-xl p-3 space-y-2">
          <h3 className="font-semibold text-sm">Encrypted device memory</h3>
          <p className="text-xs text-white/60">Save explicitly to this browser using IndexedDB. Ciphertext is scoped to your account. Includes clinician notes. Restoring replaces the current session; there is no cloud sync or password recovery.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={!account||pass.length<12} onClick={()=>run(async()=>{if(!window.confirm("Replace the saved device workspace with this session?"))return;await saveDevice(account,workspace,opinions,pass);setPass("");setMessage("Encrypted device copy saved.");})}>Save on device</button>
            <button type="button" className={secondary} disabled={!account||pass.length<12} onClick={()=>run(async()=>{if(!window.confirm("Replace current session with saved device workspace?"))return;const saved=await restoreDevice(account,pass);replaceWorkspace(saved.workspace);setOpinions(saved.opinions);setPass("");setPending(null);setMessage("Device workspace restored.");})}>Unlock saved workspace</button>
            <button type="button" className={secondary} disabled={!account} onClick={()=>run(async()=>{if(!window.confirm("Delete the saved encrypted device copy?"))return;await deleteDevice(account);setMessage("Saved device copy deleted.");})}>Delete saved copy</button>
          </div>
        </div>
        <Field label="Open encrypted workspace or passport"><input className={field} type="file" accept=".json,application/json" disabled={pass.length<12} onChange={e=>importFile(e,true)}/></Field>
        {pending&&<div className="space-y-2"><p className="text-sm">Replace the current workspace with {pending.workspace.journals.length} journals and {pending.workspace.readings.length} readings?</p><button type="button" className={button} onClick={()=>{replaceWorkspace(pending.workspace);setOpinions(pending.opinions);setPending(null);setMessage("Workspace restored.");}}>Replace workspace</button> <button type="button" className={secondary} onClick={()=>setPending(null)}>Cancel</button></div>}
        {passport&&<div className="rounded-xl border border-neutral-800 p-3 space-y-2"><p className="font-semibold break-words">{passport.alias} ({passport.kind}) · self-reported passport</p>{passport.records.map((r,i)=><p key={i} className="text-sm break-words">{r.time} · {r.text}</p>)}<button type="button" className={secondary} onClick={()=>setPassport(null)}>Close passport</button></div>}
        <button type="button" className={secondary} onClick={()=>{if(window.confirm("Clear all unsaved workspace data?")){replaceWorkspace(emptyWorkspace());setPending(null);setReading(initialReading);setPass("");setMessage("Session cleared.");}}}>Clear session</button>
      </Section>
    </fieldset>
    <p role="status" aria-live="polite" className="sticky bottom-2 rounded-lg bg-neutral-900 p-3 text-sm break-words">{busy?"Processing…":message}</p>
  </div>;
}
