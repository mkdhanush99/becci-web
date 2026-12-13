// Verify (last step), in order: KYB for business owners (Udyam, GSTIN or CIN via IDSPay), community declaration,
// then Aadhaar via DigiLocker last and optional. Every item can be done later; the membership review continues either way.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert, Button, ButtonLink, Icon, StatusPill } from "@/design/ui";
import { Checkbox } from "@/design/interactive";
import { FlowColumn, FlowTopBar } from "@/design/flow";
import { db } from "@/lib/db";
import { parseBiz } from "@/lib/business";
import { VERIFIABLE, label } from "@/lib/verification";
import { currentRegistration } from "../../register/actions";
import { onboardingDone } from "@/lib/journey";
import { startOnboardingKyc } from "./actions";
import { CommunityForm } from "./CommunityForm";
import { CV_STATUS, CV_TONE, latestFor, type CvStatus } from "@/lib/community-verification";
import { getOff } from "@/lib/visibility-server";
import { railOff } from "@/lib/visibility";

export const metadata: Metadata = { title: "Verify" };
export const dynamic = "force-dynamic";

const DL_ERROR: Record<string, string> = {
  consent: "Tick the consent box to continue to DigiLocker.",
  limit: "DigiLocker has been tried too many times. Try again later.",
  start: "DigiLocker could not be opened right now. Try again later.",
  config: "DigiLocker is not available yet. You can verify later.",
  fetch: "We could not get your details from DigiLocker (it may have been cancelled). Try again.",
  missing: "Your DigiLocker session expired. Try again.",
};

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className={done ? "card-ds flex flex-col gap-4 rounded-[16px] border border-signature-gold bg-[#FFFDF8] p-4 shadow-[inset_0_0_0_1px_var(--color-signature-gold)] md:p-6" : "card-ds flex flex-col gap-4 rounded-[16px] border border-border-default bg-bg-surface p-4 md:p-6"} data-verify-item={title} data-selected={done}>
      <div className="flex items-center gap-3">
        <span className={done ? "flex size-7 shrink-0 items-center justify-center rounded-full bg-signature-gold text-bg-inverse" : "t-label-s flex size-7 shrink-0 items-center justify-center rounded-full border border-border-strong text-text-secondary"}>{done ? <Icon name="check" size={16} /> : n}</span>
        <h2 className="t-h4 flex-1 text-text-primary">{title}</h2>
        {done && <StatusPill tone="success">Done</StatusPill>}
      </div>
      {children}
    </section>
  );
}

export default async function VerifyStep({ searchParams }: { searchParams: Promise<{ dl?: string; kyc?: string; community?: string }> }) {
  const r = await currentRegistration();
  if (!r) redirect("/sign-in");
  const sp = await searchParams;
  const off = await getOff();
  if (off.has("onb:verify")) redirect("/apply"); // switched off in System configuration
  const reg = r.reg as Record<string, unknown> & { kyc?: { verified?: boolean; at?: string }; communityId?: string; communityName?: string; communityOther?: string; state?: string; docs?: Record<string, string> };
  const roles: string[] = r.bdp.roles ?? [];
  const biz = roles.includes("business");
  const kyc = !!(reg.kyc?.verified || JSON.parse(r.member.data || "{}").kyc?.verified);
  const community = !!reg.communityId;
  const certificate = !!reg.docs?.community_certificate;
  const businesses = biz ? await db.business.findMany({ where: { memberId: r.member.id, archivedAt: null }, orderBy: [{ primary: "desc" }, { createdAt: "asc" }] }) : [];
  const kybRows = businesses.flatMap((b) => { const d = parseBiz(b.data); return VERIFIABLE.filter((k) => d.regs?.[k]).map((k) => ({ id: `${b.id}:${k}`, biz: b.name, name: label(k), verified: !!d.regs?.[k]?.verified })); });
  const kyb = kybRows.some((x) => x.verified);
  const dlError = sp.dl && DL_ERROR[sp.dl] ? DL_ERROR[sp.dl] : null;
  let n = 0;
  const railDone = await onboardingDone(r.member);
  const cv = await latestFor(r.member.id);
  const cvEvents = cv ? await db.communityVerificationEvent.findMany({ where: { verificationId: cv.id }, orderBy: { at: "asc" } }) : [];
  const allDone = community && (!biz || kyb);

  return (
    <div className="bdp bdp-flow min-h-dvh">
      <FlowTopBar off={railOff(off)} phase={6} mobileTitle="Verify identity" backHref="/onboarding/presence" showSave={false} progress={75} done={railDone} />
      <FlowColumn overline="Optional" title={biz ? "Verify your identity and business" : "Verify your identity"} lead={biz
        ? "Optional until you apply for membership or choose to verify. BECCI asks for these to confirm who you are and that your business is registered, so members and partners can trust your Passport. You can do this now or later."
        : "Optional until you apply for membership or choose to verify. BECCI asks for these to confirm who you are, so members and partners can trust your Passport. You can do this now or later."}>
        {sp.kyc && kyc && <Alert tone="success" title="Aadhaar verified">Your date of birth, gender and address were filled from DigiLocker.</Alert>}
        {sp.community && community && <Alert tone="success" title="Community saved">Recorded as declared. Never shown on your Passport.</Alert>}

        {biz && (
          <Step n={++n} title="Business check" done={kyb}>
            {businesses.length === 0 ? (
              <div className="flex flex-col gap-3"><p className="t-body-s text-text-secondary">Enter your Udyam, GSTIN or CIN and we fill your business details from the register.</p><ButtonLink href="/businesses/new" variant="secondary" className="self-start">Add business from Udyam, GSTIN or CIN</ButtonLink></div>
            ) : (
              <div className="flex flex-col gap-3">
                {kybRows.length > 0
                  ? <ul className="flex flex-col">{kybRows.map((x) => <li key={x.id} className="t-body-s flex items-center gap-3 border-b border-border-subtle py-2 last:border-0"><span className="flex-1 text-text-primary">{x.name} <span className="text-text-secondary">· {x.biz}</span></span><StatusPill tone={x.verified ? "success" : "neutral"}>{x.verified ? "Verified" : "Not verified"}</StatusPill></li>)}</ul>
                  : <p className="t-body-s text-text-secondary">Add your Udyam, GSTIN or CIN number to your business, then request verification.</p>}
                <ButtonLink href="/verification" variant="secondary" className="self-start">{kyb ? "Manage verification" : "Verify Udyam, GSTIN or CIN"}</ButtonLink>
              </div>
            )}
          </Step>
        )}

        <Step n={++n} title={community ? "Community certificate" : "Community"} done={community && certificate && !(cv && (cv.status === "info_required" || cv.status === "rejected"))}>
          <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-ds-md border border-border-default bg-border-default sm:grid-cols-3" data-community-status>
            <div className="flex flex-col gap-1 bg-bg-surface px-3 py-2"><dt className="t-caption text-text-secondary">1 · Declared</dt><dd className="t-body-s text-text-primary">{community ? `${reg.communityId === "other" ? reg.communityOther : reg.communityName} (self-declared)` : "Not yet"}</dd></div>
            <div className="flex flex-col gap-1 bg-bg-surface px-3 py-2"><dt className="t-caption text-text-secondary">2 · Certificate</dt><dd className="t-body-s text-text-primary">{certificate ? "Uploaded" : "Not uploaded"}</dd></div>
            <div className="flex flex-col gap-1 bg-bg-surface px-3 py-2"><dt className="t-caption text-text-secondary">3 · BECCI verification</dt><dd data-cv-status={cv?.status ?? "none"}>{cv ? <StatusPill tone={CV_TONE[cv.status as CvStatus]}>{CV_STATUS[cv.status as CvStatus]}</StatusPill> : <span className="t-body-s text-text-secondary">Starts when you upload a certificate</span>}</dd></div>
          </dl>
          {cv?.status === "info_required" && <Alert tone="warning" title="BECCI needs more information">{cv.note} Upload a new certificate below and save to send it back for review.</Alert>}
          {cv?.status === "rejected" && <Alert tone="error" title="Certificate not verified">{cv.note} You can upload a different certificate and save to ask again.</Alert>}
          {cv && <p className="t-caption text-text-secondary">Reference {cv.ref} · {cvEvents.map((e) => `${CV_STATUS[e.status as CvStatus]} ${new Date(e.at).toLocaleDateString("en-IN")}`).join(" → ")}. Verification confirms your certificate only; each scheme still applies its own official eligibility rules.</p>}
          <CommunityForm state={reg.state ?? ""} saved={{ id: reg.communityId ?? "", name: reg.communityName ?? "", other: reg.communityOther ?? "" }} hasCertificate={certificate} />
        </Step>

        <Step n={++n} title="Aadhaar via DigiLocker (optional)" done={kyc}>
          {kyc ? <p className="t-body-s text-text-secondary">Verified with DigiLocker{reg.kyc?.at ? ` on ${new Date(reg.kyc.at).toLocaleDateString("en-IN")}` : ""}.</p> : (
            <form action={startOnboardingKyc} className="flex flex-col gap-3" data-digilocker>
              {dlError && <Alert tone="warning" title="DigiLocker">{dlError}</Alert>}
              <p className="t-body-s text-text-secondary">Sign in to DigiLocker. We fill your date of birth, gender, parent’s name and address. BECCI never stores your Aadhaar number or documents.</p>
              <Checkbox name="dlConsent" required label="I agree to share these details from DigiLocker with BECCI." />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" variant="secondary" icon="arrow-right">Verify with DigiLocker</Button>
              </div>
            </form>
          )}
        </Step>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {/* One exit. Primary only once the needed items are saved; until then the community Save is the primary action. */}
          <ButtonLink href="/apply" icon="arrow-right" variant={allDone ? "primary" : "secondary"} data-verify-exit>{allDone ? "Continue" : "Skip for now"}</ButtonLink>
          {!allDone && <p className="t-caption text-text-secondary">You can do these later from your profile.</p>}
        </div>
      </FlowColumn>
    </div>
  );
}
