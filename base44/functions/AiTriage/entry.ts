// Retired: human and pet consults use the independent OpenAI gateway.
// Publish this retirement with the legacy deployment only after migration acceptance.
export default async function() {
  return Response.json({ error: 'Legacy AI triage is retired. Use the independent NEXORA chat.' }, { status: 410 });
}
