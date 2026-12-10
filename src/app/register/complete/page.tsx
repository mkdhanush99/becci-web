// Step 3 · Welcome & registration confirmation: confirm the registration and point to the profile for the chosen profession.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink, Icon } from "@/design/ui";
import { FlowTopBar } from "@/design/flow";
import { profileHref, registrationId, roleTitle } from "@/lib/bdp";
import { currentRegistration } from "../actions";

export const metadata: Metadata = { title: "Welcome to BECCI" };


export default async function Complete() {
  const r = await currentRegistration();
  if (!r) redirect("/sign-in");
  const m = r.member;
  const rid = registrationId(m.tempNo, r.reg.state ?? "", m.submittedAt ?? m.createdAt);
  const role: string = r.bdp.primaryRole ?? "";
  const rows: [string, string][] = [["Registration ID", rid], ...(role ? [["Profession", roleTitle(role)] as [string, string]] : [])];
  const confirmed = [`Mobile number ••••••${m.mobile.slice(-4)} verified`, "Registration submitted", "Digital Passport created"];
  return (
    <div className="bdp bdp-flow min-h-dvh">
      <FlowTopBar phase={3} mobileTitle="Welcome" showSave={false} />
      <main className="mx-auto flex w-full max-w-[560px] flex-col gap-8 px-4 pb-16 pt-10 md:pt-16" data-register-complete>
        <header className="flex flex-col items-center gap-4 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-status-success-bg text-status-success"><Icon name="check" size={28} /></span>
          <h1 className="flow-title">Welcome to BECCI, {m.name.split(" ")[0]}</h1>
          <p className="t-body-m max-w-[440px] text-text-secondary">Thank you for registering with BECCI. Proceed to complete your profile.</p>
        </header>

        <section aria-label="Your references" className="rounded-ds-lg border border-border-default bg-bg-surface">
          <dl className="divide-y divide-border-default">
            {rows.map(([k, v]) => (
              <div key={k} className="flex flex-col gap-0.5 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                <dt className="t-body-s text-text-secondary">{k}</dt>
                <dd className="t-label-m break-all text-text-primary sm:text-right" data-ref={k === "Registration ID" ? "reg" : "role"}>{v}</dd>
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
            <h2 id="next-h" className="t-h4 text-text-primary">Next: complete your profile</h2>
            <p className="t-body-s max-w-[420px] text-text-secondary">Questions for your profession, then your social media and website links. You can save and continue later at any point.</p>
          </div>
          <ButtonLink href={profileHref(role)} icon="arrow-right" className="w-full sm:w-auto" data-complete-profile>Complete your profile</ButtonLink>
          <Link href="/dashboard" className="t-label-m w-fit text-text-accent underline-offset-4 hover:underline">Go to dashboard</Link>
        </section>
      </main>
    </div>
  );
}
