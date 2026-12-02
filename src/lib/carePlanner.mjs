export const MAX_TASKS = 200;
export const CATEGORIES = ["appointment","vaccination","follow_up","medication_check","lab_test","routine_care","other"];

function validTime(value){return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value&&value.slice(0,4)>="1900"&&value.slice(0,4)<="9998";}

function clean(value,max,required=false){if(typeof value!=="string"||value.trim().length>max||(required&&!value.trim()))throw new Error("Complete required fields within the text limits.");return value.trim();}

export function normalizeTask(t){
  if(!t||typeof t.id!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(t.id)||!["human","pet"].includes(t.kind)||!CATEGORIES.includes(t.category)||!validTime(t.due)||!["pending","done","skipped"].includes(t.status))throw new Error("Invalid care task.");
  if(t.status==="pending"?t.resolvedAt!==null:!validTime(t.resolvedAt))throw new Error("Invalid completion timestamp.");
  return {id:t.id,kind:t.kind,alias:clean(t.alias,80,true),category:t.category,title:clean(t.title,120,true),note:clean(t.note,500),due:t.due,status:t.status,resolvedAt:t.resolvedAt};
}

export function normalizePlan(value){if(!value||value.version!==1||!Array.isArray(value.tasks)||value.tasks.length>MAX_TASKS)throw new Error("Invalid care plan or too many tasks.");const tasks=value.tasks.map(normalizeTask);if(new Set(tasks.map(t=>t.id.toLowerCase())).size!==tasks.length)throw new Error("Duplicate care task IDs.");return {version:1,tasks};}

export function taskStatus(task,now){return task.status!=="pending"?task.status:Date.parse(task.due)<=now?"overdue":"upcoming";}

export function summarizePlan(tasks,now){const result={overdue:0,upcoming:0,nextSevenDays:0,done:0,skipped:0};for(const t of tasks){const status=taskStatus(t,now);result[status]++;if(status==="upcoming"&&Date.parse(t.due)<=now+7*86400000)result.nextSevenDays++;}return result;}

export function updateTaskStatus(task,status,time){return normalizeTask({...task,status,resolvedAt:status==="pending"?null:time});}

function calendarStamp(time){if(!validTime(time))throw new Error("Invalid calendar time.");return time.replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");}

export function buildCalendar(tasks,createdAt){
  const pending=normalizePlan({version:1,tasks}).tasks.filter(t=>t.status==="pending");
  if(!pending.length)throw new Error("Select at least one pending task.");
  const stamp=calendarStamp(createdAt);
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//NEXORA//Care Planner//EN","CALSCALE:GREGORIAN"];
  for(const t of pending)lines.push("BEGIN:VEVENT","UID:"+t.id+"@nexora-care","DTSTAMP:"+stamp,"DTSTART:"+calendarStamp(t.due),"SUMMARY:Personal reminder","CLASS:PRIVATE","TRANSP:TRANSPARENT","END:VEVENT");
  return lines.concat("END:VCALENDAR","").join("\r\n");
}
