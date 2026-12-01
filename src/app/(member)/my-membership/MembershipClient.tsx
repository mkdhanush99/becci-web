"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, ButtonLink, Card, PageHeader, StatusPill, TextField, type Tone } from "@/design/ui";
import { Toast } from "@/design/interactive";
import type { PaymentRecord, RenewalReqData } from "@/lib/membership";
import { requestMembershipRenewal, selectMembershipCategory } from "./actions";

export function MembershipClient({
  member,
  categories,
  payments,
  renewals,
  docs,
}: {
  member: {
    name: string;
    status: string;
    statusLabel: string;
    statusTone: Tone;
    statusNote: string;
    registrationId: string;
    appRef: string;
    memberIdLabel: string;
    hasMemberNo: boolean;
    categoryId: number | null;
    categoryName: string;
    categoryFee: number;
    validUntil: string;
    communityName: string;
  };
  categories: { id: number; name: string; fee: number; features: string[] }[];
  payments: PaymentRecord[];
  renewals: RenewalReqData[];
  docs: { id: string; kind: string; label: string; status: string }[];
}) {
  const router = useRouter();
  const [renewNote, setRenewNote] = useState("");
  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const canSelectCategory = ["APPROVED", "ACTIVE", "EXPIRED"].includes(member.status);
  const canRenew = ["ACTIVE", "EXPIRED"].includes(member.status);
  const hasOpenRenewal = renewals.some((r) => r.status === "OPEN");

  const chooseCategory = (id: number) => start(async () => {
    setErr("");
    const res = await selectMembershipCategory(id);
    if ("error" in res && res.error) { setErr(res.error); return; }
    setToast("Membership category updated");
    router.refresh();
  });

  const submitRenewal = () => start(async () => {
    setErr("");
    const res = await requestMembershipRenewal(renewNote);
    if ("error" in res && res.error) { setErr(res.error); return; }
    setRenewNote("");
    setToast("Renewal request submitted");
    router.refresh();
  });

  return (
    <main className="flex w-full min-w-0 max-w-[1160px] flex-col gap-6 overflow-x-hidden px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        overline="BECCI Membership"
        title="Membership & Certificate"
        lead="Track your application status, select your membership tier, manage renewals, and view secretariat payment records."
        actions={
          member.status === "ACTIVE" ? (
            <ButtonLink href="/my-membership/certificate" variant="primary">View Membership Certificate</ButtonLink>
          ) : undefined
        }
      />

      {err && <Alert tone="error" title="Could not update membership">{err}</Alert>}
      {member.statusNote && (
        <Alert tone={member.status === "CLARIFICATION" || member.status === "DOCS_REQUIRED" ? "warning" : "info"} title="Secretariat note">
          {member.statusNote}
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="t-h4 text-text-primary">Membership Status</h2>
            <StatusPill tone={member.statusTone}>{member.statusLabel}</StatusPill>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-text-secondary">Member</dt>
            <dd className="font-medium text-text-primary">{member.name}</dd>
            <dt className="text-text-secondary">Membership ID</dt>
            <dd className="font-mono text-text-primary">{member.memberIdLabel}</dd>
            <dt className="text-text-secondary">Registration ID</dt>
            <dd className="font-mono text-text-primary">{member.registrationId}</dd>
            {member.appRef && (
              <>
                <dt className="text-text-secondary">Application Ref</dt>
                <dd className="font-mono text-text-primary">{member.appRef}</dd>
              </>
            )}
            <dt className="text-text-secondary">Current Tier</dt>
            <dd className="text-text-primary">{member.categoryName ? `${member.categoryName} (₹${member.categoryFee.toLocaleString("en-IN")}/yr)` : "Not selected"}</dd>
            <dt className="text-text-secondary">Valid Until</dt>
            <dd className="text-text-primary">{member.validUntil || "Assigned upon activation"}</dd>
          </dl>
        </Card>

        <Card className="flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="t-h4 text-text-primary">Renewal &amp; Documents</h2>
            <ButtonLink href="/verification" variant="ghost">Documents ({docs.length})</ButtonLink>
          </div>
          {canRenew ? (
            hasOpenRenewal ? (
              <Alert tone="info" title="Renewal request pending">Your renewal request is under review by the BECCI secretariat.</Alert>
            ) : (
              <div className="flex flex-col gap-2">
                <TextField
                  id="ren-note"
                  label="Renewal note (optional)"
                  placeholder="Reference or note for secretariat"
                  value={renewNote}
                  onChange={(e) => setRenewNote(e.target.value)}
                />
                <Button type="button" variant="secondary" disabled={pending} onClick={submitRenewal}>
                  Request membership renewal
                </Button>
              </div>
            )
          ) : (
            <p className="t-body-s text-text-secondary">
              Renewal requests become available once your membership is active.
            </p>
          )}
          {docs.length > 0 && (
            <ul className="divide-y divide-border-default text-sm">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center justify-between py-2">
                  <span className="text-text-primary">{d.label || d.kind}</span>
                  <StatusPill tone={d.status === "VERIFIED" ? "success" : d.status === "REJECTED" ? "error" : "warning"}>
                    {d.status}
                  </StatusPill>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="t-h4 text-text-primary">Membership Categories</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {categories.map((c) => {
            const selected = member.categoryId === c.id;
            return (
              <Card key={c.id} className="flex flex-col justify-between gap-3 p-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="t-h4 text-text-primary">{c.name}</h3>
                    {selected && <StatusPill tone="success">Selected</StatusPill>}
                  </div>
                  <p className="t-h3 text-text-primary">₹{c.fee.toLocaleString("en-IN")} <span className="t-caption text-text-secondary">/ year</span></p>
                  {c.features.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {c.features.map((f) => <StatusPill key={f} tone="neutral">{f}</StatusPill>)}
                    </div>
                  )}
                </div>
                <Button
                  type="button"
                  variant={selected ? "secondary" : "primary"}
                  disabled={pending || !canSelectCategory || selected}
                  onClick={() => chooseCategory(c.id)}
                >
                  {selected ? "Current tier" : canSelectCategory ? "Select tier" : "Available after approval"}
                </Button>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="t-h4 text-text-primary">Payment History</h2>
        <Card className="p-5">
          {payments.length === 0 ? (
            <p className="t-body-s text-text-secondary">
              No secretariat-recorded payment entries yet. Online payment gateway integration is pending; offline/secretariat-verified payments appear here.
            </p>
          ) : (
            <ul className="divide-y divide-border-default text-sm">
              {payments.map((p, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="font-medium text-text-primary">₹{p.amount.toLocaleString("en-IN")}</span>
                    <span className="text-text-secondary"> · {p.mode}{p.reference ? ` · Ref: ${p.reference}` : ""}</span>
                    {p.note && <p className="t-caption text-text-secondary">{p.note}</p>}
                  </div>
                  <span className="t-caption text-text-secondary">{new Date(p.recordedAt).toLocaleDateString("en-IN")}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
