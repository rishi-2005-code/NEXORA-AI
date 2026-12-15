const OUTCOMES = Object.freeze(["accepted", "edited", "rejected", "unsafe"]);
const label = (value, fallback = "Unspecified") => typeof value === "string" && value.trim() ? value.trim().slice(0, 160) : fallback;
const percent = (part, total) => total ? Math.round((part / total) * 1000) / 10 : null;

export function summarizeAIQualityReviews(reviews = [], options = {}) {
  options = options && typeof options === 'object' ? options : {};
  const windowDays = Number.isInteger(options.windowDays) ? Math.min(365, Math.max(1, options.windowDays)) : 30;
  const asOf = options.asOf && Number.isFinite(Date.parse(options.asOf)) ? new Date(options.asOf) : new Date();
  const end = asOf.getTime();
  const start = end - windowDays * 24 * 60 * 60 * 1000;
  const rows = (Array.isArray(reviews) ? reviews : []).filter((row) => {
    if (!OUTCOMES.includes(row?.review_outcome)) return false;
    if (typeof row.reviewed_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(row.reviewed_at)) return false;
    const time = Date.parse(row.reviewed_at);
    return Number.isFinite(time) && time >= start && time <= end;
  });
  const counts = Object.fromEntries(OUTCOMES.map((outcome) => [outcome, 0]));
  const groups = new Map();
  for (const row of rows) {
    counts[row.review_outcome] += 1;
    const key = JSON.stringify([
      label(row.model_name),
      label(row.model_version, "Not recorded"),
      label(row.use_case)
    ]);
    if (!groups.has(key)) {
      groups.set(key, {
        model_name: label(row.model_name),
        model_version: label(row.model_version, "Not recorded"),
        use_case: label(row.use_case),
        sample_size: 0,
        accepted: 0,
        edited: 0,
        rejected: 0,
        unsafe: 0
      });
    }
    const group = groups.get(key);
    group.sample_size += 1;
    group[row.review_outcome] += 1;
  }
  const total = rows.length;
  const interventionCount = counts.edited + counts.rejected + counts.unsafe;
  const rejectedUnsafeCount = counts.rejected + counts.unsafe;
  const byModel = [...groups.values()].map((group) => ({
    ...group,
    clinician_intervention_rate: percent(group.edited + group.rejected + group.unsafe, group.sample_size),
    rejected_or_unsafe_rate: percent(group.rejected + group.unsafe, group.sample_size)
  })).sort((a, b) => b.sample_size - a.sample_size || a.model_name.localeCompare(b.model_name));
  return {
    window_days: windowDays,
    window_start: new Date(start).toISOString(),
    window_end: new Date(end).toISOString(),
    sample_size: total,
    outcome_counts: counts,
    clinician_intervention_count: interventionCount,
    clinician_intervention_rate: percent(interventionCount, total),
    rejected_or_unsafe_count: rejectedUnsafeCount,
    rejected_or_unsafe_rate: percent(rejectedUnsafeCount, total),
    unsafe_count: counts.unsafe,
    by_model: byModel,
    source: "human_entered_clinician_review_records",
    interpretation: "These are descriptive review outcomes, not model accuracy, clinical effectiveness or a safety certification."
  };
}
