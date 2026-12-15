const text = (value, max = 120) => typeof value === "string" ? value.trim().slice(0, max) : "";

export function normalizeIntegrationHealthEvent(input) {
  const integration_key = text(input?.integration_key, 80);
  const operation = text(input?.operation, 100);
  const outcome = input?.outcome === "success" || input?.outcome === "failure" ? input.outcome : "";
  const status_code = Number.isInteger(input?.status_code) && input.status_code >= 100 && input.status_code <= 599
    ? input.status_code : null;
  const rawDuration = input?.duration_ms;
  const duration_ms = typeof rawDuration === 'number' || (typeof rawDuration === 'string' && /^\d+(?:\.\d+)?$/.test(rawDuration.trim())) ? Number(rawDuration) : NaN;
  if (!integration_key || !operation || !outcome) throw new Error("Integration, operation and outcome are required.");
  if (!Number.isFinite(duration_ms) || duration_ms < 0 || duration_ms > 120000) {
    throw new Error("Integration duration must be between 0 and 120000 milliseconds.");
  }
  const checked_at = typeof input.checked_at === "string" && Number.isFinite(Date.parse(input.checked_at))
    ? new Date(input.checked_at).toISOString()
    : new Date().toISOString();
  return {
    integration_key,
    operation,
    outcome,
    status_code,
    duration_ms: Math.round(duration_ms),
    failure_code: text(input.failure_code, 80),
    checked_at
  };
}

export function summarizeIntegrationHealth(events = []) {
  const valid = [];
  for (const event of Array.isArray(events) ? events : []) {
    try { valid.push(normalizeIntegrationHealthEvent(event)); } catch { /* Ignore malformed stored telemetry. */ }
  }
  valid.sort((a, b) => b.checked_at.localeCompare(a.checked_at));
  const groups = new Map();
  for (const event of valid) {
    if (!groups.has(event.integration_key)) groups.set(event.integration_key, []);
    groups.get(event.integration_key).push(event);
  }
  const by_integration = [...groups.entries()].map(([integration_key, rows]) => {
    const successes = rows.filter((row) => row.outcome === "success").length;
    const failures = rows.length - successes;
    const durations = rows.map((row) => row.duration_ms);
    return {
      integration_key,
      attempts: rows.length,
      successes,
      failures,
      success_rate: Math.round((successes / rows.length) * 1000) / 10,
      average_duration_ms: Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length),
      last_checked_at: rows[0].checked_at,
      last_outcome: rows[0].outcome
    };
  }).sort((a, b) => a.integration_key.localeCompare(b.integration_key));
  const successes = valid.filter((row) => row.outcome === "success").length;
  return {
    sample_size: valid.length,
    successes,
    failures: valid.length - successes,
    success_rate: valid.length ? Math.round((successes / valid.length) * 1000) / 10 : null,
    average_duration_ms: valid.length ? Math.round(valid.reduce((sum, row) => sum + row.duration_ms, 0) / valid.length) : null,
    latest_events: valid.slice(0, 50),
    by_integration
  };
}
