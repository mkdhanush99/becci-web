// Shared pieces for the invoice pages.
import Link from "next/link";
import { ButtonLink, Icon, StatusPill, type Tone } from "@/design/ui";
import { requireMember } from "@/lib/auth";
import { membershipLabel } from "@/lib/member-view";
import { formatMemberNo } from "@/lib/membership";
import { getOff } from "@/lib/visibility-server";
import { offFeature } from "@/lib/visibility";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export async function InvoicesFrame({ title, lead, active, actions, children }: { title: string; lead?: string; active: "list" | "quotes" | "customers" | "reports" | "settings" | null; actions?: React.ReactNode; children: React.ReactNode }) {
  const off = await getOff();
  const tabs = ([["list", "Invoices", "/invoices"], ["quotes", "Quotations", "/quotes"], ["customers", "Customers", "/invoices/customers"], ["reports", "Reports", "/invoices/reports"], ["settings", "Business details", "/invoices/settings"]] as const)
    .filter(([, , href]) => !offFeature(href, off));
  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-6 px-4 pb-12 pt-6 lg:px-8 lg:pt-8">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex max-w-[680px] flex-col gap-1">
            <p className="t-label-s text-text-tertiary lg:hidden">GST invoicing</p>
            <h1 className="page-title">{title}</h1>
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

// Shown instead of any invoice page when the account cannot invoice (src/lib/invoicing-access.ts): states the real
// membership status, why invoicing is closed and the one next step that applies to that status.
export async function NoAccess() {
  const m = await requireMember();
  const ms = membershipLabel(m.status);
  const memberNo = formatMemberNo(m.memberNo);
  const next: { why: string; step: string; href: string; cta: string } =
    m.role !== "member" ? { why: "This account is not a member account.", step: "Invoicing is a tool for BECCI members. Staff accounts do not issue member invoices.", href: "/support", cta: "Contact support" }
    : ["CLARIFICATION", "DOCS_REQUIRED"].includes(m.status) ? { why: "BECCI has asked for more information on your application.", step: m.statusNote || "Update your application and resubmit it for review.", href: "/app", cta: "Update application" }
    : m.status === "TEMPORARY" ? { why: "You have a Digital Passport but have not applied for BECCI membership yet.", step: "Apply for membership. Invoicing opens once BECCI approves it.", href: "/apply", cta: "Apply for membership" }
    : m.status === "APPROVED" ? { why: "Your membership is approved but not active yet.", step: "Choose a plan and pay. Invoicing opens once your membership is active.", href: "/upgrade", cta: "See membership plans" }
    : ["SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"].includes(m.status) ? { why: "Your application is with BECCI for review.", step: "There is nothing to do right now. Invoicing opens automatically once BECCI approves your membership.", href: "/profile", cta: "View membership status" }
    : m.status === "EXPIRED" ? { why: "Your membership term has ended.", step: "Renew your membership to issue invoices again. Invoices you already issued are kept.", href: "/upgrade", cta: "Renew online" }
    : ["REJECTED", "HOLD"].includes(m.status) ? { why: m.status === "HOLD" ? "Your membership is suspended." : "Your application was not approved.", step: "Contact the BECCI membership desk to understand the next step.", href: "/support", cta: "Contact support" }
    : { why: "Your membership application is not complete.", step: "Complete and submit your application. Invoicing opens once BECCI approves it.", href: "/app", cta: "Continue application" };
  return (
    <InvoicesFrame title="Invoices" active={null}>
      <section aria-labelledby="inv-locked" className="grid gap-5 rounded-ds-lg border border-border-default bg-bg-surface p-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:p-6" data-invoices-locked>
        <div className="flex flex-col gap-4">
          <span className="flex size-11 items-center justify-center rounded-full bg-bg-accent-soft text-text-accent"><Icon name="lock" size={20} /></span>
          <div className="flex flex-col gap-1.5">
            <h2 id="inv-locked" className="t-h3 text-text-primary">Invoicing opens when your membership is active</h2>
            <p className="t-body-m text-text-secondary">{next.why}</p>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            <div><dt className="t-caption text-text-tertiary">Membership status</dt><dd className="mt-1"><StatusPill tone={ms.tone}>{ms.label}</StatusPill></dd></div>
            <div><dt className="t-caption text-text-tertiary">Membership no.</dt><dd className="t-label-m mt-1 text-text-primary">{memberNo ?? "Issued on approval"}</dd></div>
          </dl>
          <div className="flex flex-col gap-3 rounded-ds-md bg-bg-subtle p-4">
            <p className="t-label-m text-text-primary">Next step</p>
            <p className="t-body-s text-text-secondary">{next.step}</p>
            <div className="flex flex-wrap gap-2">
              <ButtonLink href={next.href}>{next.cta}</ButtonLink>
              {next.href !== "/support" && <ButtonLink href="/support" variant="secondary">Ask BECCI</ButtonLink>}
            </div>
          </div>
        </div>
        <aside aria-labelledby="inv-includes" className="flex flex-col gap-3 rounded-ds-md border border-border-subtle p-4">
          <h3 id="inv-includes" className="t-label-m text-text-primary">What invoicing includes</h3>
          <ul className="flex flex-col gap-2.5" role="list">
            {["GST-ready invoices in BECCI navy and gold", "PDF download and email to your customer", "UPI QR and a payment link on every invoice", "Part payments, reported payments and credit notes", "A saved customer book"].map((t) => (
              <li key={t} className="t-body-s flex gap-2 text-text-secondary"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-status-success" />{t}</li>
            ))}
          </ul>
        </aside>
      </section>
    </InvoicesFrame>
  );
}

const S: Record<string, [Tone, string]> = { draft: ["neutral", "Draft"], unpaid: ["info", "Unpaid"], partial: ["info", "Part paid"], overdue: ["warning", "Overdue"], paid: ["success", "Paid"], credit: ["self", "Credit note"], cancelled: ["error", "Cancelled"],
  sent: ["info", "Sent"], accepted: ["success", "Accepted"], declined: ["error", "Declined"], expired: ["warning", "Expired"], invoiced: ["self", "Invoiced"] };
export function InvoiceStatus({ s }: { s: string }) {
  const [tone, label] = S[s] ?? S.draft;
  return <StatusPill tone={tone}>{label}</StatusPill>;
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="t-label-s inline-flex items-center gap-1 text-text-tertiary hover:text-text-accent lg:hidden"><Icon name="chevron-left" size={16} />{label}</Link>;
}

/** Page links under an invoice or quotation list (50 a page). Hidden when everything fits on one page. */
export function Pager({ info, href, noun }: { info: { page: number; pages: number; total: number }; href: (page: number) => string; noun: string }) {
  if (info.pages <= 1) return null;
  return (
    <nav aria-label={`${noun} pages`} className="flex flex-wrap items-center justify-between gap-3" data-pager>
      <p className="t-caption text-text-tertiary">Page {info.page} of {info.pages} · {info.total} {noun}</p>
      <div className="flex gap-2">
        {info.page > 1 && <ButtonLink variant="secondary" href={href(info.page - 1)} iconLeft="chevron-left">Newer</ButtonLink>}
        {info.page < info.pages && <ButtonLink variant="secondary" href={href(info.page + 1)} icon="chevron-right">Older</ButtonLink>}
      </div>
    </nav>
  );
}
