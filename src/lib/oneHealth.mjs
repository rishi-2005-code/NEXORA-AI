export const MAX_OBSERVATIONS = 100;

function cleanText(value, limit, required=false) {
  if (typeof value !== 'string') throw new Error('Expected text.');
  const clean=value.trim();
  if ((required && !clean) || clean.length>limit) throw new Error('Missing or oversized text (maximum '+limit+' characters).');
  return clean;
}

export function normalizeObservation(value) {
  if (!value || !['human','pet'].includes(value.kind)) throw new Error('Choose human or pet.');
  if (typeof value.time !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.time)) throw new Error('Choose a valid observation time.');
  const timestamp=new Date(value.time);
  if (!Number.isFinite(timestamp.getTime()) || timestamp.toISOString()!==value.time) throw new Error('Choose a valid observation time.');
  return {kind:value.kind,alias:cleanText(value.alias,80,true),time:value.time,note:cleanText(value.note,1000,true)};
}

export function normalizeIncident(value) {
  if (!value || value.version!==1 || !Array.isArray(value.observations) || value.observations.length>MAX_OBSERVATIONS) throw new Error('Unsupported journal format or too many observations (maximum 100).');
  return {version:1,title:cleanText(value.title,120,true),context:cleanText(value.context,2000),observations:value.observations.map(normalizeObservation)};
}

export function timeline(incident, kind='all') {
  return incident.observations.map((entry,index)=>({entry,index})).filter(({entry})=>kind==='all'||entry.kind===kind).sort((a,b)=>a.entry.time.localeCompare(b.entry.time)||a.index-b.index);
}

export function buildHandoff(incident, kind) {
  if (!['human','pet'].includes(kind)) throw new Error('Select a report audience.');
  const journal=normalizeIncident(incident);
  const rows=timeline(journal,kind);
  const otherCount=journal.observations.length-rows.length;
  return [
    'VITALKIN AI — ONE HEALTH HANDOFF',
    'Audience: '+(kind==='human'?'Human healthcare professional':'Veterinarian'),
    'Incident: '+journal.title,
    'Shared context (user-entered): '+(journal.context||'Not provided'),
    'Observations for this audience: '+rows.length,
    'Other-category observations recorded: '+otherCount+' (details omitted)',
    'All times are UTC; observations are self-reported.',
    '',
    ...rows.flatMap(({entry})=>[entry.time+' | '+entry.alias,entry.note,'']),
    'This report documents observations only. It does not establish a shared cause or provide a diagnosis.',
  ].join('\n');
}
