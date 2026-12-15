// Data-format validation only: these are not clinical reference ranges.
export const VITAL_UNITS = { heart_rate: 'bpm', spo2: '%', steps: 'steps', fall: '' };

export function normalizeVital(type, input) {
  if (!Object.hasOwn(VITAL_UNITS, type)) return null;
  if (typeof input !== 'number' && typeof input !== 'string') return null;
  if (typeof input === 'string' && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(input.trim())) return null;
  const value = Number(input);
  if (!Number.isFinite(value)) return null;
  if (type === 'heart_rate' && (!Number.isSafeInteger(value) || value <= 0)) return null;
  if (type === 'spo2' && (value <= 0 || value > 100)) return null;
  if (type === 'steps' && (!Number.isSafeInteger(value) || value < 0)) return null;
  if (type === 'fall' && value !== 1) return null;
  return { type, value, unit: VITAL_UNITS[type] };
}

export function summarizeVitals(records, subject) {
  const entries = (Array.isArray(records) ? records : []).flatMap(record => {
    if (!record || record.subject !== subject) return [];
    const reading = normalizeVital(record.type, record.value);
    if (!reading) return [];
    const time = Date.parse(record.created_date);
    return Number.isFinite(time) ? [{ ...reading, time }] : [];
  }).sort((a, b) => b.time - a.time);

  function metric(type) {
    const readings = entries.filter(entry => entry.type === type);
    if (!readings.length) return null;
    const values = readings.map(entry => entry.value);
    return {
      count: values.length,
      latest: values[0],
      average: Math.round(values.reduce((sum, value) => sum + value / values.length, 0) * 10) / 10,
      min: Math.min(...values),
      max: Math.max(...values),
    };
  }

  return {
    heart_rate: metric('heart_rate'),
    spo2: metric('spo2'),
    latestSteps: entries.find(entry => entry.type === 'steps')?.value ?? null,
    fallCount: entries.filter(entry => entry.type === 'fall').length,
    count: entries.length,
  };
}
