// A4 Registration complete — one purpose: confirm what just happened and point to the single next step.
// Membership status lives on /apply, the Passport on /passport, profile setup in /onboarding.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink, Icon } from "@/design/ui";
import { FlowTopBar } from "@/design/flow";
import { registrationId } from "@/lib/bdp";
import { currentRegistration } from "../actions";

export const metadata: Metadata = { title: "Registration complete" };

const when = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function Complete() {
  const r = await currentRegistration();
  if (!r) redirect("/sign-in");
  const m = r.member;
  const rid = registrationId(m.tempNo, r.reg.state ?? "", m.submittedAt ?? m.createdAt);
  const submitted = !!m.appRef && !!m.submittedAt;
  const rows: [string, string][] = [
    ["Application reference", m.appRef ?? "Issued when your application is submitted"],
    ["Registration ID", rid],
  ];
  const confirmed: string[] = [
    `Mobile number ••••••${m.mobile.slice(-4)} verified`,
    submitted ? `Membership application sent to BECCI on ${when(m.submittedAt!)}` : "Registration saved",
  ];
  return (
    <div className="bdp bdp-flow min-h-screen">
      <FlowTopBar phase={3} mobileTitle="Registration complete" showSave={false} />
      <main className="mx-auto flex w-full max-w-[560px] flex-col gap-8 px-4 pb-16 pt-10 md:pt-16" data-register-complete>
        <header className="flex flex-col items-center gap-4 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-status-success-bg text-status-success"><Icon name="check" size={28} /></span>
          <h1 className="flow-title">Registration complete</h1>
          <p className="t-body-m max-w-[440px] text-text-secondary">Welcome to BECCI, {m.name.split(" ")[0]}. {submitted ? "Your membership application is now with the BECCI Secretariat for review." : "Your registration has been saved."}</p>
        </header>

        <section aria-label="Your references" className="rounded-ds-lg border border-border-default bg-bg-surface">
          <dl className="divide-y divide-border-default">
            {rows.map(([k, v]) => (
              <div key={k} className="flex flex-col gap-0.5 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                <dt className="t-body-s text-text-secondary">{k}</dt>
                <dd className="t-label-m break-all text-text-primary sm:text-right" data-ref={k === "Application reference" ? "app" : "reg"}>{v}</dd>
              </div>
            ))}
          </dl>
          <ul className="flex flex-col gap-3 border-t border-border-default px-5 py-4">
            {confirmed.map((c) => (
              <li key={c} className="t-body-s flex items-start gap-2.5 text-text-primary"><Icon name="check-circle" size={18} className="mt-px shrink-0 text-status-success" />{c}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="next-h" className="flex flex-col items-center gap-4 text-center">
          <div className="flex flex-col gap-1">
            <h2 id="next-h" className="t-h4 text-text-primary">Next: set up your profile</h2>
            <p className="t-body-s max-w-[420px] text-text-secondary">Tell us what you do and add your business details. It takes about five minutes, and you can stop at any point.</p>
          </div>
          <ButtonLink href="/onboarding/profession" icon="arrow-right" className="w-full sm:w-auto">Set up your profile</ButtonLink>
          <Link href="/dashboard" className="t-label-m w-fit text-text-accent underline-offset-4 hover:underline">Go to dashboard</Link>
        </section>
      </main>
    </div>
  );
}
