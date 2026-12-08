// A4 Registration completed → "Your Digital Passport is being prepared", then the Passport with what to add next.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ButtonLink, Progress, StatusPill } from "@/design/ui";
import { FlowTopBar } from "@/design/flow";
import { MiniPassport } from "@/design/passport/PassportDocument";
import { registrationId } from "@/lib/bdp";
import { getPassportHub } from "@/lib/passport";
import { loadJourney } from "@/lib/journey";
import { currentRegistration } from "../actions";
import { Preparing } from "./Preparing";

export const metadata: Metadata = { title: "Your Digital Passport" };

export default async function Complete() {
  const r = await currentRegistration();
  if (!r) redirect("/sign-in");
  const rid = registrationId(r.member.tempNo, r.reg.state ?? "", r.member.submittedAt ?? r.member.createdAt);
  const [hub, j] = await Promise.all([getPassportHub(), loadJourney(r.member)]);
  const next = j.steps.find((s) => s.n >= 4 && !s.done && s.href);
  return (
    <div className="bdp bdp-flow min-h-screen">
      <FlowTopBar phase={3} mobileTitle="Your Passport" showSave={false} />
      <main className="mx-auto flex w-full max-w-[880px] flex-col gap-8 px-4 py-10 md:py-14">
        <Preparing steps={[`Registration ID ${rid} issued`, "Mobile number confirmed", "Passport link and QR code created", "Membership application sent to BECCI"]}>
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 md:grid-cols-[minmax(0,1fr)_340px]">
            <div className="flex flex-col gap-5 rounded-ds-lg border border-border-default bg-bg-surface p-6">
              <div className="flex flex-wrap gap-2"><StatusPill tone="success">Passport created</StatusPill><StatusPill tone="warning">Membership under review</StatusPill></div>
              <div className="flex flex-col gap-2">
                <p className="t-overline text-text-tertiary">Passport completion</p>
                <p className="t-display-m text-text-primary" data-completion>{j.completion}%</p>
                <Progress bare label="Passport completion" value={j.completion} />
              </div>
              <p className="t-body-m text-text-secondary">Your membership application{r.member.appRef ? ` ${r.member.appRef}` : ""} is with BECCI. Add your profession and details next — a complete Passport helps the review.</p>
              <ol className="flex flex-col gap-1.5" aria-label="Your Passport steps">
                {j.steps.map((s) => (
                  <li key={s.key} className="t-body-s flex items-center gap-2 text-text-primary">
                    <span className={s.done ? "text-status-success" : "text-text-tertiary"} aria-hidden>{s.done ? "✓" : s.n}</span>
                    <span className={s.done ? "" : "text-text-secondary"}>{s.title}</span>
                  </li>
                ))}
              </ol>
              <div className="flex flex-col gap-3 sm:flex-row">
                <ButtonLink href={next?.href ?? "/onboarding/profession"} icon="arrow-right" className="!whitespace-normal text-center">{next ? `Continue: ${next.title}` : "Choose your profession"}</ButtonLink>
                <ButtonLink href="/passport" variant="secondary">Open my Passport</ButtonLink>
              </div>
            </div>
            <div className="flex flex-col gap-2"><p className="t-label-m text-text-secondary">Preview · public view</p><MiniPassport view={hub.view} /></div>
          </div>
        </Preparing>
      </main>
    </div>
  );
}
