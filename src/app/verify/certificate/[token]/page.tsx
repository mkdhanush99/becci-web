// Public certificate verification (opened from the QR code / link printed on a BECCI membership certificate).
// The result always comes from the server record: a revoked, replaced or expired certificate never shows as valid,
// whatever a downloaded PDF says. Shows only what is printed on the certificate plus live status — no contact
// details, date of birth, community or disability information, payment details or internal ids.
import type { Metadata } from "next";
import { verifyView, type CertState } from "@/lib/certificate-server";
import { certDate, termDate } from "@/lib/pdf/certificate-pdf";
import { Icon } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verify a BECCI membership certificate", robots: { index: false, follow: false } };

const RESULT: Record<CertState | "invalid", { badge: string; title: string; body: string; tone: "ok" | "warn" | "bad" }> = {
  active: { badge: "Valid certificate", title: "This certificate is authentic and has been issued by BECCI.", body: "The membership it certifies is active in the BECCI membership register.", tone: "ok" },
  expired: { badge: "Membership expired", title: "This certificate was issued by BECCI, but the membership has expired.", body: "It is not valid until the membership is renewed.", tone: "warn" },
  inactive: { badge: "Membership not active", title: "This certificate was issued by BECCI, but the membership is not active.", body: "It is not valid while the membership is suspended or cancelled.", tone: "warn" },
  revoked: { badge: "Revoked", title: "This certificate has been revoked by BECCI.", body: "It is no longer valid and must not be relied on.", tone: "bad" },
  reissued: { badge: "Replaced", title: "This certificate has been replaced by a reissued certificate.", body: "This copy is no longer valid. Ask the member for their current certificate.", tone: "bad" },
  invalid: { badge: "Not found", title: "No BECCI certificate matches this link.", body: "The link or QR code may be mistyped, altered or not issued by BECCI. Do not rely on the document.", tone: "bad" },
};
const TONE = {
  ok: { ring: "border-[#1F7A4D]", bg: "bg-[#E8F5EE]", fg: "text-[#16613C]", icon: "check-circle" as const },
  warn: { ring: "border-[#B7791F]", bg: "bg-[#FDF3E1]", fg: "text-[#8A5A12]", icon: "alert-circle" as const },
  bad: { ring: "border-[#9E2A2B]", bg: "bg-[#FBEAEA]", fg: "text-[#7E1F20]", icon: "x" as const },
};

export default async function VerifyCertificate({ params }: { params: Promise<{ token: string }> }) {
  const v = await verifyView((await params).token);
  const r = RESULT[v ? v.state : "invalid"], t = TONE[r.tone];
  const at = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "long", timeStyle: "short" });
  const rows: [string, string][] = v ? [
    ["Member name", v.name], ["Certificate number", v.certNo], ["Membership category", v.category], ["Date of issue", certDate(v.issuedOn)],
    ["Current membership status", v.membership],
    ["Certificate status", r.badge],
    ...(v.state === "active" ? [["Membership validity", v.term === "lifetime" && !v.validUntil ? "Lifetime membership" : v.validUntil ? `Valid until ${termDate(v.validUntil)}` : "As per membership record"] as [string, string]] : []),
    ...(v.state === "revoked" && v.revokedOn ? [["Revoked on", certDate(v.revokedOn)] as [string, string]] : []),
  ] : [];
  return (
    <div className="min-h-[70vh] bg-[#F7F6F2] px-4 py-10 sm:py-16" data-cert-result={v ? v.state : "invalid"}>
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <header className="flex flex-col items-center gap-3 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/becci-logo-navy.png" alt="BECCI" width={120} height={30} />
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5F6670]">Bahujan Entrepreneurs Chamber for Commerce &amp; Industry</p>
          <h1 className="text-xl font-semibold text-[#06385F]">Membership certificate verification</h1>
        </header>
        <section aria-live="polite" className={`rounded-xl border-2 ${t.ring} ${t.bg} p-6 text-center`}>
          <span className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-white ${t.fg}`}><Icon name={t.icon} size={32} /></span>
          <p className={`text-sm font-bold uppercase tracking-[0.14em] ${t.fg}`} data-cert-badge>{r.badge}</p>
          <p className="mt-2 text-lg font-semibold text-[#252B32]">{r.title}</p>
          <p className="mt-1 text-sm text-[#4A5568]">{r.body}</p>
        </section>
        {v && (
          <dl className="overflow-hidden rounded-xl border border-[#E2DCCB] bg-white">
            {rows.map(([k, val]) => (
              <div key={k} className="grid gap-1 border-t border-[#EFEADF] px-5 py-3 first:border-t-0 sm:grid-cols-[220px_1fr]">
                <dt className="text-sm text-[#5F6670]">{k}</dt><dd className="text-[15px] font-medium text-[#252B32]">{val}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="text-center text-xs text-[#5F6670]">Checked {at} IST against the official BECCI membership register. This page is the authoritative status of the certificate; a printed or downloaded copy does not change it.</p>
      </div>
    </div>
  );
}
