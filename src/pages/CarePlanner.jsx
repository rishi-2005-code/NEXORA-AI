import { useEffect, useRef, useState } from "react";
import { CalendarDays, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { MAX_TASKS, CATEGORIES, normalizeTask, normalizePlan, taskStatus, summarizePlan, updateTaskStatus, buildCalendar } from "@/lib/carePlanner.mjs";
import { hasSavedPlan, savePlan, loadPlan, deletePlan } from "@/lib/carePlannerStorage.mjs";

const labels={appointment:"Appointment",vaccination:"Vaccination follow-up",follow_up:"Follow-up",medication_check:"Prescribed medication reminder",lab_test:"Lab test",routine_care:"Routine care",other:"Other"};
const input="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm";
const action="bg-[#418E66] rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-40";
const secondary="border border-neutral-700 rounded-lg px-3 py-2 text-sm disabled:opacity-40";
const card="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 space-y-3";
const emptyForm=()=>({kind:"human",alias:"",category:"appointment",title:"",note:"",due:""});
function Field({label,children}){return <label className="block space-y-1"><span className="text-xs text-white/65">{label}</span>{children}</label>;}
export default function CarePlanner(){
  const {user}=useAuth();
  return <Planner key={user?.id||"anonymous"} account={user?.id}/>;
}
function Planner({account}){
  const [tasks,setTasks]=useState([]);
  const [form,setForm]=useState(emptyForm);
  const [filter,setFilter]=useState("all");
  const [kind,setKind]=useState("all");
  const [now,setNow]=useState(Date.now);
  const [pass,setPass]=useState("");
  const [saved,setSaved]=useState(false);
  const [busy,setBusy]=useState(false);
  const [dirty,setDirty]=useState(false);
  const [message,setMessage]=useState("");
  const locked=useRef(false);
  useEffect(()=>{
    try{setSaved(!!account&&hasSavedPlan(account));}catch{setMessage("Device storage unavailable.");}
    const timer=setInterval(()=>setNow(Date.now()),30000);return ()=>clearInterval(timer);
  },[account]);
  const patch=(k,v)=>setForm(f=>({...f,[k]:v}));
  const modify=next=>{setTasks(next);setDirty(true);setNow(Date.now());};
  const report=e=>setMessage(e?.message||"Operation failed.");
  const summary=summarizePlan(tasks,now);
  const visible=tasks.filter(t=>(kind==="all"||t.kind===kind)&&(filter==="all"||taskStatus(t,now)===filter)).sort((a,b)=>a.due.localeCompare(b.due));
  async function run(fn){
    if(locked.current)return;
    locked.current=true;setBusy(true);setMessage("");
    try{await fn();}catch(e){report(e);}finally{locked.current=false;setBusy(false);}
  }
  function add(e){
    e.preventDefault();
    try{
      if(tasks.length>=MAX_TASKS)throw new Error("Maximum 200 tasks.");
      const due=new Date(form.due);
      if(!Number.isFinite(due.getTime()))throw new Error("Enter a valid due date.");
      const task=normalizeTask({...form,due:due.toISOString(),id:crypto.randomUUID(),status:"pending",resolvedAt:null});
      modify([...tasks,task]);setForm({...emptyForm(),kind:form.kind,alias:form.alias});setFilter("all");setKind("all");setMessage("Care task added.");
    }catch(err){report(err);}
  }
  function exportCalendar(){
    try{
      const data=buildCalendar(visible,new Date().toISOString());
      const url=URL.createObjectURL(new Blob([data],{type:"text/calendar;charset=utf-8"}));
      const a=document.createElement("a");a.href=url;a.download="nexora-care-reminders.ics";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
      setMessage("Calendar file downloaded. Import it into your calendar and configure notifications there.");
    }catch(e){report(e);}
  }
  return <div className="px-4 py-5 space-y-4 max-w-2xl mx-auto">
    <header><h1 className="text-2xl font-bold flex items-center gap-2"><CalendarDays className="w-6 h-6 text-[#8fb347]"/>One Health Care Planner</h1><p className="text-sm text-white/60">Coordinate follow-ups for people and pets, without an AI call.</p></header>
    <p className="text-xs text-white/70">Use dates and instructions already agreed with your clinician or veterinarian. The planner does not prescribe doses, calculate vaccination schedules, or deliver emergency alerts. Calendar notification delivery depends on your calendar app.</p>
    <fieldset disabled={busy} className="space-y-4 min-w-0">
      <section className={card}>
        <div className="grid grid-cols-2 gap-2">{[["Overdue",summary.overdue],["Next 7 days",summary.nextSevenDays],["Completed",summary.done],["Skipped",summary.skipped]].map(([label,count])=><div key={label} className="rounded-lg border border-neutral-800 p-3"><p className="text-xs text-white/60">{label}</p><p className="text-xl font-bold">{count}</p></div>)}</div>
        <p className="text-xs text-white/60">{tasks.length}/{MAX_TASKS} tasks · {dirty?"Unsaved changes":"No unsaved changes"}</p>
      </section>
      <form onSubmit={add} className={card}>
        <h2 className="font-semibold">Add care task</h2>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Subject type"><select className={input} value={form.kind} onChange={e=>patch("kind",e.target.value)}><option value="human">Human</option><option value="pet">Pet</option></select></Field>
          <Field label="Subject alias"><input className={input} required maxLength={80} value={form.alias} onChange={e=>patch("alias",e.target.value)}/></Field>
        </div>
        <Field label="Category"><select className={input} value={form.category} onChange={e=>patch("category",e.target.value)}>{CATEGORIES.map(c=><option key={c} value={c}>{labels[c]}</option>)}</select></Field>
        <Field label="Task title"><input className={input} required maxLength={120} value={form.title} onChange={e=>patch("title",e.target.value)}/></Field>
        <Field label="Due date and time (local)"><input type="datetime-local" className={input} required value={form.due} onChange={e=>patch("due",e.target.value)}/></Field>
        <Field label="Optional notes from your care plan"><textarea className={input} maxLength={500} value={form.note} onChange={e=>patch("note",e.target.value)}/></Field>
        <button className={action} type="submit">Add task</button>
      </form>
      <section className={card}>
        <h2 className="font-semibold">Task timeline</h2>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Subject filter"><select className={input} value={kind} onChange={e=>setKind(e.target.value)}><option value="all">All subjects</option><option value="human">Humans</option><option value="pet">Pets</option></select></Field>
          <Field label="Status filter"><select className={input} value={filter} onChange={e=>setFilter(e.target.value)}>{["all","overdue","upcoming","done","skipped"].map(s=><option key={s} value={s}>{s}</option>)}</select></Field>
        </div>
        {!visible.length&&<p className="text-sm text-white/50">No tasks match these filters.</p>}
        {visible.map(t=><div key={t.id} className="rounded-lg border border-neutral-800 p-3 space-y-2">
          <p className="text-xs text-white/60">{t.alias} · {t.kind} · {labels[t.category]}</p><p className="font-semibold break-words">{t.title}</p>
          <p className="text-xs">{new Date(t.due).toLocaleString()} · {taskStatus(t,now)}</p>
          {t.note&&<p className="text-sm break-words whitespace-pre-wrap">{t.note}</p>}
          {t.resolvedAt&&<p className="text-xs text-white/50">Recorded {new Date(t.resolvedAt).toLocaleString()}</p>}
          <div className="flex flex-wrap gap-2">{(t.status==="pending"?["done","skipped"]:["pending"]).map(s=><button key={s} type="button" className={secondary} onClick={()=>modify(tasks.map(x=>x.id===t.id?updateTaskStatus(x,s,new Date().toISOString()):x))}>{s==="done"?"Mark completed":s==="skipped"?"Mark skipped":"Reopen"}</button>)}<button type="button" className={secondary} onClick={()=>{if(window.confirm("Remove this task?"))modify(tasks.filter(x=>x.id!==t.id));}}>Remove</button></div>
        </div>)}
        <button type="button" className={secondary} disabled={!visible.some(t=>t.status==="pending")} onClick={exportCalendar}>Export visible pending reminders (.ics)</button>
        <p className="text-xs text-white/60">Export includes dates and generic reminder titles only, not names, medications, or health notes. Calendar files are not encrypted.</p>
      </section>
      <section className={card}>
        <h2 className="font-semibold flex gap-2 items-center"><ShieldCheck className="w-5 h-5"/>Encrypted device storage</h2>
        <p className="text-xs text-white/60">Save manually with a unique passphrase of 12+ characters. The encrypted copy stays on this device and is not synced. There is no passphrase recovery. Leaving without saving loses changes.</p>
        <Field label="Passphrase"><input className={input} type="password" autoComplete="off" value={pass} maxLength={256} onChange={e=>setPass(e.target.value)}/></Field>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={action} disabled={!account||pass.length<12} onClick={()=>run(async()=>{if(saved&&!window.confirm("Replace the saved care plan?"))return;await savePlan(account,normalizePlan({version:1,tasks}),pass);setSaved(true);setDirty(false);setPass("");setMessage("Encrypted care plan saved.");})}>Save encrypted plan</button>
          <button type="button" className={secondary} disabled={!saved||pass.length<12} onClick={()=>run(async()=>{if(dirty&&!window.confirm("Discard unsaved changes?"))return;const data=await loadPlan(account,pass);setTasks(data.tasks);setDirty(false);setPass("");setMessage("Care plan restored.");})}>Unlock saved plan</button>
          <button type="button" className={secondary} disabled={!saved} onClick={()=>run(async()=>{if(!window.confirm("Delete the saved encrypted plan?"))return;deletePlan(account);setSaved(false);setDirty(tasks.length>0);setMessage("Saved plan deleted; current session remains open.");})}>Delete saved copy</button>
        </div>
      </section>
    </fieldset>
    <p role="status" aria-live="polite" className="sticky bottom-2 bg-neutral-900 rounded-lg p-3 text-sm">{busy?"Processing…":message}</p>
  </div>;
}
