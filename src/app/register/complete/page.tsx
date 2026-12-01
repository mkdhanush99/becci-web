// Figma 05 · A4 Registration completed — Desktop (8:460) / Mobile (9:705)
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ButtonLink, Icon, StatusPill } from "@/design/ui";
import { FlowTopBar } from "@/design/flow";
import { registrationId } from "@/lib/bdp";
import { currentRegistration } from "../actions";

export const metadata: Metadata = { title: "You are registered" };

export default async function Complete() {
  const r = await currentRegistration();
  if (!r) redirect("/sign-in");
  const rid = registrationId(r.member.tempNo, r.reg.state ?? "", r.member.submittedAt ?? r.member.createdAt);
  return (
    <div className="bdp min-h-screen">
      <FlowTopBar phase={3} mobileTitle="Registered" showSave={false} />
      <main className="mx-auto flex w-full flex-col items-center gap-6 px-4 py-10 text-center md:mt-16 md:w-[600px] md:rounded-ds-lg md:border md:border-border-default md:bg-bg-surface md:p-12">
        <span className="flex size-16 items-center justify-center rounded-full bg-status-success-bg text-status-success animate-[ds-rise_200ms_ease-out]"><Icon name="check" size={28} /></span>
        <h1 className="t-display-m text-text-primary">You are registered</h1>
        <div className="flex flex-col items-center gap-1 rounded-ds-md bg-bg-subtle px-6 py-4">
          <p className="t-overline text-text-tertiary">Registration ID</p>
          <p className="t-h2 tracking-wide text-text-primary">{rid}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2"><StatusPill tone="success">Registration completed</StatusPill><StatusPill tone="warning">Membership pending</StatusPill></div>
        <p className="t-body-m max-w-[420px] text-text-secondary">Membership is approved separately by BECCI. Next, tell us what you do so your profile shows the right sections.</p>
        <div className="flex w-full flex-col items-center gap-4">
          <ButtonLink href="/onboarding/profession" icon="arrow-right" className="w-full md:w-auto">Choose your roles</ButtonLink>
          <ButtonLink href="/dashboard" variant="ghost">Go to dashboard</ButtonLink>
        </div>
      </main>
    </div>
  );
}
