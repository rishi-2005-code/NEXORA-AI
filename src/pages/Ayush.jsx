import { independentModuleUrl } from "@/lib/independentModuleUrl";
export default function Ayush(){
  const target=independentModuleUrl("ayush");
  return <section className="p-6 space-y-4"><h1 className="text-xl font-bold">NEXORA AYUSH</h1><p>OpenAI-powered educational information about Ayurveda, Yoga, Unani, Siddha and Homeopathy. Evidence and safety cautions are included; not a substitute for medical care. Fictional cases only.</p>{target?<a className="inline-block rounded-lg bg-[#418E66] px-4 py-3 text-white" href={target}>Open independent AYUSH</a>:<p role="status">Independent service not configured. No Base44 fallback.</p>}<p className="text-sm">Legacy AYUSH diary records have not been migrated. This preview does not store consultation records.</p></section>;
}
