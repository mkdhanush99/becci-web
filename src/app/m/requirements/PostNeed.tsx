"use client";
// Post a requirement from the phone through the website's createRequirement action (same limits and checks).
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Megaphone } from "lucide-react";
import { Sheet } from "@/mobile/Sheet";
import { createRequirement } from "@/app/(member)/requirements/actions";

const blank = { title: "", description: "", category: "Other", productOrService: "Product" as "Product" | "Service", quantity: "", location: "", budget: "", expectedDate: "" };

export function PostNeed({ sectors }: { sectors: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = () => start(async () => {
    setError(null);
    if (!f.title.trim() || !f.description.trim()) { setError("Add what you need and a short description."); return; }
    const r = await createRequirement(f);
    if ("error" in r && r.error) { setError(r.error); return; }
    if ("id" in r) { setOpen(false); setF(blank); router.push(`/m/requirements/${r.id}?posted=1`); }
  });
  return (
    <>
      <button type="button" className="mx-btn mx-btn-primary press mt-4 w-full" onClick={() => { setError(null); setOpen(true); }} data-post-need><Megaphone size={20} aria-hidden />Post a need</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Post a need">
        <div className="flex flex-col gap-4">
          <label className="mx-field"><span>What do you need?</span><input className="input" maxLength={150} value={f.title} onChange={set("title")} placeholder="For example: 500 corrugated boxes" /></label>
          <div className="seg" role="radiogroup" aria-label="Product or service">
            {(["Product", "Service"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={f.productOrService === k} className="press" onClick={() => setF({ ...f, productOrService: k })}>{k}</button>)}
          </div>
          <label className="mx-field"><span>Details</span><textarea className="input" maxLength={3000} value={f.description} onChange={set("description")} placeholder="Size, grade, delivery terms, anything a supplier should know" /></label>
          <label className="mx-field"><span>Sector</span><select className="input" value={f.category} onChange={set("category")}>{sectors.map((s) => <option key={s}>{s}</option>)}</select></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="mx-field"><span>Quantity (optional)</span><input className="input" maxLength={200} value={f.quantity} onChange={set("quantity")} /></label>
            <label className="mx-field"><span>Needed by (optional)</span><input className="input" type="date" value={f.expectedDate} onChange={set("expectedDate")} /></label>
          </div>
          <label className="mx-field"><span>Location (optional)</span><input className="input" maxLength={120} value={f.location} onChange={set("location")} placeholder="City, state" /></label>
          <label className="mx-field"><span>Budget (optional)</span><input className="input" maxLength={120} value={f.budget} onChange={set("budget")} /></label>
          <p className="text-[13px] text-[#5E6878]">All members can see it. Do not include phone numbers or private details.</p>
          {error && <p className="note note-err" role="alert">{error}</p>}
          <button type="button" className="mx-btn mx-btn-primary press w-full" disabled={pending} onClick={submit}>{pending ? "Posting…" : "Post requirement"}</button>
        </div>
      </Sheet>
    </>
  );
}
