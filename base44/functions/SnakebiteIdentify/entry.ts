// Retired on the migration branch. The independent OpenAI service is the replacement.
export default async function() {
  return Response.json({error:'Legacy AI endpoint retired. Open the independent NEXORA module.'},{status:410});
}
