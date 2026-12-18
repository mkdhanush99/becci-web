"use client";
// "Finish KYC & KYB": one card with a KYC | KYB segmented toggle. KYC = Aadhaar via DigiLocker (gives the verified
// tick); KYB = Udyam lookup with the issuing register, or any registration a BECCI officer has verified.
import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Alert, Button, Card, Icon, StatusPill, TextField, cx } from "@/design/ui";
import { Checkbox } from "@/design/interactive";
import { VerifiedTick } from "@/design/VerifiedTick";
import { startMemberKyc, verifyKybUdyam, type KybState } from "./actions";
import type { KycStatus } from "@/lib/kyc";

const DL_ERROR: Record<string, string> = {
  consent: "Tick the consent box to continue to DigiLocker.",
  limit: "DigiLocker has been tried too many times. Try again later.",
  start: "DigiLocker could not be opened right now. Try again in a few minutes.",
  config: "DigiLocker is not available yet. You can verify later.",
  fetch: "We could not get your details from DigiLocker (it may have been cancelled). Try again.",
  missing: "Your DigiLocker session expired. Try again.",
};
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");

function Submit({ idle, busy, icon }: { idle: string; busy: string; icon?: "arrow-right" | "search" }) {
  const { pending } = useFormStatus();
  return <Button type="submit" variant="primary" icon={pending ? undefined : icon} loading={pending} disabled={pending}>{pending ? busy : idle}</Button>;
}

export function KycKybCard({ name, back, status, dl, justVerified }: { name: string; back: "/profile" | "/verification"; status: KycStatus; dl?: string; justVerified?: boolean }) {
  const [tab, setTab] = useState<"kyc" | "kyb">(status.kyc && !status.kyb && !justVerified ? "kyb" : "kyc");
  const [kyb, act] = useActionState<KybState, FormData>(verifyKybUdyam, { status: "idle", message: "" });
  const kybDone = status.kyb || kyb.status === "verified";
  const done = Number(status.kyc) + Number(kybDone);
  const dlError = dl ? DL_ERROR[dl] : null;
  const tabs = [
    { key: "kyc" as const, label: "Identity", sub: "You", ok: status.kyc },
    { key: "kyb" as const, label: "Business", sub: "Your business", ok: kybDone },
  ];

  return (
    <Card as="section" id="kyc" aria-labelledby="kyc-h" data-kyc-card data-kyc={status.kyc ? "done" : "todo"} data-kyb={kybDone ? "done" : "todo"} className="flex scroll-mt-24 flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="kyc-h" className="t-h3">{done === 2 ? "Identity and business verified" : "Verify your identity and business"}</h2>
          <p className="t-body-s text-text-secondary">Verify who you are and your business. Verifying your identity adds a verified tick next to your name on your profile and Passport.</p>
        </div>
        <StatusPill tone={done === 2 ? "success" : done ? "info" : "neutral"}>{done} of 2 done</StatusPill>
      </div>

      <div className="flex items-center gap-3 rounded-ds-md border border-border-subtle bg-bg-subtle px-4 py-3" data-kyc-benefit>
        <span className="t-body-s min-w-0 flex-1 text-text-secondary">{status.kyc ? "Your name shows with the verified tick:" : "After you verify, your name shows like this:"}</span>
        <span className="flex min-w-0 items-center gap-1.5 font-semibold text-text-primary"><span className="truncate">{name}</span><VerifiedTick size={18} className={status.kyc ? undefined : "opacity-60"} /></span>
      </div>

      <div className="flex gap-1 rounded-full bg-bg-muted p-1" role="tablist" aria-label="Verification type">
        {tabs.map((t) => (
          <button key={t.key} id={`kyc-tab-${t.key}`} type="button" role="tab" aria-selected={tab === t.key} aria-controls={`kyc-panel-${t.key}`} data-kyc-tab={t.key} onClick={() => setTab(t.key)}
            className={cx("ds-motion t-label-m flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-3", tab === t.key ? "bg-bg-surface text-action-primary shadow-sm" : "text-text-secondary hover:text-text-primary")}>
            <span>{t.label}</span><span className="hidden font-normal text-text-secondary sm:inline">· {t.sub}</span>
            {t.ok ? <Icon name="check-circle" size={16} className="text-status-success" label="done" /> : <span className="size-2 rounded-full bg-text-tertiary/50" aria-hidden />}
          </button>
        ))}
      </div>

      {tab === "kyc" && (
        <div id="kyc-panel-kyc" role="tabpanel" aria-labelledby="kyc-tab-kyc" className="flex flex-col gap-4" data-kyc-panel="kyc">
          {justVerified && status.kyc && <Alert tone="success" title="Identity verified">Your verified tick now shows on your profile and Passport.</Alert>}
          {status.kyc ? (
            <p className="t-body-m flex items-center gap-2 text-text-primary"><Icon name="check-circle" size={20} className="text-status-success" />Identity verified with DigiLocker{status.kycAt ? ` on ${fmt(status.kycAt)}` : ""}.</p>
          ) : (
            <form action={startMemberKyc} className="flex flex-col gap-4">
              {dlError && <Alert tone="warning" title="DigiLocker">{dlError}</Alert>}
              <input type="hidden" name="back" value={back} />
              <ol className="t-body-s flex list-decimal flex-col gap-1 pl-5 text-text-secondary">
                <li>Sign in to DigiLocker with your Aadhaar-linked mobile.</li>
                <li>Allow BECCI to read your name, date of birth, gender and address.</li>
                <li>You come back here with the verified tick.</li>
              </ol>
              <p className="t-caption text-text-secondary">BECCI never stores your Aadhaar number, photo or documents. Details already on your registration are not changed.</p>
              <Checkbox name="dlConsent" required label="I agree to share these details from DigiLocker with BECCI." />
              <div className="flex flex-wrap"><Submit idle="Verify with DigiLocker" busy="Opening DigiLocker…" icon="arrow-right" /></div>
            </form>
          )}
        </div>
      )}

      {tab === "kyb" && (
        <div id="kyc-panel-kyb" role="tabpanel" aria-labelledby="kyc-tab-kyb" className="flex flex-col gap-4" data-kyc-panel="kyb">
          {kybDone ? (
            <div className="flex flex-col gap-2" data-kyb-result="verified">
              <p className="t-body-m flex items-center gap-2 text-text-primary"><Icon name="check-circle" size={20} className="text-status-success" />
                {kyb.status === "verified" || status.kybVia === "udyam" ? "Business verified with the Udyam register" : "Business registration verified by a BECCI officer"}{status.kybAt && kyb.status !== "verified" ? ` on ${fmt(status.kybAt)}` : ""}.
              </p>
              {(kyb.name || status.kybName || kyb.number || status.kybNumber) && (
                <p className="t-body-s text-text-secondary">{[kyb.name || status.kybName, kyb.number || status.kybNumber].filter(Boolean).join(" · ")}</p>
              )}
            </div>
          ) : (
            <form action={act} className="flex flex-col gap-4">
              {kyb.status === "error" && <Alert tone="warning" title="Udyam not verified">{kyb.message}</Alert>}
              <p className="t-body-s text-text-secondary">Enter your Udyam Registration Number. We check it with the Udyam register and show the enterprise it belongs to.</p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <TextField id="kyb-udyam" name="udyam" label="Udyam Registration Number" hint="For example UDYAM-TS-02-0012345" maxLength={40} autoCapitalize="characters" autoComplete="off" required className="flex-1" />
                <div className="sm:mt-7"><Submit idle="Verify Udyam" busy="Checking…" icon="search" /></div>
              </div>
              <p className="t-body-s text-text-secondary">No Udyam? {back === "/profile"
                ? <Link href="/verification" className="font-medium text-text-accent hover:underline">Ask a BECCI officer to verify your GSTIN or CIN</Link>
                : <>Ask a BECCI officer to verify your GSTIN or CIN in your business list below.</>}</p>
            </form>
          )}
        </div>
      )}
    </Card>
  );
}
