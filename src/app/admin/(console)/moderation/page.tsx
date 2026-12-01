// Figma U5 · Content moderation queue and review — Desktop 1440 (24:355)
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { moderationQueue, type ModSource } from "@/lib/moderation";
import { people } from "@/lib/people";
import { AdminHeader, LargeScreenOnly } from "@/design/admin-shell";
import { Alert, EmptyState, Icon, cx } from "@/design/ui";
import { DecisionForm } from "./DecisionForm";

export const metadata = { title: "Moderation" };
const TABS: { key: ModSource; label: string }[] = [{ key: "reported", label: "Reported" }, { key: "new", label: "New public items" }, { key: "link", label: "Links" }, { key: "escalated", label: "Escalated" }];

export default async function Moderation({ searchParams }: { searchParams: Promise<{ tab?: string; item?: string; done?: string }> }) {
  const a = await requireAdmin("moderation", "see");
  const sp = await searchParams;
  const tab = (TABS.some((t) => t.key === sp.tab) ? sp.tab : "reported") as ModSource;
  const q = await moderationQueue();
  const list = q[tab];
  const sel = list.find((i) => i.key === sp.item) ?? list[0];
  const owner = sel?.memberId ? (await people([sel.memberId]))[sel.memberId] : null;
  const href = (t: ModSource, item?: string) => `/admin/moderation?tab=${t}${item ? `&item=${encodeURIComponent(item)}` : ""}`;
  return (
    <LargeScreenOnly>
      {sp.done && <Alert tone="success" title={sp.done.slice(0, 120)} className="mb-5">Recorded in the audit log with your name, reason and time.</Alert>}
      <AdminHeader title="Moderation" lead="Review descriptions, catalogue items, listings, links and reported enquiries. Moderation is not endorsement or verification." />
      <div className="mb-5 flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => {
          const on = t.key === tab, n = q[t.key].length;
          return (
            <Link key={t.key} href={href(t.key)} role="tab" aria-selected={on}
              className={cx("t-label-m flex h-10 items-center gap-2 rounded-full border px-4", on ? "border-action-primary bg-bg-accent-soft text-text-accent" : "border-border-default bg-bg-surface text-text-primary hover:bg-bg-subtle")}>
              {on && <Icon name="check" size={16} />}{t.label}{n > 0 && ` (${n})`}
            </Link>
          );
        })}
      </div>
      {!list.length ? (
        <EmptyState icon="flag" title="Nothing to review">{tab === "link" ? "Links are reviewed when a member or visitor reports them. No link reports have been received." : "This queue is empty."}</EmptyState>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[420px_1fr]">
          <ul className="h-fit overflow-hidden rounded-ds-md border border-border-default bg-bg-surface">
            {list.map((i) => (
              <li key={i.key} className="border-b border-border-subtle last:border-0">
                <Link href={href(tab, i.key)} aria-current={i.key === sel?.key ? "true" : undefined} className={cx("flex flex-col gap-0.5 px-4 py-3", i.key === sel?.key ? "bg-bg-accent-soft" : "hover:bg-bg-subtle")}>
                  <span className="t-body-m text-text-primary">{i.kindLabel} · “{i.title}”</span>
                  <span className="t-caption text-text-secondary">{i.source === "new" ? "New public item" : `${i.source === "escalated" ? "Escalated" : "Reported"}: ${i.reason}`}</span>
                </Link>
              </li>
            ))}
          </ul>
          {sel && (
            <section className="rounded-ds-md border border-border-default bg-bg-surface p-6">
              <h2 className="t-h3 text-text-primary">{sel.kindLabel} · {sel.title}</h2>
              <p className="t-body-s mt-2 text-text-secondary">
                {sel.source === "new" ? "Submitted" : sel.source === "escalated" ? "Escalated" : "Reported"} on {sel.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                {sel.reason && sel.source !== "new" ? ` · reason: ${sel.reason}` : ""}{sel.visibility ? ` · visibility: ${sel.visibility}` : ""}{owner ? ` · owner: ${owner.name}` : ""}
              </p>
              <div className="mt-5">
                <DecisionForm key={sel.key} itemKey={sel.key} tab={tab} escalated={sel.source === "escalated"} canEscalate={a.adminRole !== "super_admin"}
                  readOnly={!canAct(a.adminRole, "moderation") || (sel.source === "escalated" && a.adminRole !== "super_admin")} cancelHref={href(tab)} />
              </div>
            </section>
          )}
        </div>
      )}
    </LargeScreenOnly>
  );
}
