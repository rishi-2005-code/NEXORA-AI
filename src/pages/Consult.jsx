import { useSearchParams } from "react-router-dom";

// The independent chat uses its own authenticated origin and server-side OpenAI key.
// No Base44 SDK, chat history, uploads or AI fallback are used in this route.
export default function Consult() {
  const [params] = useSearchParams();
  const subject = params.get("subject") === "pet" ? "pet" : "human";
  let target = null;
  try {
    const raw = import.meta.env.VITE_NEXORA_INDEPENDENT_URL || (import.meta.env.DEV ? "http://127.0.0.1:8080" : "");
    const url = new URL(raw);
    const local = import.meta.env.DEV && url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname);
    if ((url.protocol === "https:" || local) && !url.username && !url.password) {
      target = new URL("/chat", url.origin);
      target.searchParams.set("subject", subject);
    }
  } catch { /* fail closed if deployment configuration is missing */ }
  return (
    <section className="p-6 space-y-4">
      <h1 className="text-xl font-bold">{subject === "pet" ? "NEXORA Pet Vet" : "NEXORA AI Consult"}</h1>
      <p className="text-sm">The new AI information chat uses the OpenAI API through NEXORA's independent backend. It requires a separate independent account and is a synthetic-data preview, not a diagnosis or emergency service.</p>
      {target ? <a className="inline-block rounded-lg bg-[#418E66] px-4 py-3 text-white" href={target.href}>Open independent AI chat</a> : <p role="status" className="text-amber-300">Independent chat service is not configured. No legacy AI fallback is available.</p>}
    </section>
  );
}
