import type { Metadata } from "next";
import { Alert, ButtonLink, Card, MemberPage } from "@/design/ui";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtMemberId, parseValidUntil } from "@/lib/membership";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Digital Membership Certificate" };

export default async function CertificatePage() {
  const me = await requireMember();
  const m = await db.member.findUnique({
    where: { id: me.id },
    include: { category: true, community: true },
  });

  if (!m || m.status !== "ACTIVE") {
    return (
      <MemberPage crumb="My Membership" back="/my-membership" title="Digital Membership Certificate">
        <Alert tone="info" title="Certificate available once active">
          Your BECCI Digital Membership Certificate is issued once your membership is activated by the secretariat.
        </Alert>
        <ButtonLink href="/my-membership" variant="secondary">Back to My Membership</ButtonLink>
      </MemberPage>
    );
  }

  const validUntil = parseValidUntil(m.data);

  return (
    <MemberPage
      crumb="My Membership"
      back="/my-membership"
      title="Digital Membership Certificate"
      aside={<PrintButton />}
    >
      <Card className="border-2 border-action-primary p-8">
        <div className="space-y-4 text-center">
          <p className="t-overline text-text-accent">Bahujan Entrepreneurs Chamber for Commerce &amp; Industry</p>
          <h2 className="t-display-m text-text-primary">Certificate of Membership</h2>
          <p className="t-body-m text-text-secondary">This is to certify that</p>
          <p className="t-h2 text-text-primary">{m.name}</p>
          <p className="t-body-s text-text-secondary">
            is an Active Member of BECCI under the{" "}
            <strong className="text-text-primary">{m.category?.name ?? "Standard"}</strong> tier.
          </p>
          <div className="mx-auto mt-6 grid max-w-md grid-cols-2 gap-4 rounded-ds-md bg-bg-subtle p-4 text-left text-sm">
            <div>
              <p className="t-caption text-text-secondary">Membership ID</p>
              <p className="font-mono font-semibold text-text-primary">{fmtMemberId(m.memberNo)}</p>
            </div>
            <div>
              <p className="t-caption text-text-secondary">Valid Until</p>
              <p className="font-semibold text-text-primary">{validUntil || "Active"}</p>
            </div>
          </div>
          <p className="t-caption pt-4 text-text-tertiary">CIN U94110TS2026NPL222589 · Begumpet, Hyderabad</p>
        </div>
      </Card>
    </MemberPage>
  );
}
