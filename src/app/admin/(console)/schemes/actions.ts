"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";

const STAGES = ["Aspiring", "New", "Micro", "Growing", "Established"];

export async function saveScheme(id: number, fd: FormData) {
  const admin = await requireAdmin();
  const s = (k: string, n = 500) => String(fd.get(k) || "").trim().slice(0, n);
  const pick = (k: string, ok: string[], dflt: string) => (ok.includes(s(k)) ? s(k) : dflt);
  const back = (msg: string) => redirect(`/admin/schemes/${id || "new"}?err=${encodeURIComponent(msg)}`);

  const data = {
    name: s("name", 200), level: pick("level", ["Central", "State"], "Central"), state: s("state", 2),
    ministry: s("ministry", 200), fundingType: s("fundingType", 60), beneficiaries: s("beneficiaries"),
    benefit: s("benefit"), description: s("description", 3000), link: s("link"),
    stages: fd.getAll("stages").map(String).filter((x) => STAGES.includes(x)).join(","),
    socialBasis: pick("socialBasis", ["any", "central", "state"], "any"),
    applicant: pick("applicant", ["any", "individual", "business"], "any"),
    requiresUdyam: !!fd.get("requiresUdyam"), newUnitOnly: !!fd.get("newUnitOnly"),
    status: pick("status", ["draft", "published"], "draft"),
  };
  if (!data.name || !data.ministry || !data.fundingType || !data.benefit) back("Name, ministry, funding type and benefit are required.");
  if (!/^https:\/\//.test(data.link)) back("Official link must start with https://");
  if (data.level === "State" && !data.state) back("Choose the state for a State scheme.");
  if (data.level === "Central") data.state = "";

  const verified = fd.get("markVerified") ? { verifiedAt: new Date() } : {};
  const saved = id ? await db.scheme.update({ where: { id }, data: { ...data, ...verified } }) : await db.scheme.create({ data });
  await audit(admin.id, id ? "scheme:update" : "scheme:create", `${saved.name} [${saved.status}] (scheme ${saved.id})`);
  revalidatePath("/schemes");
  redirect("/admin/schemes");
}

export async function deleteScheme(id: number) {
  const admin = await requireAdmin();
  const s = await db.scheme.delete({ where: { id } });
  await audit(admin.id, "scheme:delete", `${s.name} (scheme ${id})`);
  revalidatePath("/schemes");
  redirect("/admin/schemes");
}
