// Passport journey panels (server-rendered): the membership call-to-action and the six-step completion checklist.
// Every value comes from loadJourney(), which reads saved records only.
import Link from "next/link";
import { ButtonLink, Icon, Progress, StatusPill, cx } from "./ui";
import type { JourneyStep, MembershipState } from "@/lib/journey";

export function MembershipBanner({ state, appRef, applied, statusNote }: { state: MembershipState; appRef: string | null; applied?: boolean; statusNote?: string | null }) {
  if (state === "active") return null;
  const c = applied && state === "pending"
    ? { tone: "success" as const, pill: "Application submitted", title: "Your membership application has been submitted", body: `Reference ${appRef ?? "—"}. BECCI will review it and you will be notified by SMS and email. Keep completing your Passport while you wait.`, href: null, cta: "" }
    : state === "not_applied"
      ? { tone: "neutral" as const, pill: "Membership not applied", title: "Your Passport is ready — now apply for BECCI membership", body: "Registration created your Digital Passport. Membership is a separate application reviewed by BECCI. It unlocks invoicing, the member directory and member services.", href: "/apply", cta: "Apply for membership" }
      : state === "pending"
        ? { tone: "warning" as const, pill: "Under review", title: "Your membership application is with BECCI", body: `Reference ${appRef ?? "—"}. Nothing to do right now — a complete Passport helps the review.`, href: "/apply", cta: "View application" }
        : state === "action"
          ? { tone: "error" as const, pill: "Action needed", title: "BECCI needs more from your application", body: statusNote || "Update your application and resubmit it.", href: "/app", cta: "Update application" }
          : state === "approved"
            ? { tone: "info" as const, pill: "Approved", title: "Membership approved — choose your category", body: "Choose a membership category to activate your membership.", href: "/app", cta: "Choose a category" }
            : { tone: "neutral" as const, pill: "Membership closed", title: "Your membership is not active", body: "Contact the BECCI membership desk for the next step.", href: "/support", cta: "Contact support" };
  return (
    <section data-membership-banner={state} className={cx("flex flex-col gap-4 rounded-ds-lg border p-5 md:flex-row md:items-center md:justify-between md:p-6", state === "not_applied" ? "border-signature-gold/60 bg-bg-surface" : "border-border-default bg-bg-surface")}>
      <div className="flex max-w-[640px] flex-col gap-2">
        <span className="self-start"><StatusPill tone={c.tone}>{c.pill}</StatusPill></span>
        <h2 className="t-h3 text-text-primary">{c.title}</h2>
        <p className="t-body-m text-text-secondary">{c.body}</p>
      </div>
      {c.href && <ButtonLink href={c.href} variant={state === "not_applied" || state === "action" ? "primary" : "secondary"} icon="arrow-right" className="shrink-0">{c.cta}</ButtonLink>}
    </section>
  );
}

export function JourneyCard({ completion, steps, next, remaining, primary = true }: { completion: number; steps: JourneyStep[]; next: JourneyStep | null; remaining: { key: string; title: string; href: string | null }[]; primary?: boolean }) {
  const done = steps.filter((s) => s.done).length;
  return (
    <section aria-labelledby="journey-h" data-journey className="flex flex-col gap-5 rounded-ds-lg border border-border-default bg-bg-surface p-5 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="t-overline text-text-tertiary">Passport completion</p>
          <h2 id="journey-h" className="t-h3 text-text-primary"><span data-completion>{completion}%</span> complete · {done} of {steps.length} steps</h2>
        </div>
        {next?.href && <ButtonLink href={next.href} variant={primary ? "primary" : "secondary"} icon="arrow-right" className="w-full !whitespace-normal text-center sm:w-auto">Continue: {next.title}</ButtonLink>}
      </div>
      <Progress bare label="Passport completion" value={completion} />
      <ol className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((s) => {
          const tile = cx("flex h-full min-h-[72px] items-start gap-3 rounded-ds-md border p-3", s.done ? "border-border-default" : next?.key === s.key ? "border-action-primary" : "border-dashed border-border-strong");
          const body = (
            <>
              <span className={cx("t-label-s mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full", s.done ? "bg-status-success text-text-on-inverse" : "border border-border-strong text-text-tertiary")}>{s.done ? <Icon name="check" size={14} /> : s.n}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="t-body-s-strong text-text-primary">{s.title}</span>
                <span className="t-caption truncate text-text-secondary">{s.sub}</span>
                {s.href && <span className="t-label-s mt-1 text-text-accent">{s.done ? (s.key === "verify" ? "View" : "Edit") : s.cta}</span>}
              </span>
              {s.href && <Icon name="arrow-right" size={16} className="mt-1 shrink-0 text-text-tertiary" />}
            </>
          );
          return (
            <li key={s.key} data-step={s.key} data-done={s.done || undefined}>
              {s.href ? <Link href={s.href} className={cx(tile, "lift bg-bg-surface hover:bg-bg-subtle")}>{body}</Link> : <div className={tile}>{body}</div>}
            </li>
          );
        })}
      </ol>
      {remaining.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-border-default pt-4">
          <p className="t-label-m text-text-secondary">Raise your score</p>
          <ul className="flex flex-wrap gap-2">
            {remaining.map((r) => r.href && (
              <li key={r.key}><Link href={r.href} className="lift t-label-s flex min-h-11 items-center gap-1.5 rounded-full border border-border-default px-4 text-text-primary hover:bg-bg-muted"><Icon name="plus" size={14} />{r.title}</Link></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
