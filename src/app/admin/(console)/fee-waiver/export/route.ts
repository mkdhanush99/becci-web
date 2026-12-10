// CSV report of applied fee waivers. Membership operations access; audited.
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";

const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;

export async function GET() {
  const a = await requireAdmin("operations", "see");
  const [w, cats] = await Promise.all([db.feeWaiver.findMany({ orderBy: { appliedAt: "asc" } }), db.category.findMany({ select: { id: true, name: true } })]);
  const names = new Map((await db.member.findMany({ where: { id: { in: w.map((x) => x.memberId) } }, select: { id: true, name: true, memberNo: true } })).map((m) => [m.id, m]));
  const cat = new Map(cats.map((c) => [c.id, c.name]));
  const lines = [["Member", "Membership no", "Category", "Joining fee (₹)", "Waived (₹)", "Payable (₹)", "Basis", "Policy version", "Reason", "Applied on"].map(csv).join(","),
    ...w.map((x) => [names.get(x.memberId)?.name, names.get(x.memberId)?.memberNo ? `BECCI-${String(names.get(x.memberId)!.memberNo).padStart(6, "0")}` : "", cat.get(x.categoryId), x.originalFee, x.waived, x.payable, x.source === "policy" ? "Policy" : "Case by case", x.policyVersion ?? "", x.reason, x.appliedAt.toISOString().slice(0, 10)].map(csv).join(","))];
  await audit(a.id, "fee_waiver:export", `${w.length} rows`);
  return new Response("﻿" + lines.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="becci-fee-waivers-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "private, no-store" } });
}
