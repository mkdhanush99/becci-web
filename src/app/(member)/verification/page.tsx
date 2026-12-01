// Figma 12 · R0 Verification — not available yet (44:1225 / 22:1083). Plus the member's own membership-review documents
// (client brief M08/M09): their review status only — never the file to anyone without permission.
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, MemberPage, StatusPill, type Tone } from "@/design/ui";

export const metadata: Metadata = { title: "Verification" };
const TYPES = ["Identity", "Business", "Udyam", "GST", "CIN / LLPIN", "Credentials"];
const DOC_LABEL: Record<string, string> = { aadhaar: "Aadhaar document", community_certificate: "Community certificate", business_authorisation: "Business proof or authorisation" };
const DOC_STATUS: Record<string, [string, Tone]> = { UPLOADED: ["Submitted", "info"], UNDER_REVIEW: ["In review", "info"], VERIFIED: ["Accepted", "success"], REJECTED: ["Not accepted", "error"], REUPLOAD: ["Re-upload needed", "warning"] };

export default async function Verification() {
  const m = await requireMember();
  const docs = await db.document.findMany({ where: { memberId: m.id, kind: { in: Object.keys(DOC_LABEL) } }, orderBy: { createdAt: "desc" } });
  return (
    <MemberPage crumb="Verification" title="Verification" lead="Planned for a later phase. Optional, and shown as specific badges only.">
      <div className="flex flex-col gap-5">
        <Card as="section" className="flex flex-col gap-4 p-4 sm:p-5">
          <h2 className="t-h3">Coming in a later phase</h2>
          <p className="t-body-m text-text-secondary">Verification will be optional. Each check will be shown as its own badge — for example “Udyam verified” — and will only claim what was actually checked.</p>
          <ul className="flex flex-col gap-3">
            {TYPES.map((t) => <li key={t} className="flex items-center rounded-ds-md border border-border-default px-4 py-2.5"><span className="t-body-m flex-1">{t}</span><StatusPill tone="neutral">Not available</StatusPill></li>)}
          </ul>
          <p className="t-caption text-text-secondary">Your mobile is confirmed by OTP. That shows the number is yours — it is not identity verification.</p>
        </Card>
        {docs.length > 0 && (
          <Card as="section" className="flex flex-col gap-3 p-4 sm:p-5">
            <h2 className="t-h3">Documents for membership review</h2>
            <p className="t-body-s text-text-secondary">Seen only by authorised BECCI officers. Never shown on your Passport. Acceptance here supports your membership review; it is not a verification badge.</p>
            <ul className="flex flex-col">
              {docs.map((d) => {
                const [label, tone] = DOC_STATUS[d.status] ?? ["Submitted", "info"];
                return <li key={d.id} className="flex items-center gap-3 border-b border-border-subtle py-3 last:border-0"><span className="flex flex-1 flex-col"><span className="t-body-m">{DOC_LABEL[d.kind]}</span>{d.note && <span className="t-caption text-text-secondary">{d.note}</span>}</span><StatusPill tone={tone}>{label}</StatusPill></li>;
              })}
            </ul>
          </Card>
        )}
      </div>
    </MemberPage>
  );
}
