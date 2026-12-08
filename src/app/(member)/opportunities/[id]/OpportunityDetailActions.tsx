"use client";
// Detail actions: eligibility check, apply (tracked redirect), save, share, and — after the member has gone to the
// official portal — their own confirmation that they submitted, and the outcome. Opening the portal is never
// treated as an application.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Icon, StatusPill, TextField, cx } from "@/design/ui";
import { Toast } from "@/design/interactive";
import { applyHref, isSchemeOpp, newEventId, trackScheme, useDetailEvent } from "@/lib/scheme-track-client";
import { confirmSchemeSubmitted, markOpportunityOpened, reportSchemeOutcome, toggleSavedOpportunity } from "../actions";

type App = { stage: string; reference: string; submittedSource: string; outcomeSource: string } | null;
const VERDICT = {
  strong: { title: "You look eligible", tone: "success" as const, text: "Your profile meets the conditions BECCI can check. The department makes the final decision." },
  possible: { title: "Possibly eligible", tone: "info" as const, text: "Some conditions could not be checked from your profile. Read what is needed below." },
  not_eligible: { title: "Probably not eligible", tone: "warning" as const, text: "One or more conditions do not match your profile." },
};
const POST_SUBMIT = ["submitted", "under_review", "approved", "rejected"];

export function OpportunityDetailActions({ id, title, link, initialSaved, source, match, reasons, missing, app, stacked }: {
  id: string; title: string; link: string; initialSaved: boolean; source: string; stacked?: boolean;
  match: "strong" | "possible" | "not_eligible" | null; reasons: string[]; missing: string[]; app: App;
}) {
  const router = useRouter();
  const scheme = isSchemeOpp(id);
  useDetailEvent(id, source);
  const [saved, setSaved] = useState(initialSaved);
  const [toast, setToast] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [eventId, setEventId] = useState(newEventId);
  const [opened, setOpened] = useState(app ? ["apply_clicked", "redirected"].includes(app.stage) : false);
  const [ref, setRef] = useState(app?.reference ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const submitted = !!app && POST_SUBMIT.includes(app.stage);

  const check = () => {
    if (!checked) trackScheme({ schemeId: id, type: "eligibility", source: "detail" });
    setChecked(true);
  };
  const share = async () => {
    const url = `${location.origin}/opportunities/${encodeURIComponent(id)}?src=share`;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); setToast("Link copied"); }
      trackScheme({ schemeId: id, type: "share", source: "detail" });
    } catch { /* cancelled */ }
  };

  return (
    <div className="flex flex-col gap-5">
      {scheme && match && (
        <div data-eligibility-checker className={cx("flex flex-col gap-3", stacked && "order-2")}>
          {!checked ? (
            <Button type="button" variant="secondary" icon="check-circle" onClick={check} className={stacked ? "w-full" : "self-start"}>Check my eligibility</Button>
          ) : (
            <div role="status" data-eligibility-result={match} className={cx("flex flex-col gap-2 rounded-ds-lg border p-4",
              match === "strong" ? "border-status-success/30 bg-status-success-bg" : match === "possible" ? "border-border-default bg-bg-subtle" : "border-status-warning/30 bg-status-warning-bg")}>
              <p className="t-label-m flex items-center gap-2 text-text-primary"><StatusPill tone={VERDICT[match].tone}>{VERDICT[match].title}</StatusPill></p>
              <p className="t-body-s text-text-secondary">{VERDICT[match].text}</p>
              {reasons.length > 0 && <ul className="t-body-s list-disc space-y-1 pl-5 text-text-primary">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
              {missing.length > 0 && <p className="t-caption text-text-secondary">Still needed: {missing.join(", ")}</p>}
            </div>
          )}
        </div>
      )}

      <div className={cx("flex gap-3", stacked ? "order-1 flex-col" : "flex-wrap items-center")}>
        <a href={applyHref(id, link, source, eventId)} target="_blank" rel="noreferrer" data-apply
          onClick={() => {
            trackScheme({ schemeId: id, type: "apply_click", source: "detail", eventId });
            setTimeout(() => setEventId(newEventId()), 0);
            setOpened(true);
            start(async () => { await markOpportunityOpened(id, title); });
          }}
          className="btn-ds ds-motion t-label-m inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-action-primary px-6 py-3 text-text-on-inverse hover:bg-action-primary-hover">
          Apply on official portal<Icon name="link" size={18} /><span className="sr-only">(opens in a new tab)</span>
        </a>
        <Button type="button" variant="secondary" iconLeft={saved ? "check" : "star"} disabled={pending} onClick={() => start(async () => {
          const r = await toggleSavedOpportunity(id, title);
          if ("saved" in r) setSaved(!!r.saved);
          setToast(r && "saved" in r && r.saved ? "Saved to your opportunities" : "Removed from saved");
          router.refresh();
        })}>
          {saved ? "Saved" : "Save opportunity"}
        </Button>
        {scheme && <Button type="button" variant="ghost" iconLeft="share" onClick={share} data-share>Share</Button>}
      </div>

      {scheme && (opened || app) && (
        <section data-application-status className={cx(stacked && "order-3", "flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-subtle p-4")}>
          {!submitted ? (
            <>
              <div>
                <h3 className="t-label-m text-text-primary">Did you submit an application?</h3>
                <p className="t-body-s text-text-secondary">Opening the official portal is not an application. Tell us only once you have submitted it there.</p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <TextField id="appRef" required={false} label="Application reference (optional)" value={ref} maxLength={60} onChange={(e) => setRef(e.target.value)} className="flex-1" />
                <Button type="button" disabled={pending} className="sm:mb-7" onClick={() => start(async () => {
                  const r = await confirmSchemeSubmitted(id, ref);
                  if ("error" in r && r.error) setErr(r.error); else { setErr(null); setToast("Recorded: you submitted an application"); router.refresh(); }
                })}>I submitted my application</Button>
              </div>
            </>
          ) : (
            <>
              <p className="t-label-m flex flex-wrap items-center gap-2 text-text-primary">
                <Icon name="check-circle" size={18} />
                {app!.stage === "approved" ? "Approved" : app!.stage === "rejected" ? "Not approved" : app!.stage === "under_review" ? "Under review" : "Application submitted"}
                <span className="t-caption text-text-secondary">
                  {app!.stage === "approved" || app!.stage === "rejected" ? (app!.outcomeSource === "admin" ? "· confirmed by BECCI" : "· reported by you") : app!.submittedSource === "admin" ? "· confirmed by BECCI" : "· confirmed by you"}
                  {app!.reference ? ` · ref ${app!.reference}` : ""}
                </span>
              </p>
              {app!.stage !== "approved" && app!.stage !== "rejected" && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="t-body-s text-text-secondary">Heard back?</span>
                  <Button type="button" variant="secondary" disabled={pending} onClick={() => start(async () => { const r = await reportSchemeOutcome(id, "approved"); if ("error" in r && r.error) setErr(r.error); else router.refresh(); })}>It was approved</Button>
                  <Button type="button" variant="secondary" disabled={pending} onClick={() => start(async () => { const r = await reportSchemeOutcome(id, "rejected"); if ("error" in r && r.error) setErr(r.error); else router.refresh(); })}>It was not approved</Button>
                </div>
              )}
            </>
          )}
          {err && <p className="t-caption text-status-error">{err}</p>}
        </section>
      )}
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
