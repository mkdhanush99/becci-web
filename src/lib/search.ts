// Global member search. Every query reuses the visibility rule of the page the result links to,
// so search never shows a member anything they could not already open. No contact details are returned.
import { db } from "@/lib/db";
import { invoicingOpen } from "@/lib/invoicing-access";

export type SearchGroup = "members" | "businesses" | "referrals" | "requirements" | "opportunities" | "invoices" | "events";
export type SearchHit = { group: SearchGroup; id: string; title: string; sub: string; href: string };

const DIRECTORY_STATUSES = ["ACTIVE", "APPROVED", "SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"];
const PER = 5;
const clip = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const enc = encodeURIComponent;

export function cleanQuery(raw: string | null | undefined) {
  const q = (raw ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  return q.length >= 2 ? q : "";
}

export async function searchPortal(me: { id: string; role: string; status: string; categoryId: number | null; validUntil: Date | null }, q: string): Promise<SearchHit[]> {
  const now = new Date();
  const invoicing = await invoicingOpen(me), quoting = await invoicingOpen(me, "/quotes");
  const [members, bizMatches, referrals, reqs, schemes, posts, invoices, events, myBiz] = await Promise.all([
    db.member.findMany({
      where: { role: "member", status: { in: DIRECTORY_STATUSES }, id: { not: me.id }, name: { contains: q } },
      select: { id: true, name: true }, take: PER,
    }),
    db.business.findMany({
      where: { archivedAt: null, primary: true, name: { contains: q }, memberId: { not: me.id } },
      select: { id: true, memberId: true, name: true }, take: 20,
    }),
    db.referral.findMany({
      where: { OR: [{ fromId: me.id }, { toId: me.id }], AND: [{ OR: [{ prospect: { contains: q } }, { details: { contains: q } }] }] },
      select: { id: true, fromId: true, toId: true, prospect: true, status: true }, orderBy: { updatedAt: "desc" }, take: PER,
    }),
    db.listing.findMany({
      where: { kind: { in: ["BUY", "RFQ"] }, OR: [{ status: "approved" }, { memberId: me.id }], AND: [{ OR: [{ title: { contains: q } }, { category: { contains: q } }] }] },
      select: { id: true, title: true, category: true, location: true, memberId: true, status: true }, orderBy: { createdAt: "desc" }, take: PER,
    }),
    db.scheme.findMany({ where: { status: "published", OR: [{ name: { contains: q } }, { ministry: { contains: q } }] }, select: { id: true, name: true, ministry: true, level: true }, take: PER }),
    db.post.findMany({ where: { kind: "OPPORTUNITY", title: { contains: q } }, select: { id: true, title: true, body: true }, orderBy: { createdAt: "desc" }, take: 20 }),
    invoicing || quoting
      ? db.invoice.findMany({
          where: { memberId: me.id, ...(invoicing && quoting ? {} : { kind: invoicing ? { not: "quote" } : "quote" }), OR: [{ number: { contains: q } }, { buyer: { contains: q } }, { customer: { name: { contains: q } } }] },
          select: { id: true, number: true, status: true, kind: true, buyer: true, total: true, cancelledAt: true, paidAt: true, customer: { select: { name: true } } },
          orderBy: { createdAt: "desc" }, take: PER,
        })
      : Promise.resolve([]),
    db.event.findMany({ where: { cancelledAt: null, OR: [{ title: { contains: q } }, { location: { contains: q } }] }, select: { id: true, title: true, date: true, location: true }, orderBy: { date: "desc" }, take: PER }),
    db.business.findMany({ where: { memberId: me.id, archivedAt: null, name: { contains: q } }, select: { id: true, name: true }, take: PER }),
  ]);

  // Businesses: only those whose owner is in the member directory (same rule as /community).
  const owners = await db.member.findMany({
    where: { id: { in: [...new Set([...bizMatches.map((b) => b.memberId), ...members.map((m) => m.id)])] }, role: "member", status: { in: DIRECTORY_STATUSES } },
    select: { id: true, name: true },
  });
  const ownerName = new Map(owners.map((o) => [o.id, o.name]));
  const passports = await db.passport.findMany({
    where: { memberId: { in: owners.map((o) => o.id) }, status: "live", audience: "public" },
    select: { memberId: true, slug: true },
  });
  const slug = new Map(passports.map((p) => [p.memberId, p.slug]));
  const primaryBiz = await db.business.findMany({
    where: { memberId: { in: members.map((m) => m.id) }, archivedAt: null, primary: true },
    select: { memberId: true, name: true },
  });
  const bizOf = new Map(primaryBiz.map((b) => [b.memberId, b.name]));
  const memberHref = (id: string, name: string) => (slug.has(id) ? `/p/${slug.get(id)}` : `/community?q=${enc(name)}`);

  const names = await db.member.findMany({
    where: { id: { in: [...new Set(referrals.flatMap((r) => [r.fromId, r.toId]))] } },
    select: { id: true, name: true },
  });
  const nameOf = new Map(names.map((n) => [n.id, n.name]));

  const hits: SearchHit[] = [];
  for (const m of members) hits.push({ group: "members", id: m.id, title: m.name, sub: bizOf.get(m.id) ?? "BECCI member", href: memberHref(m.id, m.name) });
  for (const b of myBiz) hits.push({ group: "businesses", id: b.id, title: b.name, sub: "Your business", href: `/businesses/${b.id}` });
  for (const b of bizMatches) {
    if (hits.filter((h) => h.group === "businesses").length >= PER) break;
    const owner = ownerName.get(b.memberId);
    if (!owner) continue;
    hits.push({ group: "businesses", id: b.id, title: b.name, sub: `Owned by ${owner}`, href: memberHref(b.memberId, owner) });
  }
  for (const r of referrals) {
    const given = r.fromId === me.id;
    const other = nameOf.get(given ? r.toId : r.fromId) ?? "a member";
    hits.push({ group: "referrals", id: String(r.id), title: r.prospect, sub: `${given ? "Given to" : "Received from"} ${other} · ${r.status.toLowerCase()}`, href: given ? "/referrals?tab=given" : "/referrals" });
  }
  for (const l of reqs) {
    const mine = l.memberId === me.id;
    hits.push({ group: "requirements", id: String(l.id), title: l.title, sub: [mine ? "Your requirement" : l.category, l.location].filter(Boolean).join(" · "), href: `/requirements?${mine ? "tab=mine&" : ""}q=${enc(l.title.slice(0, 60))}` });
  }
  for (const s of schemes) hits.push({ group: "opportunities", id: `scheme:${s.id}`, title: s.name, sub: `${s.level} scheme · ${s.ministry}`, href: `/opportunities/${enc(`scheme:${s.id}`)}` });
  for (const p of posts) {
    if (hits.filter((h) => h.group === "opportunities").length >= PER) break;
    let b: { status?: string; provider?: string } = {};
    try { b = JSON.parse(p.body || "{}"); } catch { continue; }
    if (b.status !== "published") continue; // drafts stay with the Secretariat
    hits.push({ group: "opportunities", id: `post:${p.id}`, title: p.title, sub: b.provider || "BECCI opportunity", href: `/opportunities/${enc(`post:${p.id}`)}` });
  }
  for (const i of invoices) {
    let buyer = i.customer?.name ?? "";
    if (i.status === "issued") { try { buyer = String(JSON.parse(i.buyer).name ?? buyer); } catch { /* keep draft name */ } }
    const q = i.kind === "quote";
    const state = i.cancelledAt ? "cancelled" : i.status === "draft" ? "draft" : q ? "quotation" : i.kind === "credit" ? "credit note" : i.paidAt ? "paid" : "unpaid";
    hits.push({ group: "invoices", id: i.id, title: i.number ?? (q ? "Draft quotation" : "Draft invoice"), sub: [buyer, state, `₹${(i.total / 100).toLocaleString("en-IN")}`].filter(Boolean).join(" · "), href: `/${q ? "quotes" : "invoices"}/${i.id}` });
  }
  for (const e of events) {
    const date = e.date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
    hits.push({ group: "events", id: String(e.id), title: e.title, sub: [e.date < now ? `Held ${date}` : date, e.location].filter(Boolean).join(" · "), href: "/meetings?tab=calendar" });
  }
  return hits.map((h) => ({ ...h, title: clip(h.title), sub: clip(h.sub, 110) }));
}
