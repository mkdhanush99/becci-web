// Biz Connect application (admin): applicant, business, chapter options with vacancy for the category, decisions.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { db } from "@/lib/db";
import { assertMemberInScope } from "@/lib/jurisdiction-server";
import { BIZ_STATUS, vacancy } from "@/lib/bizconnect";
import { CATEGORY_IDS } from "@/lib/business";
import { formatMemberNo } from "@/lib/member-no";
import { AdminHeader } from "@/design/admin-shell";
import { ButtonLink, StatusPill } from "@/design/ui";
import { BizForms } from "./BizForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Biz Connect application" };
const d2 = (d: Date) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

export default async function BizApplication({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin("operations", "see", { scoped: true });
  const { id } = await params;
  const b = await db.bizConnect.findUnique({ where: { id } });
  if (!b) notFound();
  await assertMemberInScope(a, b.memberId, "biz connect");
  const m = await db.member.findUnique({ where: { id: b.memberId }, select: { id: true, name: true, status: true, memberNo: true, state: true, district: true } });
  if (!m) notFound();
  const officer = b.officerId ? await db.member.findUnique({ where: { id: b.officerId }, select: { name: true } }) : null;
  // Chapters in the member's state first (same district at the top), each with its vacancy for this category.
  const all = await db.chapter.findMany({ where: { status: { not: "closed" } }, select: { id: true, name: true, state: true, district: true, city: true, bizSeats: true } });
  const ranked = all.map((c) => ({ ...c, score: (c.state === (b.state || m.state) ? 2 : 0) + (c.district && c.district === (b.district || m.district) ? 1 : 0) })).sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
  const near = await Promise.all(ranked.filter((c) => c.score > 0).slice(0, 8).map(async (c) => ({ ...c, v: await vacancy(c.id, b.businessCategory, b.memberId) })));
  const canDo = canAct(a.adminRole, "operations");
  const facts: [string, string][] = [["Member", `${m.name}${m.memberNo ? ` · ${formatMemberNo(m.memberNo)}` : ""}`], ["Membership status", m.status], ["Business", b.businessName], ["Category", b.businessCategory],
    ["Location", [b.city, b.district || m.district, b.state || m.state].filter(Boolean).join(", ")], ["Applied", d2(b.createdAt)], ["Officer", officer?.name ?? "Not assigned"]];
  if (b.validUntil) facts.push(["Valid", `${b.validFrom ? d2(b.validFrom) : ""} to ${d2(b.validUntil)}`]);
  return (
    <>
      <AdminHeader title={`Biz Connect · ${m.name}`} sub={<StatusPill tone={b.status === "active" ? "success" : "neutral"}>{BIZ_STATUS[b.status]}</StatusPill>}
        actions={<ButtonLink href={`/admin/members/${m.id}?tab=membership`} variant="secondary">Member record and payment link</ButtonLink>} />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex min-w-0 flex-col gap-6">
          <dl className="grid gap-px overflow-hidden rounded-ds-md border border-border-default bg-border-default sm:grid-cols-2">
            {facts.map(([k, v]) => <div key={k} className="flex flex-col gap-1 bg-bg-surface px-4 py-3"><dt className="t-caption text-text-secondary">{k}</dt><dd className="t-body-m text-text-primary">{v}</dd></div>)}
          </dl>
          {b.note && <div className="rounded-ds-md border border-border-default p-4"><p className="t-label-m">Applicant&apos;s note</p><p className="t-body-s text-text-secondary">{b.note}</p></div>}
          {b.decisionNote && <div className="rounded-ds-md border border-border-default p-4"><p className="t-label-m">Decision note</p><p className="t-body-s text-text-secondary">{b.decisionNote}</p></div>}
          <section aria-labelledby="near-h" className="flex flex-col gap-2">
            <h2 id="near-h" className="t-h4">Chapters near the applicant · vacancy for {b.businessCategory}</h2>
            {near.length ? (
              <ul className="flex flex-col divide-y divide-border-default rounded-ds-md border border-border-default">
                {near.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3" data-vacancy={c.v.ok ? "open" : "closed"}>
                    <span className="flex flex-col"><Link href={`/admin/chapters/${c.id}`} className="t-label-m text-text-accent hover:underline">{c.name}</Link><span className="t-caption text-text-secondary">{[c.city, c.district, c.state].filter(Boolean).join(", ")} · seats {c.v.seatsUsed}{c.bizSeats ? ` of ${c.bizSeats}` : " (no limit)"}</span></span>
                    <StatusPill tone={c.v.ok ? "success" : "warning"}>{c.v.ok ? "Category open" : c.v.clash ? `Taken: ${c.v.clash.businessName}` : "No seats"}</StatusPill>
                  </li>
                ))}
              </ul>
            ) : <p className="t-body-s text-text-secondary">No chapter in the applicant&apos;s state yet. Create one in Chapters, or choose any chapter below.</p>}
          </section>
          {b.status === "approved" && <p className="t-body-s rounded-ds-md bg-status-warning-bg px-4 py-3">Approved. Open the member record → Membership → generate the Biz Connect payment link, or record a payment received at the office with “Biz Connect fee”.</p>}
        </div>
        {canDo && <BizForms id={b.id} status={b.status} chapterId={b.chapterId} category={b.businessCategory} categories={CATEGORY_IDS}
          chapters={ranked.map((c) => ({ id: c.id, label: `${c.name}${c.district ? ` · ${c.district}` : ""}` }))} />}
      </div>
    </>
  );
}
