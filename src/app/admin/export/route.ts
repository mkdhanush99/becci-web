import { requireAdmin, audit } from "@/lib/auth";
import { db } from "@/lib/db";
import { STATUS, fmtTemp } from "@/lib/org";

const csv = (v: unknown) => {
  const s = String(v ?? "");
  const safe = /^[\t\r=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

// Admin CSV export (opens in Excel). Excludes certificates and Aadhaar references.
export async function GET(req: Request) {
  const admin = await requireAdmin();
  const p = new URL(req.url).searchParams;
  const members = await db.member.findMany({ where: { role: "member", status: { not: "OTP_PENDING" } }, include: { community: true }, orderBy: { createdAt: "asc" } });
  const head = ["Temp ID", "App ref", "Membership no", "Type", "Name", "Mobile", "Email", "Gender", "Age DOB", "Profession", "District", "State", "Community", "Classification", "Status", "Businesses", "Udyam", "GSTIN", "Turnover", "Funding need", "Registered", "Submitted"];
  const lines = [head.map(csv).join(",")];
  for (const m of members) {
    const reg = JSON.parse(m.data).reg ?? {};
    if (p.get("status") && m.status !== p.get("status")) continue;
    if (p.get("profession") && m.profession !== p.get("profession")) continue;
    if (p.get("type") && m.memberType !== p.get("type")) continue;
    const b = (reg.businesses ?? []) as Record<string, string>[];
    lines.push([fmtTemp(m.tempNo), m.appRef, m.memberNo, m.memberType, m.name, m.mobile, m.email, reg.gender, m.dob, m.profession, reg.district, reg.addrState,
      m.community?.name ?? reg.otherCommunity, reg.communityBadge, STATUS[m.status]?.label, b.map((x) => x.name).join("; "), b.map((x) => x.udyam).filter(Boolean).join("; "),
      b.map((x) => x.gstin).filter(Boolean).join("; "), b.map((x) => x.turnoverRange).filter(Boolean).join("; "), b.map((x) => x.funding).filter(Boolean).join("; "),
      m.createdAt.toISOString().slice(0, 10), m.submittedAt?.toISOString().slice(0, 10)].map(csv).join(","));
  }
  await audit(admin.id, "export:csv", `${lines.length - 1} rows`);
  return new Response("﻿" + lines.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="becci-members-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
