import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { SECTORS } from "@/lib/org";

const VIS = ["visible", "approval", "masked"] as const;
const VIS_LABEL = { visible: "Always visible to members", approval: "Visible after I approve a request", masked: "Always masked" };
const EDITABLE = ["occupation", "enterpriseName", "sector", "products", "city", "website", "bizDesc"] as const;

async function save(fd: FormData) {
  "use server";
  const m = await requireMember();
  const d = JSON.parse(m.data);
  for (const k of EDITABLE) d[k] = String(fd.get(k) || "").trim().slice(0, 1000);
  const email = String(fd.get("email") || "").trim();
  const v = (k: string) => (VIS as readonly string[]).includes(String(fd.get(k))) ? String(fd.get(k)) : "masked";
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(d), mobileVis: v("mobileVis"), emailVis: v("emailVis"), publicConsent: !!fd.get("publicConsent"), ...(/^\S+@\S+\.\S+$/.test(email) ? { email } : {}) } });
  revalidatePath("/app/profile");
}

export default async function Profile() {
  const m = await requireMember();
  const d = JSON.parse(m.data);
  const F = ({ k, label }: { k: string; label: string }) => <div><label className="lbl" htmlFor={k}>{label}</label><input id={k} name={k} defaultValue={d[k] ?? ""} className="field" /></div>;
  return (
    <form action={save} className="space-y-6">
      <section className="card grid gap-4 sm:grid-cols-2">
        <h1 className="text-2xl sm:col-span-2">Profile</h1>
        <div><p className="lbl">Name</p><p className="min-h-11 py-2">{m.name}</p></div>
        <div><p className="lbl">Mobile (login)</p><p className="min-h-11 py-2">{m.mobile}</p></div>
        <div><label className="lbl" htmlFor="email">Email</label><input id="email" name="email" type="email" defaultValue={m.email} className="field" /></div>
        <F k="occupation" label="Occupation / profession" />
        <F k="enterpriseName" label="Business name" />
        <div><label className="lbl" htmlFor="sector">Sector</label><select id="sector" name="sector" defaultValue={d.sector ?? ""} className="field"><option value="">—</option>{SECTORS.map((s) => <option key={s}>{s}</option>)}</select></div>
        <F k="products" label="Products & services" />
        <F k="city" label="City" />
        <F k="website" label="Website / social" />
        <div className="sm:col-span-2"><label className="lbl" htmlFor="bizDesc">About your business</label><textarea id="bizDesc" name="bizDesc" rows={3} defaultValue={d.bizDesc ?? ""} className="field" /></div>
        <p className="text-sm text-slate sm:col-span-2">Your community and certificate are never shown to other members. To change your name or date of birth, contact support.</p>
      </section>
      <section className="card space-y-4">
        <h2 className="text-lg">Contact privacy</h2>
        {([["mobileVis", "Mobile / WhatsApp", m.mobileVis], ["emailVis", "Email", m.emailVis]] as const).map(([k, l, val]) => (
          <fieldset key={k}><legend className="lbl">{l}</legend><div className="flex flex-wrap gap-2">
            {VIS.map((v) => <label key={v} className="flex min-h-11 items-center gap-2 rounded-md border border-mist px-3 text-sm"><input type="radio" name={k} value={v} defaultChecked={val === v} />{VIS_LABEL[v]}</label>)}
          </div></fieldset>))}
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="publicConsent" defaultChecked={m.publicConsent} className="mt-1 size-4" />If I am a top performer, BECCI may show my name on the public website.</label>
      </section>
      <button className="btn">Save profile</button>
    </form>
  );
}
