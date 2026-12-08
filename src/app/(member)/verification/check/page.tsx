// Registration check: look up a company CIN or an Udyam number with the issuing register (via IDSPay).
// A lookup shows what the register holds; it does not by itself add a badge to the Passport.
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { MemberPage, TrustNote } from "@/design/ui";
import { CheckClient, type HistoryRow } from "./CheckClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Check a registration · Verification" };

export default async function RegistrationCheck({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [m, sp] = await Promise.all([requireMember(), searchParams]);
  const rows = await db.verificationHistory.findMany({ where: { memberId: m.id, type: { in: ["cin", "udyam"] } }, orderBy: { createdAt: "desc" }, take: 10 });
  const history: HistoryRow[] = rows.map((r) => ({ id: r.id, type: r.type as "cin" | "udyam", number: r.number, status: r.status, name: r.name, ref: r.providerRef, cached: r.cached, at: r.createdAt.toISOString() }));
  return (
    <MemberPage crumb="Verification" back="/verification" title="Check a registration"
      lead="Look up a company CIN or an Udyam Registration Number with the issuing register. You see exactly what the register returns.">
      <div className="flex max-w-[960px] flex-col gap-6">
        <CheckClient initialTab={sp.tab === "udyam" ? "udyam" : "cin"} history={history} />
        <TrustNote>A lookup does not add a badge to your Passport. To show “Udyam verified” or a similar badge, <Link href="/verification" className="text-text-accent underline">request verification</Link> for your business — a BECCI officer checks it against your certificate.</TrustNote>
      </div>
    </MemberPage>
  );
}
