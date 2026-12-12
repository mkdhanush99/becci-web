// Verification centre (member). Each registration on a business can be checked by a BECCI officer against a
// certificate; only an approval shows "<registration> verified" on the Passport. Plus the member's own
// membership-review documents (status only).
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseBiz } from "@/lib/business";
import { VERIFIABLE, label } from "@/lib/verification";
import { day } from "@/lib/format";
import { Card, EmptyState, MemberPage, StatusPill, type Tone } from "@/design/ui";
import { RequestForm } from "./RequestForm";
import { cancelVerification } from "./actions";
import { kycStatus } from "@/lib/kyc";
import { KycKybCard } from "@/app/kyc/KycKybCard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verification" };
const DOC_LABEL: Record<string, string> = { aadhaar: "Aadhaar document", community_certificate: "Community certificate", business_authorisation: "Business proof or authorisation" };
const DOC_STATUS: Record<string, [string, Tone]> = { UPLOADED: ["Submitted", "info"], UNDER_REVIEW: ["In review", "info"], VERIFIED: ["Accepted", "success"], REJECTED: ["Not accepted", "error"], REUPLOAD: ["Re-upload needed", "warning"] };

export default async function Verification({ searchParams }: { searchParams: Promise<{ dl?: string; kyc?: string }> }) {
  const m = await requireMember();
  const q = await searchParams;
  const [docs, bizs, reqs] = await Promise.all([
    db.document.findMany({ where: { memberId: m.id, kind: { in: Object.keys(DOC_LABEL) } }, orderBy: { createdAt: "desc" } }),
    db.business.findMany({ where: { memberId: m.id, archivedAt: null }, orderBy: [{ primary: "desc" }, { createdAt: "asc" }] }),
    db.verificationRequest.findMany({ where: { memberId: m.id }, orderBy: { createdAt: "desc" } }),
  ]);
  const latest = (bid: string, k: string) => reqs.find((r) => r.businessId === bid && r.kind === k && r.status !== "withdrawn");

  return (
    <MemberPage crumb="Verification" title="Verification" lead="Verify your identity (KYC) and your business (KYB), or ask BECCI to check a registration on your business. Each check shows on your Passport, for example “Udyam verified”. Optional.">
      <div className="flex flex-col gap-5">
        <KycKybCard name={m.name} back="/verification" status={kycStatus(m.data, bizs.map((b) => b.data))} dl={q.dl} justVerified={q.kyc === "1"} />
        {bizs.length === 0 && <Card className="p-4 sm:p-5"><EmptyState icon="building" title="Add a business first" action={<Link href="/businesses" className="t-label-m text-text-accent hover:underline">Go to Businesses</Link>}>Verification checks the registrations of a business, such as Udyam or GSTIN.</EmptyState></Card>}
        {bizs.map((b) => {
          const d = parseBiz(b.data);
          return (
            <Card key={b.id} as="section" aria-label={b.name} className="flex flex-col gap-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="t-h3">{b.name}</h2><Link href={`/businesses/${b.id}/registrations`} className="t-label-m text-text-accent hover:underline">Edit registrations</Link></div>
              <ul className="flex flex-col">
                {VERIFIABLE.map((k) => {
                  const reg = d.regs?.[k], r = latest(b.id, k), name = label(k);
                  let state: [string, Tone], body: React.ReactNode = null, action: React.ReactNode = null;
                  if (!reg) { state = ["Not added", "neutral"]; }
                  else if (reg.verified) { state = [`Verified · ${day(reg.verified.at)}`, "success"]; body = <span className="t-caption text-text-secondary">Shown on your Passport as “{name} verified” · {reg.verified.ref}</span>; }
                  else if (r?.status === "submitted") { state = ["Waiting for review", "info"]; body = <span className="t-caption text-text-secondary">{r.ref} · sent {day(r.createdAt)}</span>; action = <form action={cancelVerification.bind(null, r.id)}><button className="t-label-m min-h-10 text-text-secondary hover:underline">Cancel request</button></form>; }
                  else if (r?.status === "reupload") { state = ["New document needed", "warning"]; body = <span className="t-body-s text-text-primary">{r.note}</span>; action = <RequestForm businessId={b.id} kind={k} reg={name} cta="Upload a new document" />; }
                  else { state = r?.status === "rejected" ? ["Not approved", "error"] : r?.status === "revoked" ? ["Badge withdrawn", "error"] : ["Self-declared", "self"]; if (r && (r.status === "rejected" || r.status === "revoked")) body = <span className="t-body-s text-text-primary">{r.note}</span>; action = <RequestForm businessId={b.id} kind={k} reg={name} cta={r ? "Request again" : "Request verification"} />; }
                  return (
                    <li key={k} className="flex flex-col gap-2 border-b border-border-subtle py-3 last:border-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="t-body-m flex-1">{name}{reg && <span className="t-body-s ml-2 font-mono text-text-secondary">{reg.masked}</span>}</span><StatusPill tone={state[1]}>{state[0]}</StatusPill></div>
                      {body}
                      {action && <div className="flex flex-wrap">{action}</div>}
                    </li>
                  );
                })}
              </ul>
            </Card>
          );
        })}
        <Card as="section" className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex flex-col gap-1"><h2 className="t-h3">Check a CIN or Udyam number</h2><p className="t-body-s text-text-secondary">Look up a company or enterprise with the issuing register and see what it holds.</p></div>
          <Link href="/verification/check" className="t-label-m flex min-h-11 shrink-0 items-center rounded-ds-md border border-border-strong px-4 text-text-primary hover:bg-bg-muted">Check a registration</Link>
        </Card>
        <Card as="section" className="flex flex-col gap-3 p-4 sm:p-5">
          <h2 className="t-h3">How it works</h2>
          <ul className="t-body-s flex list-disc flex-col gap-1 pl-5 text-text-secondary">
            <li>Upload the certificate. Only authorised BECCI officers can open it, and each viewing is recorded.</li>
            <li>An officer compares it with the number on your business and may look it up in the government register.</li>
            <li>If you change the number later, the badge is removed until it is checked again.</li>
            <li>KYC verifies your identity with DigiLocker and adds the verified tick next to your name. Your mobile is confirmed by OTP: that shows the number is yours, not who you are. Professional credentials cannot be verified yet.</li>
          </ul>
        </Card>
        {docs.length > 0 && (
          <Card as="section" className="flex flex-col gap-3 p-4 sm:p-5">
            <h2 className="t-h3">Documents for membership review</h2>
            <p className="t-body-s text-text-secondary">Seen only by authorised BECCI officers. Never shown on your Passport. Acceptance here supports your membership review; it is not a verification badge.</p>
            <ul className="flex flex-col">
              {docs.map((d) => {
                const [l, tone] = DOC_STATUS[d.status] ?? ["Submitted", "info"];
                return <li key={d.id} className="flex items-center gap-3 border-b border-border-subtle py-3 last:border-0"><span className="flex flex-1 flex-col"><span className="t-body-m">{DOC_LABEL[d.kind]}</span>{d.note && <span className="t-caption text-text-secondary">{d.note}</span>}</span><StatusPill tone={tone}>{l}</StatusPill></li>;
              })}
            </ul>
          </Card>
        )}
      </div>
    </MemberPage>
  );
}
