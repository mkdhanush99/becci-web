// Monitoring (admin): live health checks, scheduled jobs, error groups and incidents.
// Error text is scrubbed of contact details and codes before it is stored.
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { overview, type Status } from "@/lib/monitoring";
import { AdminHeader } from "@/design/admin-shell";
import { TD, TR, Table } from "@/design/admin-list";
import { Alert, Button, EmptyState, StatusPill, type Tone } from "@/design/ui";
import { resolveError, runChecksNow } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Monitoring" };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const TONE: Record<Status | "never", Tone> = { ok: "success", warning: "warning", critical: "error", unknown: "neutral", never: "neutral" };
const WORD: Record<Status | "never", string> = { ok: "Healthy", warning: "Warning", critical: "Critical", unknown: "Not known", never: "Never run" };
const BASE = (process.env.NEXT_PUBLIC_SITE_URL || "https://member.becci.in").replace(/\/$/, "");

export default async function AdminMonitoring({ searchParams }: { searchParams: Promise<{ ran?: string; resolved?: string }> }) {
  const a = await requireAdmin("system", "see");
  const act = canAct(a.adminRole, "system");
  const sp = await searchParams;
  const o = await overview();
  const open = o.incidents.filter((i) => !i.resolvedAt);
  const banner = o.status === "ok"
    ? { tone: "success" as const, title: "All systems healthy", body: "Every check is passing." }
    : { tone: o.status === "critical" ? "error" as const : "warning" as const, title: o.status === "critical" ? "Something needs attention now" : "Some checks need a look", body: `${o.checks.filter((c) => c.status === o.status).map((c) => c.label).join(", ")}.` };

  return (
    <>
      <AdminHeader title="Monitoring" lead="Health of the member portal: database, disk, errors, email delivery and scheduled jobs. Problems open an incident and email the system admins."
        actions={act ? <form action={runChecksNow}><Button type="submit" variant="secondary" iconLeft="refresh">Run checks now</Button></form> : undefined} />

      <div className="mb-6 flex flex-col gap-3">
        {sp.ran === "1" && <Alert tone="success" title="Checks ran">Results below are current. Any change opened or closed an incident.</Alert>}
        {sp.ran === "0" && <Alert tone="error" title="The checks could not run">The failure is listed under Scheduled jobs.</Alert>}
        {sp.resolved === "1" && <Alert tone="success" title="Error marked resolved">It comes back as a new entry if it happens again.</Alert>}
        <div data-overall={o.status}><Alert tone={banner.tone} title={banner.title}>{banner.body}</Alert></div>
        {o.monitorLate && (
          <Alert tone="warning" title="Automatic checks are not running">
            {o.lastPassAt ? `The last automatic pass was ${when(o.lastPassAt)}.` : "No automatic pass has run yet."} Add the monitoring cron job below (every 10 minutes) so problems are caught and emailed when no one is looking.
          </Alert>
        )}
        {(!o.config.cronSecret || !o.config.alertEmails) && (
          <Alert tone="warning" title="Set-up incomplete">
            {!o.config.cronSecret && "CRON_SECRET is not set, so scheduled jobs refuse every call. "}
            {!o.config.alertEmails && "ADMIN_ALERT_EMAILS is not set, so incident emails have nowhere to go."}
          </Alert>
        )}
      </div>

      <section aria-labelledby="checks" className="mb-10">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="checks" className="t-h3 text-text-primary">Checks</h2>
          <p className="t-body-s text-text-secondary" data-uptime>
            Healthy passes: {o.uptime.day ? `${o.uptime.day.pct}% last 24 hours (${o.uptime.day.checks} checks)` : "no data for 24 hours"} · {o.uptime.week ? `${o.uptime.week.pct}% last 7 days` : "no data for 7 days"}
          </p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="list">
          {o.checks.map((c) => (
            <li key={c.key} data-check={c.key} data-status={c.status} className="flex flex-col gap-2 rounded-ds-lg border border-border-default bg-bg-surface p-4">
              <div className="flex items-center justify-between gap-2"><span className="t-label-m text-text-primary">{c.label}</span><StatusPill tone={TONE[c.status]}>{WORD[c.status]}</StatusPill></div>
              <p className="t-body-s text-text-secondary">{c.detail}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="jobs" className="mb-10">
        <h2 id="jobs" className="t-h3 mb-1 text-text-primary">Scheduled jobs</h2>
        <p className="t-body-s mb-3 text-text-secondary">Run by cron jobs in Hostinger (no always-on worker). Each call must send the CRON_SECRET from the server&apos;s environment settings.</p>
        <Table head={["Job", "Expected", "Last run", "Result", "Cron command"]} min={960}>
          {o.jobs.map((j) => (
            <tr key={j.key} className={TR} data-job={j.key} data-status={j.status}>
              <td className={TD}><span className="font-medium text-text-primary">{j.label}</span></td>
              <td className={TD}>{j.every}</td>
              <td className={TD}>{when(j.lastAt)}{j.lastAt && <span className="t-caption block text-text-tertiary">{j.ms} ms</span>}</td>
              <td className={TD}><StatusPill tone={TONE[j.status]}>{j.status === "ok" ? "Succeeded" : j.status === "critical" ? "Failed" : j.status === "warning" ? "Late" : WORD[j.status]}</StatusPill>{j.detail && <span className="t-caption mt-1 block max-w-xs break-words text-status-error">{j.detail}</span>}</td>
              <td className={TD}><code className="t-caption block max-w-md break-all rounded-ds-sm bg-bg-subtle px-2 py-1 font-mono text-text-secondary">curl -fsS -H &quot;Authorization: Bearer $CRON_SECRET&quot; {BASE}{j.path}</code></td>
            </tr>
          ))}
        </Table>
        <p className="t-caption mt-2 text-text-tertiary">External uptime monitors can poll {BASE}/api/health — it answers only &quot;ok&quot; or &quot;down&quot;.</p>
      </section>

      <section aria-labelledby="errors-h" className="mb-10 scroll-mt-24" id="errors">
        <h2 id="errors-h" className="t-h3 mb-1 text-text-primary">Errors in the last 7 days</h2>
        <p className="t-body-s mb-3 text-text-secondary">Grouped by type. Emails, phone numbers, ID numbers, codes and tokens are removed before saving.</p>
        {o.errors.length ? (
          <Table head={["Error", "Where", "Seen", "Last seen", ""]} min={880}>
            {o.errors.map((e) => (
              <tr key={e.id} className={TR} data-error={e.id} data-resolved={e.resolved ? "1" : "0"}>
                <td className={TD}>
                  <div className="flex flex-wrap items-center gap-2"><StatusPill tone={e.resolved ? "neutral" : "error"}>{e.resolved ? "Resolved" : e.source === "server" ? "Server" : "Browser"}</StatusPill></div>
                  <p className="mt-1 max-w-md break-words text-text-primary" data-error-message>{e.message}</p>
                  {e.sample && <details className="t-caption mt-1 text-text-secondary"><summary className="cursor-pointer text-text-accent">Stack</summary><pre className="mt-1 max-w-md overflow-x-auto whitespace-pre-wrap break-words font-mono">{e.sample}</pre></details>}
                </td>
                <td className={TD}><span className="t-body-s break-all text-text-secondary">{e.route || "—"}</span></td>
                <td className={TD}>{e.count.toLocaleString("en-IN")}×</td>
                <td className={TD}>{when(e.lastAt)}</td>
                <td className={TD}>{act && !e.resolved && <form action={resolveError}><input type="hidden" name="id" value={e.id} /><Button type="submit" variant="secondary">Mark resolved</Button></form>}</td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState icon="check-circle" title="No errors recorded">Nothing has failed on the server or in members&apos; browsers in the last 7 days.</EmptyState>}
      </section>

      <section aria-labelledby="incidents" className="mb-10">
        <h2 id="incidents" className="t-h3 mb-1 text-text-primary">Incidents</h2>
        <p className="t-body-s mb-3 text-text-secondary">{open.length ? `${open.length} open. They close on their own when the check passes again.` : "None open. Incidents close on their own when the check passes again."}</p>
        {o.incidents.length ? (
          <Table head={["Incident", "Severity", "Opened", "Closed"]} min={720}>
            {o.incidents.map((i) => (
              <tr key={i.id} className={TR} data-incident={i.key} data-open={i.resolvedAt ? "0" : "1"}>
                <td className={TD}><span className="font-medium text-text-primary">{i.title}</span><span className="t-caption block text-text-secondary">{i.detail}</span></td>
                <td className={TD}><StatusPill tone={i.resolvedAt ? "neutral" : i.severity === "critical" ? "error" : "warning"}>{i.resolvedAt ? "Closed" : i.severity === "critical" ? "Critical" : "Warning"}</StatusPill></td>
                <td className={TD}>{when(i.openedAt)}</td>
                <td className={TD}>{i.resolvedAt ? when(i.resolvedAt) : "Open"}</td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState icon="check-circle" title="No incidents yet">They appear here when a check fails during an automatic pass.</EmptyState>}
      </section>
    </>
  );
}
