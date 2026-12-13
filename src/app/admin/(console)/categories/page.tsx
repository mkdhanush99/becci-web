import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { FEATURES } from "@/lib/org";
import { saveCategory } from "../actions";

export default async function Categories() {
  await requireAdmin("masterdata", "see");
  const cats = await db.category.findMany({ orderBy: { id: "asc" } });
  return (
    <div>
      <h1 className="text-2xl">Membership categories & feature access</h1>
      <p className="mt-1 text-sm text-slate">Tick what each category can use. Enforced on the server for every page. Business Networking should stay limited to Networking Membership. Categories with a fee are the plans members can buy online.</p>
      <div className="mt-6 space-y-4">
        {[...cats, { id: 0, name: "", fee: 0, term: "annual", payUrl: "", features: "", upkeepFee: 0 }].map((c) => (
          <form key={c.id} action={saveCategory} className="card">
            <input type="hidden" name="id" value={c.id} />
            <div className="grid gap-3 sm:grid-cols-[1fr_10rem_10rem_auto]">
              <input name="name" defaultValue={c.name} placeholder="New category name" required className="field" />
              <input name="fee" type="number" min={0} defaultValue={c.fee} className="field" aria-label="Fee (₹)" />
              <select name="term" defaultValue={c.term} className="field" aria-label="Term"><option value="annual">Annual</option><option value="lifetime">Lifetime</option></select>
              <button className="btn">{c.id ? "Save" : "Add"}</button>
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm">Yearly maintenance fee for lifetime plans (₹)
              <input name="upkeepFee" type="number" min={0} defaultValue={c.upkeepFee} className="field w-32" aria-label="Yearly maintenance fee (₹)" /></label>
            <input name="payUrl" type="url" defaultValue={c.payUrl} placeholder="Cashfree Payment Form link (optional, https://payments.cashfree.com/forms/…)" className="field mt-3 w-full" aria-label="Cashfree Payment Form link" />
            <p className="mt-1 text-xs text-slate">While set, members pay this plan on the Cashfree form and the Secretariat activates them after checking the payment in Cashfree. Clear it to use the automatic checkout.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {Object.entries(FEATURES).map(([k, l]) => (
                <label key={k} className="flex min-h-11 items-center gap-2 rounded-md border border-mist px-3 text-sm">
                  <input type="checkbox" name="f" value={k} defaultChecked={c.features.split(",").includes(k)} />{l}</label>))}
            </div>
          </form>))}
      </div>
    </div>
  );
}
