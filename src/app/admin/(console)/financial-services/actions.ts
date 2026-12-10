"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { FINANCE_CATEGORIES } from "@/lib/gromo";

/** Saves which storefront categories members see and their order. */
export async function saveFinanceCategories(fd: FormData) {
  const a = await requireAdmin();
  const rows = FINANCE_CATEGORIES.map((c, i) => {
    const n = Number(fd.get(`sort_${c.slug}`));
    return { slug: c.slug, enabled: fd.get(`on_${c.slug}`) === "on", sort: Number.isFinite(n) && n > 0 ? Math.min(99, Math.round(n)) : i + 1 };
  });
  await db.$transaction(rows.map((r) => db.financeCategory.upsert({ where: { slug: r.slug }, create: r, update: { enabled: r.enabled, sort: r.sort } })));
  await audit(a.id, "finance.categories", rows.filter((r) => r.enabled).map((r) => r.slug).join(",") || "none");
  revalidatePath("/financial-services");
  redirect("/admin/financial-services?saved=1");
}
