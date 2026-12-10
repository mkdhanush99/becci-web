// Financial Services — hand-off to GroMo IndiaSales (B2B2C agency SSO). One purpose: continue to IndiaSales.
// Nothing here claims a connection unless the provider is configured for this deployment.
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { gromoConfig } from "@/lib/gromo";
import { Alert, Button, ButtonLink, Card, MemberPage, StatusPill } from "@/design/ui";
import { Checkbox } from "@/design/interactive";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Financial Services" };

const ERR: Record<string, [string, string]> = {
  consent: ["Confirm before continuing", "Tick the box to agree to share your details with IndiaSales."],
  membership: ["Available to active members", "Financial Services opens once your membership is active."],
  unconfigured: ["Not available yet", "Financial Services is not switched on for BECCI yet. Please try again later."],
  no_reporting: ["Not available yet", "Account setup with IndiaSales isn’t switched on yet. Please try again later."],
  bad_mobile: ["Mobile number not supported", "Your registered mobile number must be a 10-digit Indian mobile number. Contact Support to update it."],
  conflict: ["Your number is already registered with IndiaSales", "This mobile number already has an IndiaSales account outside BECCI. Contact Support and we’ll help link it."],
  provider: ["IndiaSales didn’t respond", "We couldn’t open IndiaSales just now. Nothing was changed. Please try again in a few minutes."],
};

export default async function FinancialServicesPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const me = await requireMember();
  const { e } = await searchParams;
  const cfg = gromoConfig();
  const link = cfg ? await db.partnerLink.findUnique({ where: { memberId_provider_environment: { memberId: me.id, provider: "gromo", environment: cfg.env } } }) : null;
  const linked = link?.state === "linked";
  const active = me.status === "ACTIVE";
  const err = e && ERR[e];

  return (
    <MemberPage crumb="Financial Services" title="Financial Services"
      lead="Explore and apply for financial products through IndiaSales by GroMo, BECCI’s financial services partner.">
      <div className="flex flex-col gap-4" data-financial-services>
        {err && <Alert tone={e === "conflict" || e === "provider" ? "error" : "warning"} title={err[0]}>{err[1]}{e === "conflict" && <> <a className="underline" href="/support">Go to Support</a></>}</Alert>}
        {!cfg ? (
          <Card className="flex flex-col gap-2 p-6" data-gromo-unavailable>
            <h2 className="t-h4 text-text-primary">Not available yet</h2>
            <p className="t-body-m text-text-secondary">Financial Services will open here once BECCI’s IndiaSales account is switched on.</p>
          </Card>
        ) : !active ? (
          <Card className="flex flex-col gap-3 p-6">
            <h2 className="t-h4 text-text-primary">Available to active members</h2>
            <p className="t-body-m text-text-secondary">Financial Services opens once your membership is active.</p>
            <ButtonLink href="/apply" variant="secondary" className="w-fit">Membership status</ButtonLink>
          </Card>
        ) : (
          <Card as="section" className="flex flex-col gap-5 p-6">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="t-h4 text-text-primary">{linked ? "Open IndiaSales" : "Continue to IndiaSales"}</h2>
              {linked && <StatusPill tone="success">Account linked</StatusPill>}
              {cfg.env === "staging" && <StatusPill tone="warning">Test environment</StatusPill>}
            </div>
            <p className="t-body-m text-text-secondary">
              {linked
                ? "You’ll be signed in to your IndiaSales account in a new step. Applications and their status are managed on IndiaSales."
                : "We’ll create your IndiaSales account and sign you in. Applications and their status are managed on IndiaSales."}
            </p>
            <div className="rounded-ds-md bg-bg-subtle px-4 py-3">
              <p className="t-label-s text-text-tertiary">Shared with IndiaSales</p>
              <p className="t-body-m text-text-primary">Your name and registered mobile number</p>
            </div>
            <form method="post" action="/financial-services/continue" className="flex flex-col gap-4">
              <Checkbox name="consent" value="yes" required label="I agree to share my name and mobile number with IndiaSales by GroMo to open my account." />
              <Button type="submit" icon="arrow-right" className="w-full sm:w-fit">{linked ? "Open IndiaSales" : "Continue to IndiaSales"}</Button>
            </form>
          </Card>
        )}
      </div>
    </MemberPage>
  );
}
