// Opt out of visitor invitations: after confirming, BECCI sends no further invitations to this mobile or email.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { stopInvitations } from "@/lib/invitations";
import { PublicShell } from "@/design/passport/PassportDocument";

export const metadata: Metadata = { title: "Stop invitations · BECCI", robots: { index: false, follow: false } };

async function stop(token: string) {
  "use server";
  await stopInvitations(token);
  redirect(`/invite/${token}/stop?done=1`);
}

export default async function Stop({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string }> }) {
  const { token } = await params;
  const done = (await searchParams).done === "1";
  return (
    <PublicShell signedIn={!!(await getMember())}>
      <div className="mx-auto flex max-w-[560px] flex-col gap-4 px-4 py-20">
        {done ? <>
          <h1 className="t-h1">You will not get more invitations</h1>
          <p className="t-body-m text-text-secondary">BECCI will not send invitations to your mobile number or email again. If you change your mind, you can still register at any time.</p>
        </> : <>
          <h1 className="t-h1">Stop invitations from BECCI?</h1>
          <p className="t-body-m text-text-secondary">BECCI members will no longer be able to send you invitations by SMS or email through BECCI.</p>
          <form action={stop.bind(null, token)}><button className="t-label-m min-h-12 rounded-ds-md bg-action-primary px-6 text-text-on-inverse hover:bg-action-primary-hover">Stop invitations</button></form>
        </>}
      </div>
    </PublicShell>
  );
}
