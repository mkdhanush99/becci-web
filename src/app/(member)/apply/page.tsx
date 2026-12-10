// Step 7 · Upgrade membership — registration is separate from admission; a registered member applies here.
// Categories are read from the admin-managed Category table; nothing is shown when none are set up.
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { registrationId } from "@/lib/bdp";
import { loadJourney } from "@/lib/journey";
import { membershipLabel } from "@/lib/member-view";
import { formatMemberNo } from "@/lib/membership";
import { ButtonLink, Card, Icon, MemberPage, StatusPill, TrustNote, cx } from "@/design/ui";
import type { IconName } from "@/design/icon-data";
import { ApplyForm } from "./ApplyForm";
import { quoteFor } from "@/lib/fee-waiver-server";

export const metadata: Metadata = { title: "Upgrade membership" };

const STAGES: [IconName, string, string][] = [
  ["file-text", "You apply", "Your registration details and documents go to the BECCI Secretariat."],
  ["search", "Secretariat review", "BECCI checks your details and may ask for clarification."],
  ["check-circle", "Approval", "Once approved, you choose a membership category."],
  ["id-card", "Active member", "Your membership number is issued and member services open."],
];
const GETS = ["Listing in the BECCI member directory", "Referrals, requirements and partnership exchange", "GST invoicing with UPI payment links", "Chapter meetings, events and 1:1 meetings", "Opportunities and government scheme matching"];

export default async function ApplyPage() {
  const m = await requireMember();
  const j = await loadJourney(m);
  const reg = JSON.parse(m.data || "{}").reg ?? {};
  const rid = registrationId(m.tempNo, reg.state ?? "", m.submittedAt ?? m.createdAt);
  const label = membershipLabel(m.status);
  const aside = (
    <Card className="flex flex-col gap-2 p-5">
      <h2 className="t-h4 text-text-primary">Membership includes</h2>
      <ul className="flex flex-col gap-2">{GETS.map((g) => <li key={g} className="t-body-s flex gap-2 text-text-secondary"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-status-success" />{g}</li>)}</ul>
    </Card>
  );

  // Membership status: one purpose — where the application stands, its references, and the submitted copy.
  if (j.membership !== "not_applied") {
    const no = formatMemberNo(m.memberNo);
    const at = j.membership === "pending" || j.membership === "action" ? 1 : j.membership === "approved" ? 2 : j.membership === "active" ? 3 : -1;
    const note = j.membership === "action" ? "BECCI needs more information from you. Update your application and resubmit." : j.membership === "pending" ? "The BECCI Secretariat is reviewing your application. You will hear by SMS, email and a notification when it moves." : j.membership === "approved" ? "Approved. Choose your membership category to become an active member." : j.membership === "active" ? "You are an active BECCI member." : "This membership is closed. Contact BECCI support for help.";
    const facts: [string, string][] = [
      ["Application reference", m.appRef ?? "—"],
      ["Submitted on", m.submittedAt ? m.submittedAt.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) : "—"],
      ["Registration ID", rid],
      ...(no ? [["Membership no.", no] as [string, string]] : []),
    ];
    const primary = j.membership === "action" ? { href: "/app", label: "Update application" } : j.membership === "approved" ? { href: "/app", label: "Choose a category" } : null;
    return (
      <MemberPage crumb="Dashboard" back="/dashboard" title="Membership status" lead="Your BECCI membership application and where it is in review." wide>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px] xl:gap-10">
          <Card className="flex flex-col gap-5 p-5 sm:p-6" as="section" aria-labelledby="status-h" data-apply-status>
            <div className="flex flex-col gap-2">
              <StatusPill tone={label.tone} className="w-fit">{label.label}</StatusPill>
              <h2 id="status-h" className="t-h3 text-text-primary">{j.membership === "pending" ? "Application under review" : j.membership === "action" ? "Action needed" : j.membership === "approved" ? "Application approved" : j.membership === "active" ? "Membership active" : "Membership closed"}</h2>
              <p className="t-body-m text-text-secondary">{note}</p>
            </div>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 border-t border-border-default pt-5 sm:grid-cols-2">
              {facts.map(([k, v]) => <div key={k} className="flex min-w-0 flex-col gap-0.5"><dt className="t-caption text-text-tertiary">{k}</dt><dd className="t-label-m break-all text-text-primary">{v}</dd></div>)}
            </dl>
            <div className="flex flex-col gap-3 border-t border-border-default pt-5 sm:flex-row sm:items-center">
              {primary ? <>
                <ButtonLink href={primary.href} icon="arrow-right">{primary.label}</ButtonLink>
                <ButtonLink href="/app/acknowledgement" variant="ghost">View submitted application</ButtonLink>
              </> : <ButtonLink href="/app/acknowledgement" variant="secondary" icon="arrow-right">View submitted application</ButtonLink>}
            </div>
          </Card>
          {at >= 0 && (
            <section aria-labelledby="stages-h" className="flex flex-col gap-4 lg:pt-6">
              <h2 id="stages-h" className="t-overline text-text-tertiary">Review stages</h2>
              <ol className="flex flex-col" aria-label="Review stages">
                {STAGES.map(([, t, sub], i) => {
                  const done = i < at || (i === at && j.membership === "active");
                  const now = i === at && !done;
                  return (
                    <li key={t} className="flex gap-3" aria-current={now ? "step" : undefined} data-stage={done ? "done" : now ? "current" : "todo"}>
                      <span className="flex flex-col items-center">
                        <span className={cx("flex size-7 shrink-0 items-center justify-center rounded-full border", done ? "border-status-success bg-status-success text-text-on-inverse" : now ? "border-action-primary bg-bg-accent-soft text-text-accent" : "border-border-strong text-text-tertiary")}>{done ? <Icon name="check" size={14} /> : <span className="t-caption">{i + 1}</span>}</span>
                        {i < STAGES.length - 1 && <span className={cx("w-px flex-1", done ? "bg-status-success" : "bg-border-default")} />}
                      </span>
                      <span className="flex flex-col pb-5 pt-0.5"><span className={cx("t-label-m", done || now ? "text-text-primary" : "text-text-secondary")}>{t}{now && <span className="t-caption ml-2 font-normal text-text-accent">Current</span>}</span><span className="t-body-s text-text-secondary">{sub}</span></span>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
        </div>
      </MemberPage>
    );
  }

  const categories = await db.category.findMany({ orderBy: [{ fee: "asc" }, { name: "asc" }], select: { id: true, name: true, fee: true } });
  const quotes = new Map(await Promise.all(categories.map(async (c) => [c.id, c.fee > 0 ? await quoteFor(m.id, c.id, c.fee) : null] as const)));
  return (
    <MemberPage crumb="Dashboard" back="/dashboard" title="Upgrade to BECCI membership" lead="You are registered with BECCI. Membership is a separate application reviewed by the BECCI Secretariat. It takes one step." aside={aside}>
      <Card className="flex flex-col gap-5 p-6" as="section" aria-labelledby="apply-h">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="apply-h" className="t-h3 text-text-primary">Your application</h2>
          <StatusPill tone="neutral">Not applied yet</StatusPill>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="t-caption text-text-tertiary">Name</dt><dd className="t-body-m text-text-primary">{m.name}</dd></div>
          <div><dt className="t-caption text-text-tertiary">Registration ID</dt><dd className="t-body-m text-text-primary">{rid}</dd></div>
        </dl>
        <ol className="grid gap-3 sm:grid-cols-2" aria-label="What happens next">
          {STAGES.map(([icon, t, s], i) => (
            <li key={t} className="flex gap-3 rounded-ds-md border border-border-default p-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-bg-accent-soft text-text-accent"><Icon name={icon} size={16} /></span>
              <span className="flex flex-col"><span className="t-label-m text-text-primary">{i + 1}. {t}</span><span className="t-caption text-text-secondary">{s}</span></span>
            </li>
          ))}
        </ol>
        {categories.length > 0 && (
          <section aria-labelledby="cat-h" className="flex flex-col gap-3" data-membership-categories>
            <div className="flex flex-col gap-0.5">
              <h3 id="cat-h" className="t-h4 text-text-primary">Membership categories</h3>
              <p className="t-caption text-text-secondary">You choose your category after BECCI approves your application.</p>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {categories.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 rounded-ds-md border border-border-default px-4 py-3">
                  <span className="t-label-m text-text-primary">{c.name}</span>
                  {quotes.get(c.id)?.eligible ? (
                    <span className="t-body-s text-right tabular-nums text-text-secondary" data-waiver-quote={c.id}><s>₹{c.fee.toLocaleString("en-IN")}</s> <span className="font-medium text-text-primary">₹{quotes.get(c.id)!.payable.toLocaleString("en-IN")}</span><span className="t-caption block">Initial fee waiver applies</span></span>
                  ) : <span className="t-body-s tabular-nums text-text-secondary">{c.fee > 0 ? `₹${c.fee.toLocaleString("en-IN")}` : "Fee to be announced"}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
        <TrustNote>Applying does not change what your Passport shows. Your privacy settings stay as they are.</TrustNote>
        <ApplyForm />
      </Card>
    </MemberPage>
  );
}
