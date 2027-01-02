import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { emailConfirmed, tokenOk } from "@/lib/email-confirm";
import { Alert, Button, ButtonLink, MemberPage } from "@/design/ui";
import { confirmEmail } from "../../actions";

export const metadata: Metadata = { title: "Confirm your email", referrer: "no-referrer" };
// Opening the link changes nothing (mail scanners open links): the member presses the button while signed in.
export default async function ConfirmEmail({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const m = await requireMember();
  const t = String((await searchParams).t ?? "");
  const done = emailConfirmed(m), valid = !done && tokenOk(m, t);
  return (
    <MemberPage crumb="Settings" back="/settings/email" title="Confirm your email">
      <div className="flex flex-col gap-5 rounded-ds-lg border border-border-default bg-bg-surface p-4 sm:p-6">
        {done ? <><Alert tone="success" title="Email confirmed">Sign-in codes also go to {m.email}.</Alert><div><ButtonLink href="/settings">Back to settings</ButtonLink></div></>
          : valid ? (
            <form action={confirmEmail} className="flex flex-col gap-5">
              <input type="hidden" name="t" value={t} />
              <p className="t-body-m text-text-primary">Is <strong className="break-all">{m.email}</strong> your email address? Once confirmed, your sign-in codes go there as well as by SMS.</p>
              <div><Button type="submit">Yes, confirm this email</Button></div>
            </form>
          ) : <><Alert tone="error" title="This link does not work">It may have expired, or it was sent for a different account or address. Ask for a new one in Settings.</Alert><div><ButtonLink href="/settings/email">Email settings</ButtonLink></div></>}
      </div>
    </MemberPage>
  );
}
