const text = (value) => typeof value === "string" ? value.trim() : "";

export function normalizeRxNormCandidates(payload) {
  const candidates = payload?.approximateGroup?.candidate;
  if (!Array.isArray(candidates)) return [];
  return candidates.slice(0, 10).map((candidate) => ({
    rxcui: text(candidate.rxcui),
    name: text(candidate.name),
    score: Number.isFinite(Number(candidate.score)) ? Number(candidate.score) : null,
    source: text(candidate.source)
  })).filter((candidate) => candidate.rxcui && candidate.name);
}

export function normalizeMedicationSafetyResult(payload) {
  const valid = ["clear", "alert", "indeterminate"];
  const allergy = valid.includes(payload?.allergy_status) ? payload.allergy_status : "indeterminate";
  const interaction = valid.includes(payload?.interaction_status) ? payload.interaction_status : "indeterminate";
  const alerts = Array.isArray(payload?.alerts) ? payload.alerts.slice(0, 30).map((item) => ({
    type: text(item?.type).slice(0, 80),
    severity: ["critical", "high", "moderate", "low", "unknown"].includes(item?.severity) ? item.severity : "unknown",
    summary: text(item?.summary).slice(0, 600),
    reference: text(item?.reference).slice(0, 500)
  })).filter((item) => item.summary) : [];
  return {
    provider: text(payload?.provider).slice(0, 120),
    provider_version: text(payload?.provider_version).slice(0, 80),
    allergy_status: allergy,
    interaction_status: interaction,
    overall_status: allergy === "alert" || interaction === "alert" || alerts.length > 0 ? "alert" : allergy === "clear" && interaction === "clear" ? "clear" : "indeterminate",
    alerts
  };
}

export function toPharmacistReviewState(assessment) {
  return {
    allergy_check_status: assessment.allergy_status === "clear" ? "reviewed_no_issue" : assessment.allergy_status === "alert" ? "issue_flagged" : "not_checked",
    interaction_check_status: assessment.interaction_status === "clear" ? "reviewed_no_issue" : assessment.interaction_status === "alert" ? "issue_flagged" : "not_checked"
  };
}
