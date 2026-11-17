import Page from "@/components/Page";
import { SECTORS } from "@/lib/org";
export const metadata = { title: "Wings, Sectors & Chapters" };
export default function Wings() {
  return (
    <Page title="Wings, Sectors & Chapters" intro="Organised National → State → District → City. Launching in Telangana and Andhra Pradesh.">
      <h2 className="text-2xl">Wings</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="card"><h3 className="text-lg">Women’s Wing</h3><p className="mt-2 text-slate">Supporting women entrepreneurs with networks, finance access and mentorship.</p></div>
        <div className="card"><h3 className="text-lg">Youth Wing</h3><p className="mt-2 text-slate">Helping students and young innovators start and grow enterprises.</p></div>
      </div>
      <h2 className="mt-10 text-2xl">Sectors</h2>
      <div className="mt-4 flex flex-wrap gap-2">{SECTORS.map((s) => <span key={s} className="pill text-sm">{s}</span>)}</div>
      <h2 className="mt-10 text-2xl">State chapters</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {["Telangana", "Andhra Pradesh"].map((s) => <div key={s} className="card"><h3 className="text-lg">{s}</h3><p className="mt-2 text-sm text-slate">District and city chapters to be announced.</p></div>)}
      </div>
    </Page>
  );
}
