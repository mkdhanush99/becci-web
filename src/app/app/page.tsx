import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { FEATURES, STATUS } from "@/lib/org";
import { chooseCategory, uploadMoreDocs } from "./actions";

const FLOW = ["TEMPORARY", "UNDER_VERIFICATION", "APPROVED", "ACTIVE"];

export default async function Dashboard() {
  const m = await requireMember();
  const st = STATUS[m.status] ?? STATUS.TEMPORARY;
  const step = FLOW.indexOf(m.status === "DOCS_REQUIRED" ? "UNDER_VERIFICATION" : m.status);
  const cats = m.status === "APPROVED" ? await db.category.findMany() : [];
  const bad = ["REJECTED", "HOLD", "CANCELLED"].includes(m.status);
  return (
    <div className="space-y-6">
      <section className={`card border-l-4 ${bad ? "border-l-red-700" : m.status === "ACTIVE" ? "border-l-teal" : "border-l-horizon"}`}>
        <p className="text-sm font-semibold uppercase tracking-wide text-slate">Membership status</p>
        <h1 className="mt-1 text-2xl">{st.label}</h1>
        <p className="mt-2 text-slate">{st.msg}</p>
        {m.statusNote && <p className="mt-3 rounded-md bg-tint p-3 text-sm"><b>Note from verification team:</b> {m.statusNote}</p>}
        {!bad && step >= 0 && (
          <ol className="mt-6 grid grid-cols-4 gap-2 text-xs sm:text-sm">
            {["Submitted", "Verification", "Approved", "Active"].map((l, i) => (
              <li key={l} className={`border-t-4 pt-2 ${i <= step ? "border-teal font-semibold text-navy" : "border-mist text-stone"}`}>{l}</li>))}
          </ol>)}
      </section>

      {m.status === "DOCS_REQUIRED" && (
        <form action={uploadMoreDocs} className="card space-y-3">
          <h2 className="text-lg">Upload requested document</h2>
          <input type="file" name="doc" required accept="application/pdf,image/jpeg,image/png" className="field" />
          <button className="btn">Upload</button>
        </form>)}

      {m.status === "APPROVED" && (
        <section className="card">
          <h2 className="text-lg">Choose your membership category</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {cats.map((c) => (
              <form key={c.id} action={chooseCategory} className="rounded-lg border border-mist p-4">
                <input type="hidden" name="categoryId" value={c.id} />
                <p className="font-display font-bold text-navy">{c.name}</p>
                <p className="text-sm text-slate">{c.fee ? `₹${c.fee.toLocaleString("en-IN")}` : "Fee to be announced"}</p>
                <ul className="mt-2 text-sm text-slate">{c.features.split(",").filter(Boolean).map((f) => <li key={f}>✓ {FEATURES[f] ?? f}</li>)}</ul>
                <button className="btn mt-3 w-full">Select</button>
              </form>))}
          </div>
        </section>)}

      <section className="card">
        <h2 className="text-lg">Your application</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div><dt className="text-slate">Type</dt><dd>{m.type === "BUSINESS" ? "Business" : "Individual"}</dd></div>
          <div><dt className="text-slate">Mobile</dt><dd>{m.mobile}</dd></div>
          <div><dt className="text-slate">Email</dt><dd>{m.email}</dd></div>
          <div><dt className="text-slate">Applied on</dt><dd>{m.createdAt.toLocaleDateString("en-IN")}</dd></div>
        </dl>
      </section>
    </div>
  );
}
