import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { emailConfirmed } from "@/lib/email-confirm";
import { Alert, Button, MemberPage } from "@/design/ui";
import { resendConfirm } from "../actions";
import { maskMobile, testOtpEnabled } from "@/lib/bdp";
import { isFresh } from "@/lib/fresh-code";
import { EmailForm, FreshCode } from "../forms";

export const metadata: Metadata = { title: "Email" };
export default async function Email({ searchParams }: { searchParams: Promise<{ sent?: string; confirm?: string }> }) {
  const m = await requireMember();
  const sp = await searchParams, sent = sp.sent === "1";
  return (
    <MemberPage crumb="Settings" back="/settings" title="Email">
      <div className="flex flex-col gap-6">
      {m.email && (emailConfirmed(m)
        ? <Alert tone="success" title="Email confirmed">Sign-in codes go to this address as well as by SMS.</Alert>
        : (
          <form action={resendConfirm} className="flex flex-col gap-3">
            <Alert tone="warning" title="Email not confirmed">{sent ? "We sent a link to this address. Open it while signed in to BECCI." : "Until you confirm this address, sign-in codes come by SMS only."}</Alert>
            {!sent && <div><Button type="submit" variant="secondary">Send confirmation link</Button></div>}
          </form>
        ))}
      {(await isFresh(m.mobile)) ? <EmailForm email={m.email} /> : (
        <section className="flex flex-col gap-3">
          <h2 className="t-h4 text-text-primary">Change email</h2>
          {m.email && <p className="t-body-s text-text-secondary">Current: {m.email}</p>}
          <FreshCode what="email" masked={maskMobile(m.mobile)} sent={sp.confirm === "1"} testMode={testOtpEnabled()} />
        </section>
      )}
      </div>
    </MemberPage>
  );
}
