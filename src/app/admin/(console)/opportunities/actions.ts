"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { OPP_CATEGORIES, parseOppPost, type OppCategory, type PostOppBody } from "@/lib/opportunities";

const clean = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

export async function saveOpportunity(id: number, fd: FormData) {
  const admin = await requireAdmin();
  const title = clean(fd.get("title"), 180);
  const category = clean(fd.get("category"), 40) as OppCategory;
  const provider = clean(fd.get("provider"), 140);
  const level = clean(fd.get("level"), 40) || "State";
  const state = clean(fd.get("state"), 20);
  const deadline = clean(fd.get("deadline"), 20);
  const summary = clean(fd.get("summary"), 500);
  const description = clean(fd.get("description"), 3000);
  const eligibility = clean(fd.get("eligibility"), 1500);
  const link = clean(fd.get("link"), 400);
  const status = fd.get("status") === "published" ? "published" : "draft";

  const back = (msg: string) => redirect(`/admin/opportunities/${id || "new"}?err=${encodeURIComponent(msg)}`);
  if (!title || !provider || !summary) back("Title, provider and summary are required.");
  if (!OPP_CATEGORIES.some((c) => c.value === category)) back("Choose a valid category.");
  if (!/^https:\/\//.test(link)) back("External application link must start with https://");

  const body: PostOppBody = { category, provider, level, state, summary, description, eligibility, deadline, status };
  const saved = id
    ? await db.post.update({ where: { id }, data: { title, body: JSON.stringify(body), link } })
    : await db.post.create({ data: { kind: "OPPORTUNITY", title, body: JSON.stringify(body), link } });

  await audit(admin.id, id ? "opportunity:update" : "opportunity:create", `${saved.title} [${status}] (post ${saved.id})`);
  revalidatePath("/opportunities");
  revalidatePath("/admin/opportunities");
  redirect("/admin/opportunities");
}

export async function toggleOpportunityStatus(id: number, nextStatus: "published" | "draft") {
  const admin = await requireAdmin();
  const p = await db.post.findFirst({ where: { id, kind: "OPPORTUNITY" } });
  if (!p) return;
  const parsed = parseOppPost(p);
  if (!parsed) return;
  const body: PostOppBody = {
    category: parsed.category,
    provider: parsed.provider,
    level: parsed.level,
    state: parsed.state,
    summary: parsed.summary,
    description: parsed.description,
    eligibility: parsed.eligibility.join("\n"),
    deadline: parsed.deadline ?? "",
    status: nextStatus,
  };
  await db.post.update({ where: { id }, data: { body: JSON.stringify(body) } });
  await audit(admin.id, `opportunity:${nextStatus}`, `${p.title} (post ${id})`);
  revalidatePath("/opportunities");
  revalidatePath("/admin/opportunities");
}

export async function deleteOpportunity(id: number) {
  const admin = await requireAdmin();
  const p = await db.post.delete({ where: { id } });
  await audit(admin.id, "opportunity:delete", `${p.title} (post ${id})`);
  revalidatePath("/opportunities");
  revalidatePath("/admin/opportunities");
  redirect("/admin/opportunities");
}

export async function toggleSchemeStatus(id: number, nextStatus: "published" | "draft") {
  const admin = await requireAdmin();
  const s = await db.scheme.update({ where: { id }, data: { status: nextStatus } });
  await audit(admin.id, `scheme:${nextStatus}`, `${s.name} (scheme ${id})`);
  revalidatePath("/opportunities");
  revalidatePath("/schemes");
  revalidatePath("/admin/opportunities");
}
