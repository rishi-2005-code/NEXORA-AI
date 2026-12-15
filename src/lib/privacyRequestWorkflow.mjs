export function validatePrivacyRequestCompletion(request, resolutionNote) {
  const note = typeof resolutionNote === "string" ? resolutionNote.trim() : "";
  if (!request || request.status !== "in_review") {
    throw new Error("Move the privacy request to review before completing it.");
  }
  if (!note) throw new Error("Record the actual resolution and delivery details before completing this request.");
  if (["access", "export"].includes(request.request_type)) {
    if (typeof request.export_package_generated_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(request.export_package_generated_at) || !Number.isFinite(Date.parse(request.export_package_generated_at))) {
      throw new Error("Prepare the patient-data export before completing this access/export request.");
    }
    if (note.length < 30) {
      throw new Error("For access/export requests, enter at least 30 characters describing how and when the package was securely delivered.");
    }
  }
  return note;
}
