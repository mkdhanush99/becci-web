// Apply for BECCI membership — after the Digital Passport is created (Phase 1), the member applies explicitly.
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { registrationId } from "@/lib/bdp";
import { loadJourney } from "@/lib/journey";
import { membershipLabel } from "@/lib/member-view";
import { formatMemberNo } from "@/lib/membership";
import { ButtonLink, Card, Icon, MemberPage, Progress, StatusPill, TrustNote } from "@/design/ui";
import type { IconName } from "@/design/icon-data";
import { ApplyForm } from "./ApplyForm";

export const metadata: Metadata = { title: "Apply for membership" };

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
    <>
      <Card className="flex flex-col gap-3 p-5">
        <p className="t-overline text-text-tertiary">Your Digital Passport</p>
        <p className="t-display-m text-text-primary">{j.completion}%</p>
        <Progress bare label="Passport completion" value={j.completion} />
        <p className="t-body-s text-text-secondary">You can keep adding details while BECCI reviews your application.</p>
        <ButtonLink href="/passport" variant="secondary">Open my Passport</ButtonLink>
      </Card>
      <Card className="flex flex-col gap-2 p-5">
        <h2 className="t-h4 text-text-primary">Membership includes</h2>
        <ul className="flex flex-col gap-2">{GETS.map((g) => <li key={g} className="t-body-s flex gap-2 text-text-secondary"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-status-success" />{g}</li>)}</ul>
      </Card>
    </>
  );

  if (j.membership !== "not_applied") {
    const no = formatMemberNo(m.memberNo);
    return (
      <MemberPage crumb="My Passport" back="/passport" title="Your membership" lead="Your membership application has been sent to BECCI." aside={aside}>
        <Card className="flex flex-col gap-4 p-6" data-apply-status>
          <div className="flex flex-wrap items-center gap-2"><StatusPill tone={label.tone}>{label.label}</StatusPill>{m.appRef && <span className="t-caption text-text-secondary">Application {m.appRef}</span>}</div>
          {no && <p className="t-body-m text-text-primary">Membership no. <strong>{no}</strong></p>}
          <p className="t-body-m text-text-secondary">{j.membership === "action" ? "BECCI needs more information from you. Update your application and resubmit." : j.membership === "pending" ? "BECCI is reviewing your application. You will be told by SMS, email and a notification when it moves." : j.membership === "approved" ? "Approved — choose your membership category to become active." : j.membership === "active" ? "You are an active BECCI member." : "This membership is closed. Contact BECCI support for help."}</p>
          <div className="flex flex-wrap gap-3">
            {j.membership === "action" && <ButtonLink href="/app" icon="arrow-right">Update application</ButtonLink>}
            {j.membership === "approved" && <ButtonLink href="/app" icon="arrow-right">Choose a category</ButtonLink>}
            <ButtonLink href="/profile" variant="secondary">Membership details</ButtonLink>
          </div>
        </Card>
      </MemberPage>
    );
  }

  return (
    <MemberPage crumb="My Passport" back="/passport" title="Apply for BECCI membership" lead="Your Digital Passport is ready. Apply to become a BECCI member — it takes one step." aside={aside}>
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
        <TrustNote>Applying does not change what your Passport shows. Your privacy settings stay as they are.</TrustNote>
        <ApplyForm />
      </Card>
    </MemberPage>
  );
}
