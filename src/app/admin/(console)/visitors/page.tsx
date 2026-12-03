// Visitor invitations (admin): conversion from invitation to active member, how invitations were sent, opt-outs.
// Mobile numbers are masked; visitor emails are not shown.
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { people } from "@/lib/people";
import { day } from "@/lib/format";
import { AdminHeader } from "@/design/admin-shell";
import { QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { EmptyState, KpiRow, StatusPill } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visitors" };

const stageOf = (s?: string) =>
  !s ? "Invited" : s === "OTP_PENDING" ? "Applied" : s === "ACTIVE" ? "Activated" : s === "APPROVED" ? "Approved" : ["REJECTED", "CANCELLED"].includes(s) ? "Closed" : "Registered";
const SENT: Record<string, string> = { sent: "Sent", not_configured: "Not set up", failed: "Failed", opted_out: "Opted out", "": "Link only" };

export default async function AdminVisitors({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  await requireAdmin("operations", "see");
  const want = (await searchParams).stage ?? "";
  const invites = await db.invitation.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
  const [inviters, joined, optOuts] = await Promise.all([
    people(invites.map((i) => i.inviterId)),
    invites.length ? db.member.findMany({ where: { invitedBy: { in: invites.map((i) => i.token) } }, select: { invitedBy: true, status: true } }) : [],
    db.contactOptOut.count(),
  ]);
  const statusByToken = new Map(joined.map((j) => [j.invitedBy, j.status]));
  const all = invites.map((i) => ({ ...i, inviterName: inviters[i.inviterId]?.name ?? "Member", stage: stageOf(statusByToken.get(i.token)) }));
  const rows = want ? all.filter((r) => r.stage === want) : all;
  const count = (s: string) => all.filter((r) => r.stage === s).length;
  const registered = all.filter((r) => r.stage !== "Invited").length;
  const sent = all.filter((r) => r.sendStatus === "sent").length, opened = all.filter((r) => r.openedAt).length;

  return (
    <>
      <AdminHeader title="Visitors" lead="Invitations members sent, how they were delivered, and how many visitors went on to register and join." />
      <KpiRow className="mb-6" items={[
        { label: "Invitations", value: all.length, note: `${sent} sent by SMS or email · ${opened} opened` },
        { label: "Registered", value: registered, note: all.length ? `${Math.round((registered / all.length) * 100)}% of invitations` : undefined },
        { label: "Active members", value: count("Activated") },
        { label: "Opted out of invitations", value: optOuts },
      ]} />
      <div className="mb-4"><QueueTabs items={[["", "All"], ["Invited", "Invited"], ["Registered", "Registered"], ["Approved", "Approved"], ["Activated", "Activated"]].map(([k, l]) => ({ label: l, href: `/admin/visitors${k ? `?stage=${k}` : ""}`, active: want === k, count: k ? count(k) : all.length }))} /></div>
      {rows.length ? (
        <Table head={["Visitor", "Invited by", "Sent", "Opened", "Stage", "Invited on"]} min={820}>
          {rows.map((r) => (
            <tr key={r.id} className={TR}>
              <td className={TD}><span className="t-label-m">{r.name}</span><span className="t-caption block text-text-secondary">+91 {r.mobile.slice(0, 2)}•••••{r.mobile.slice(7)}</span></td>
              <td className={TD}>{r.inviterName}</td>
              <td className={TD}>{SENT[r.sendStatus] ?? r.sendStatus}{r.sendStatus === "sent" ? <span className="t-caption block text-text-secondary">{r.channel === "sms" ? "SMS" : "Email"}{r.sendCount > 1 ? ` · ${r.sendCount}×` : ""}</span> : null}</td>
              <td className={TD}>{r.openedAt ? day(r.openedAt) : "—"}</td>
              <td className={TD}><StatusPill tone={r.stage === "Activated" ? "success" : r.stage === "Invited" ? "neutral" : "info"}>{r.stage}</StatusPill></td>
              <td className={TD}>{day(r.createdAt)}</td>
            </tr>
          ))}
        </Table>
      ) : <EmptyState icon="users" title="No invitations here" />}
    </>
  );
}
