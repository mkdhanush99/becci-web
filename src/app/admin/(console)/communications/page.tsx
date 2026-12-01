// Communications — delivery log, failures for review, suppressions and template previews (synthetic sample data).
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { TEMPLATES } from "@/lib/email/templates";
import { recipientsFor } from "@/lib/email/alert-recipients";
import { AdminHeader } from "@/design/admin-shell";
import { EmptyState, StatusPill, cx } from "@/design/ui";
import { clearSuppression } from "./actions";

export const metadata = { title: "Communications" };
const TONE: Record<string, "success" | "warning" | "error" | "neutral" | "info"> = { delivered: "success", sent: "info", queued: "neutral", delayed: "warning", skipped: "neutral", suppressed: "warning", bounced: "error", complained: "error", failed: "error" };

export default async function Communications({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string }> }) {
  const a = await requireAdmin("admins", "see");
  const { tab = "log", status = "" } = await searchParams;
  const [logs, counts, supp] = await Promise.all([
    db.emailLog.findMany({ where: status ? { status } : {}, orderBy: { createdAt: "desc" }, take: 200 }),
    db.emailLog.groupBy({ by: ["status"], _count: true, where: { createdAt: { gt: new Date(Date.now() - 7 * 864e5) } } }),
    db.emailSuppression.findMany({ orderBy: { createdAt: "desc" } }),
  ]);
  const provider = !!process.env.RESEND_API_KEY, hook = !!process.env.RESEND_WEBHOOK_SECRET;
  const groups = (["membership", "support", "moderation", "system"] as const).map((g) => [g, recipientsFor(g).length] as const);
  const tabs = [["log", "Delivery log"], ["templates", "Templates"], ["suppressed", `Suppressed (${supp.length})`], ["setup", "Setup"]];
  return (
    <>
      <AdminHeader title="Communications" lead="Every email BECCI sends is logged here without its content. Delivery states come from Resend webhooks; “sent” means accepted by Resend, not delivered." />
      <nav className="mb-5 flex gap-6 border-b border-border-default">{tabs.map(([k, l]) => <Link key={k} href={`/admin/communications?tab=${k}`} className={cx("t-label-m -mb-px border-b-2 py-3", tab === k ? "border-action-primary text-text-primary" : "border-transparent text-text-secondary")}>{l}</Link>)}</nav>
      {tab === "log" && <>
        <div className="mb-4 flex flex-wrap gap-2">{counts.map((c) => <Link key={c.status} href={`/admin/communications?status=${c.status}`}><StatusPill tone={TONE[c.status] ?? "neutral"}>{c.status}: {c._count} (7 days)</StatusPill></Link>)}{status && <Link href="/admin/communications" className="t-label-s text-text-accent">Clear filter</Link>}</div>
        {!logs.length ? <EmptyState icon="mail" title="No messages yet" /> : (
          <div className="overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface"><table className="t-body-s w-full min-w-[900px]">
            <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr>{["Time", "Template", "Category", "Recipient", "Related", "Status", "Attempts", "Detail"].map((h) => <th key={h} className="px-3 py-2.5 font-medium">{h}</th>)}</tr></thead>
            <tbody>{logs.map((l) => <tr key={l.id} className="border-t border-border-subtle"><td className="whitespace-nowrap px-3 py-2">{l.createdAt.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td><td className="px-3 py-2">{l.template}</td><td className="px-3 py-2">{l.category}</td><td className="px-3 py-2">{l.recipient || "—"}</td><td className="px-3 py-2">{l.entity.replace(/:[^:]*\d{4}-\d{2}-\d{2}T.*$/, "")}</td><td className="px-3 py-2"><StatusPill tone={TONE[l.status] ?? "neutral"}>{l.status}</StatusPill></td><td className="px-3 py-2">{l.attempts}</td><td className="px-3 py-2 text-text-secondary">{l.detail}</td></tr>)}</tbody>
          </table></div>)}
      </>}
      {tab === "templates" && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{Object.entries(TEMPLATES).map(([k, t]) => (
          <Link key={k} href={`/admin/communications/preview?t=${k}`} className="rounded-ds-md border border-border-default bg-bg-surface p-4 hover:bg-bg-subtle">
            <p className="t-label-m text-text-primary">{t.title}</p><p className="t-caption text-text-secondary">{k} · {t.category}</p>
          </Link>))}</div>
      )}
      {tab === "suppressed" && (!supp.length ? <EmptyState icon="mail" title="No suppressed addresses">Addresses that hard-bounce or mark BECCI as spam are listed here and never emailed.</EmptyState> : (
        <ul className="overflow-hidden rounded-ds-md border border-border-default bg-bg-surface">{supp.map((s) => (
          <li key={s.email} className="flex items-center justify-between border-b border-border-subtle px-4 py-3 last:border-0"><span className="t-body-m">{s.email.replace(/^(.).*@/, "$1•••••@")} · {s.reason} · {s.createdAt.toLocaleDateString("en-IN")}</span>
            {canAct(a.adminRole, "admins") && <form action={clearSuppression.bind(null, s.email)}><button className="t-label-m text-text-accent">Allow again</button></form>}</li>))}</ul>))}
      {tab === "setup" && (
        <dl className="overflow-hidden rounded-ds-md border border-border-default bg-bg-surface">
          {([["Email provider (RESEND_API_KEY)", provider ? "Configured" : "Not configured — emails are logged as skipped"], ["Delivery webhook (RESEND_WEBHOOK_SECRET)", hook ? "Configured" : "Not configured — delivery, bounce and complaint states will not update"],
            ["Sender", process.env.EMAIL_FROM || "BECCI <notifications@becci.in> (default)"], ["Security sender", process.env.EMAIL_FROM_SECURITY || "BECCI Security <security@becci.in> (default)"], ["Reply-to", process.env.EMAIL_REPLY_TO || "Not set"],
            ...groups.map(([g, n]) => [`Admin alerts: ${g}`, n ? `${n} recipient${n === 1 ? "" : "s"}` : "No recipients (ADMIN_ALERT_EMAILS)"] as [string, string]),
            ["Weekly digest", process.env.CRON_SECRET ? "Endpoint enabled — schedule it in hPanel → Cron jobs" : "CRON_SECRET not set — digest endpoint disabled"]] as [string, string][]).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[320px_1fr] gap-4 border-b border-border-subtle px-5 py-3 last:border-0"><dt className="t-body-m text-text-secondary">{k}</dt><dd className="t-body-m">{v}</dd></div>))}
        </dl>
      )}
    </>
  );
}
