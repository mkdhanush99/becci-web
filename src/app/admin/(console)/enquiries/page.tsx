// Enquiry oversight (Figma U1–U7 nav; capability "Enquiry oversight (metadata only)" on U7).
// Metadata only: who, when, status and counts. Message content is never loaded here.
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { level } from "@/lib/admin-roles";
import { registrationId } from "@/lib/bdp";
import { AdminHeader } from "@/design/admin-shell";
import { EmptyState, StatusPill } from "@/design/ui";
import { day } from "@/lib/format";

export const metadata = { title: "Enquiry oversight" };

export default async function Enquiries() {
  const a = await requireAdmin("enquiries", "see");
  const reportedOnly = level(a.adminRole, "enquiries") === "reported";
  const [contacts, listings, passportEnq] = await Promise.all([
    reportedOnly ? Promise.resolve([]) : db.contactRequest.findMany({ select: { id: true, fromId: true, toId: true, status: true, createdAt: true, decidedAt: true }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.listing.findMany({ where: { kind: { in: ["ENQUIRY", "RFQ"] }, ...(reportedOnly ? { modNote: { startsWith: "Reported" } } : {}) }, select: { id: true, kind: true, memberId: true, status: true, createdAt: true, modNote: true, _count: { select: { replies: true } } }, orderBy: { createdAt: "desc" }, take: 200 }),
    // Passport enquiries (Q1–Q3): metadata only. Message, subject and the sender's email are never selected.
    db.passportEnquiry.findMany({ where: reportedOnly ? { status: "spam" } : {}, select: { id: true, ref: true, toId: true, type: true, status: true, createdAt: true, _count: { select: { replies: true } } }, orderBy: { createdAt: "desc" }, take: 200 }),
  ]);
  const ids = [...new Set([...contacts.flatMap((c) => [c.fromId, c.toId]), ...listings.map((l) => l.memberId), ...passportEnq.map((e) => e.toId)])];
  const ms = await db.member.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, tempNo: true, data: true, submittedAt: true, createdAt: true } });
  const reg = new Map(ms.map((m) => { const r = JSON.parse(m.data || "{}").reg ?? {}; return [m.id, registrationId(m.tempNo, r.state || r.addrState || "", m.submittedAt ?? m.createdAt) || m.name]; }));
  const d = (x: Date | null) => (x ? day(x) : "—");
  const tone = (s: string) => (["approved", "open", "accepted"].includes(s) ? "success" : ["rejected", "revoked", "closed", "hidden"].includes(s) ? "neutral" : "warning");
  return (
    <>
      <AdminHeader title="Enquiry oversight" lead={`Metadata only — who, when, status and reply counts. Message content is never shown in the admin console.${reportedOnly ? " Your role sees reported enquiries only." : ""}`} />
      {!reportedOnly && <>
        <h2 className="t-h3 mb-3 text-text-primary">Contact requests ({contacts.length})</h2>
        {contacts.length ? (
          <div className="mb-8 overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface"><table className="t-body-m w-full min-w-[720px]">
            <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr>{["From", "To", "Status", "Requested", "Decided"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>{contacts.map((c) => <tr key={c.id} className="border-t border-border-subtle"><td className="px-4 py-2.5 font-mono text-[14px]">{reg.get(c.fromId) ?? "—"}</td><td className="px-4 py-2.5 font-mono text-[14px]">{reg.get(c.toId) ?? "—"}</td><td className="px-4 py-2.5"><StatusPill tone={tone(c.status)}>{c.status}</StatusPill></td><td className="px-4 py-2.5">{d(c.createdAt)}</td><td className="px-4 py-2.5">{d(c.decidedAt)}</td></tr>)}</tbody>
          </table></div>
        ) : <EmptyState icon="message" title="No contact requests yet" />}
      </>}
      <h2 className="t-h3 mb-3 text-text-primary">Passport enquiries ({passportEnq.length})</h2>
      {passportEnq.length ? (
        <div className="mb-8 overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface"><table className="t-body-m w-full min-w-[720px]">
          <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr>{["Reference", "To member", "Type", "Status", "Replies", "Received"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>{passportEnq.map((e) => <tr key={e.id} className="border-t border-border-subtle"><td className="px-4 py-2.5 tabular-nums">{e.ref}</td><td className="px-4 py-2.5 font-mono text-[14px]">{reg.get(e.toId) ?? "—"}</td><td className="px-4 py-2.5 capitalize">{e.type}</td><td className="px-4 py-2.5"><StatusPill tone={e.status === "spam" ? "error" : e.status === "responded" ? "success" : "warning"}>{e.status}</StatusPill></td><td className="px-4 py-2.5">{e._count.replies}</td><td className="px-4 py-2.5">{d(e.createdAt)}</td></tr>)}</tbody>
        </table></div>
      ) : <div className="mb-8"><EmptyState icon="message" title="No Passport enquiries">{reportedOnly ? "None marked as spam." : "None received yet."}</EmptyState></div>}
      <h2 className="t-h3 mb-3 text-text-primary">Marketplace enquiries and RFQs ({listings.length})</h2>
      {listings.length ? (
        <div className="overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface"><table className="t-body-m w-full min-w-[720px]">
          <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr>{["Type", "Posted by", "Status", "Replies", "Posted", "Flag"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>{listings.map((l) => <tr key={l.id} className="border-t border-border-subtle"><td className="px-4 py-2.5">{l.kind === "RFQ" ? "RFQ" : "Enquiry"} #{l.id}</td><td className="px-4 py-2.5 font-mono text-[14px]">{reg.get(l.memberId) ?? "—"}</td><td className="px-4 py-2.5"><StatusPill tone={tone(l.status)}>{l.status}</StatusPill></td><td className="px-4 py-2.5">{l._count.replies}</td><td className="px-4 py-2.5">{d(l.createdAt)}</td><td className="px-4 py-2.5">{l.modNote.startsWith("Reported") ? <StatusPill tone="error">Reported</StatusPill> : "—"}</td></tr>)}</tbody>
        </table></div>
      ) : <EmptyState icon="message" title="No enquiries">{reportedOnly ? "No reported enquiries." : "No marketplace enquiries or RFQs yet."}</EmptyState>}
    </>
  );
}
