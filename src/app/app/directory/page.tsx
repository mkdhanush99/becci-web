import Link from "next/link";
import { notFound } from "next/navigation";
import { Prisma } from "@prisma/client";
import { can, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { requestContact } from "../contactActions";
import { formatMemberNo } from "@/lib/member-no";

const PAGE = 24;
const FIELDS = ["enterpriseName", "sector", "prefSector", "city", "occupation", "products"];
const mask = (s: string) => (s.length > 4 ? "•".repeat(Math.min(s.length - 4, 6)) + s.slice(-4) : "••••");
const maskEmail = (s: string) => s.replace(/^(.).*(@.*)$/, "$1•••$2");

export default async function Directory({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const m = await requireMember();
  if (!can(m, "directory")) notFound(); // enforced server-side, not just hidden in the menu
  const sp = await searchParams, q = (sp.q || "").trim().slice(0, 80);
  // Searched, counted and cut to one page inside the database: the whole register is never loaded.
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const found = Prisma.sql`FROM "Member" WHERE "status" = 'ACTIVE' AND "role" = 'member' AND "id" <> ${m.id}${q ? Prisma.sql` AND ("name" LIKE ${like} ESCAPE '\\' OR (json_valid("data") AND (${Prisma.join(FIELDS.map((f) => Prisma.sql`json_extract("data", ${`$.${f}`}) LIKE ${like} ESCAPE '\\'`), " OR ")})))` : Prisma.empty}`;
  const total = Number((await db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n ${found}`)[0].n);
  const pages = Math.max(1, Math.ceil(total / PAGE)), page = Math.min(pages, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const ids = (await db.$queryRaw<{ id: string }[]>`SELECT "id" ${found} ORDER BY "memberNo" ASC, "id" ASC LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`).map((r) => r.id);
  const at = (n: number) => `/app/directory?${new URLSearchParams({ ...(q ? { q } : {}), page: String(n) })}`;
  // Only directory-safe columns are selected — community/certificate never leave the DB here.
  const [rows, mine] = await Promise.all([
    db.member.findMany({ where: { id: { in: ids } }, select: { id: true, memberNo: true, name: true, mobile: true, email: true, mobileVis: true, emailVis: true, data: true }, orderBy: [{ memberNo: "asc" }, { id: "asc" }] }),
    db.contactRequest.findMany({ where: { fromId: m.id, toId: { in: ids }, expiresAt: { gt: new Date() } } }),
  ]);
  const reqBy = Object.fromEntries(mine.map((r) => [r.toId, r.status]));
  const list = rows.map((r) => {
    const d = JSON.parse(r.data);
    const approved = reqBy[r.id] === "approved";
    // Contact values are decided here on the server; masked values never reach the browser.
    const show = (vis: string) => vis === "visible" || (vis === "approval" && approved);
    return {
      id: r.id, memberNo: r.memberNo, name: r.name, business: d.enterpriseName || "", sector: d.sector || d.prefSector || "", city: d.city || "",
      occupation: d.occupation || "", products: d.products || "",
      mobile: show(r.mobileVis) ? r.mobile : mask(r.mobile), email: show(r.emailVis) ? r.email : maskEmail(r.email),
      canRequest: !reqBy[r.id] && (r.mobileVis === "approval" || r.emailVis === "approval"), req: reqBy[r.id],
    };
  });
  return (
    <div>
      <h1 className="text-2xl">Members Directory</h1>
      <form className="mt-4 flex gap-2"><input name="q" defaultValue={q} className="field" placeholder="Search name, business, products, sector, city" /><button className="btn">Search</button></form>
      <p className="mt-3 text-sm text-slate">{total ? `Showing ${(page - 1) * PAGE + 1}–${(page - 1) * PAGE + list.length} of ${total.toLocaleString("en-IN")} member${total === 1 ? "" : "s"}` : "No members found"}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {list.map((r) => (
          <div key={r.id} className="card">
            <p className="text-xs text-stone">{formatMemberNo(r.memberNo)} · <span className="text-teal">✓ Verified member</span></p>
            <p className="font-display font-bold text-navy">{r.name}</p>
            <p className="text-sm">{r.business || r.occupation}</p>
            <p className="text-sm text-slate">{[r.sector, r.city].filter(Boolean).join(" · ")}</p>
            {r.products && <p className="mt-1 text-sm text-slate">Offers: {r.products}</p>}
            <p className="mt-2 text-sm">📱 {r.mobile}<br />✉️ {r.email}</p>
            {r.canRequest && <form action={requestContact} className="mt-3"><input type="hidden" name="toId" value={r.id} /><button className="btn-ghost text-sm">Request contact</button></form>}
            {r.req === "pending" && <p className="mt-3 text-sm text-slate">Request sent — awaiting approval</p>}
          </div>))}
      </div>
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-3 text-sm">
          {page > 1 ? <Link href={at(page - 1)} className="btn-ghost">Previous</Link> : <span />}
          <span className="text-slate">Page {page} of {pages}</span>
          {page < pages ? <Link href={at(page + 1)} className="btn-ghost">Next</Link> : <span />}
        </nav>
      )}
      <p className="mt-6 text-xs text-slate">Contacts are masked unless the member chose otherwise or approved your request. Approvals last 90 days.</p>
    </div>
  );
}
