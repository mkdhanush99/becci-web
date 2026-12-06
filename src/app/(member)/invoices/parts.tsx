// Shared pieces for the invoice pages.
import Link from "next/link";
import { EmptyState, Icon, StatusPill, type Tone } from "@/design/ui";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function InvoicesFrame({ title, lead, active, actions, children }: { title: string; lead?: string; active: "list" | "customers" | "settings" | null; actions?: React.ReactNode; children: React.ReactNode }) {
  const tabs = [["list", "Invoices", "/invoices"], ["customers", "Customers", "/invoices/customers"], ["settings", "Business details", "/invoices/settings"]] as const;
  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-6 px-4 pb-12 pt-6 lg:px-8 lg:pt-8">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex max-w-[680px] flex-col gap-1">
            <p className="t-label-s text-text-tertiary">GST invoicing</p>
            <h1 className="t-h1 text-text-primary">{title}</h1>
            {lead && <p className="t-body-m text-text-secondary">{lead}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
        {active && (
          <nav aria-label="Invoicing" className="flex gap-1 overflow-x-auto border-b border-border-default">
            {tabs.map(([k, label, href]) => (
              <Link key={k} href={href} aria-current={active === k ? "page" : undefined}
                className={cx("t-label-m -mb-px whitespace-nowrap border-b-2 px-3 py-2.5", active === k ? "border-text-accent text-text-accent" : "border-transparent text-text-secondary hover:text-text-primary")}>{label}</Link>
            ))}
          </nav>
        )}
      </header>
      {children}
    </div>
  );
}

export function NoAccess() {
  return (
    <InvoicesFrame title="Invoices" active={null}>
      <EmptyState icon="lock" title="Invoicing opens when your membership is active">
        GST invoicing is a member tool. Once your application is approved you can create, email and track invoices here.
      </EmptyState>
    </InvoicesFrame>
  );
}

const S: Record<string, [Tone, string]> = { draft: ["neutral", "Draft"], unpaid: ["info", "Unpaid"], partial: ["info", "Part paid"], overdue: ["warning", "Overdue"], paid: ["success", "Paid"], credit: ["self", "Credit note"], cancelled: ["error", "Cancelled"] };
export function InvoiceStatus({ s }: { s: string }) {
  const [tone, label] = S[s] ?? S.draft;
  return <StatusPill tone={tone}>{label}</StatusPill>;
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="t-label-s inline-flex items-center gap-1 text-text-tertiary hover:text-text-accent"><Icon name="chevron-left" size={16} />{label}</Link>;
}
