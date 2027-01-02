import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { OPP_CATEGORIES, parseOppPost } from "@/lib/opportunities";
import { deleteOpportunity, saveOpportunity } from "../actions";
import { DateInput } from "@/design/DateInput";

export default async function EditOpportunity({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  await requireAdmin("operations", "see");
  const { id: raw } = await params;
  const { err } = await searchParams;
  const isNew = raw === "new";
  const id = isNew ? 0 : Number(raw);
  if (!isNew && (!Number.isInteger(id) || id <= 0)) notFound();

  const post = id ? await db.post.findFirst({ where: { id, kind: "OPPORTUNITY" } }) : null;
  if (!isNew && !post) notFound();
  const parsed = post ? parseOppPost(post) : null;

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl">{isNew ? "Add opportunity" : "Edit opportunity"}</h1>
        <Link href="/admin/opportunities" className="text-sm text-bluetext underline">← Back to opportunities</Link>
      </div>
      {err && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{err}</p>}

      <form action={saveOpportunity.bind(null, id)} className="card space-y-4">
        <div>
          <label className="block text-sm font-semibold">Title</label>
          <input name="title" required defaultValue={parsed?.title ?? ""} className="field mt-1" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-semibold">Category</label>
            <select name="category" defaultValue={parsed?.category ?? "tender"} className="field mt-1">
              {OPP_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold">Status</label>
            <select name="status" defaultValue={parsed?.status ?? "draft"} className="field mt-1">
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-semibold">Issuing organisation / provider</label>
            <input name="provider" required defaultValue={parsed?.provider ?? ""} className="field mt-1" />
          </div>
          <div>
            <label className="block text-sm font-semibold">Deadline (optional, YYYY-MM-DD)</label>
            <DateInput name="deadline" defaultValue={parsed?.deadline ?? ""} className="field mt-1" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-semibold">Scope</label>
            <select name="level" defaultValue={parsed?.level ?? "State"} className="field mt-1">
              <option value="Central">Central</option>
              <option value="State">State</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold">State code (if State)</label>
            <input name="state" placeholder="TS or AP" defaultValue={parsed?.state ?? "TS"} className="field mt-1" />
          </div>
        </div>
        <div>
          <label className="block text-sm font-semibold">Summary</label>
          <input name="summary" required defaultValue={parsed?.summary ?? ""} className="field mt-1" />
        </div>
        <div>
          <label className="block text-sm font-semibold">Full description</label>
          <textarea name="description" rows={3} defaultValue={parsed?.description ?? ""} className="field mt-1" />
        </div>
        <div>
          <label className="block text-sm font-semibold">Eligibility criteria (one per line)</label>
          <textarea name="eligibility" rows={3} defaultValue={parsed?.eligibility.join("\n") ?? ""} className="field mt-1" />
        </div>
        <div>
          <label className="block text-sm font-semibold">External application link (https://…)</label>
          <input name="link" type="url" required placeholder="https://" defaultValue={parsed?.link ?? ""} className="field mt-1" />
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button className="btn">{isNew ? "Create opportunity" : "Save changes"}</button>
        </div>
      </form>

      {!isNew && (
        <form action={deleteOpportunity.bind(null, id)}>
          <button className="text-sm font-semibold text-red-700 underline">Delete opportunity</button>
        </form>
      )}
    </div>
  );
}
