"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, EmptyState, KpiRow, PageHeader, SelectField, StatusPill, TextField, inputClass, cx } from "@/design/ui";
import { Dialog, Tabs, Toast } from "@/design/interactive";
import { REF_STAGES, REF_STATUS, inr, nextStatuses, stageIndex } from "@/lib/referrals";
import { advanceReferralStatus, createReferral, saveReferralNote } from "./actions";

export type RefTab = "received" | "given" | "growth";

type RefRow = {
  id: number; peerName: string; peerBiz: string; prospect: string; prospectContact: string; details: string;
  status: string; estValue: number; confirmedValue: number; orders: number; rating: number; verified: boolean;
  createdAt: string; updatedAt: string; privateNote: string; followUpDate: string;
};

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

function LifecycleBar({ status }: { status: string }) {
  const idx = stageIndex(status);
  return (
    <div className="flex flex-col gap-1.5 pt-1">
      <div className="flex items-center gap-1" aria-label={`Stage: ${REF_STATUS[status] ?? status}`}>
        {REF_STAGES.map((st, i) => (
          <span key={st.key} title={st.label}
            className={cx("h-1.5 flex-1 rounded-full", i <= idx ? (status === "NOT_CONVERTED" && i === idx ? "bg-status-error" : "bg-action-primary") : "bg-border-subtle")} />
        ))}
      </div>
      <div className="flex justify-between t-caption text-text-tertiary">
        <span>Submitted</span>
        <span>Discussion</span>
        <span>{status === "NOT_CONVERTED" ? "Not converted" : "Won / Closed"}</span>
      </div>
    </div>
  );
}

export function ReferralsClient({
  initialTab, received, given, peers, funnel, chapters, leaderboard,
}: {
  initialTab: RefTab; received: RefRow[]; given: RefRow[]; peers: { id: string; label: string }[];
  funnel: { key: string; label: string; count: number }[];
  chapters: { chapter: string; count: number; won: number; verifiedValue: number }[];
  leaderboard: { name: string; business: string; value: number; orders: number; count: number }[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<RefTab>(initialTab);

  // Give Referral Dialog
  const [giveOpen, setGiveOpen] = useState(false);

  // "?new=1" (dashboard quick actions, the Create menu) opens the form straight away, once.
  useEffect(() => {
    const u = new URL(window.location.href);
    if (u.searchParams.get("new") !== "1") return;
    u.searchParams.delete("new");
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    if (peers.length > 0) setGiveOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [toId, setToId] = useState("");
  const [prospect, setProspect] = useState("");
  const [contact, setContact] = useState("");
  const [est, setEst] = useState("");
  const [details, setDetails] = useState("");

  // Advance Status Dialog
  const [advFor, setAdvFor] = useState<RefRow | null>(null);
  const [nextSt, setNextSt] = useState("");
  const [advEst, setAdvEst] = useState("");
  const [advConf, setAdvConf] = useState("");
  const [advOrders, setAdvOrders] = useState("");
  const [advRating, setAdvRating] = useState("");
  const [advFeedback, setAdvFeedback] = useState("");

  // Private Note & Reminder Dialog
  const [noteFor, setNoteFor] = useState<RefRow | null>(null);
  const [noteText, setNoteText] = useState("");
  const [noteDate, setNoteDate] = useState("");

  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const totalGiven = given.length;
  const totalReceived = received.length;
  const wonCount = [...given, ...received].filter((r) => r.status === "WON" || r.confirmedValue > 0).length;
  // Same definition as the Dashboard: verified closed business on referrals you gave and received.
  const verifiedVal = [...given, ...received].filter((r) => r.verified).reduce((a, r) => a + r.confirmedValue, 0);
  const claimedVal = [...given, ...received].reduce((a, r) => a + r.confirmedValue, 0);
  const convRate = totalGiven + totalReceived ? Math.round((wonCount / (totalGiven + totalReceived)) * 100) : 0;

  const submitNew = () => start(async () => {
    setErr("");
    const r = await createReferral({ toId, prospect, prospectContact: contact, details, estValue: Number(est) || 0 });
    if ("error" in r && r.error) { setErr(r.error); return; }
    setGiveOpen(false); setToId(""); setProspect(""); setContact(""); setEst(""); setDetails("");
    setToast("Referral submitted");
    setTab("given");
    router.refresh();
  });

  const submitAdvance = () => advFor && start(async () => {
    setErr("");
    const r = await advanceReferralStatus(advFor.id, {
      status: nextSt,
      estValue: advEst ? Number(advEst) : undefined,
      confirmedValue: advConf ? Number(advConf) : undefined,
      orders: advOrders ? Number(advOrders) : undefined,
      rating: advRating ? Number(advRating) : undefined,
      feedback: advFeedback,
    });
    if ("error" in r && r.error) { setErr(r.error); return; }
    setAdvFor(null);
    setToast("Referral status updated");
    router.refresh();
  });

  const submitNote = () => noteFor && start(async () => {
    setErr("");
    const r = await saveReferralNote(noteFor.id, { note: noteText, followUpDate: noteDate });
    if ("error" in r && r.error) { setErr(r.error); return; }
    setNoteFor(null);
    setToast("Private note & reminder saved");
    router.refresh();
  });

  const renderCard = (r: RefRow, dir: "received" | "given") => {
    const nexts = dir === "received" ? nextStatuses(r.status) : [];
    return (
      <Card key={r.id} className="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone={r.status === "WON" ? "success" : r.status === "NOT_CONVERTED" ? "error" : "info"}>
            {REF_STATUS[r.status] ?? r.status}
          </StatusPill>
          {r.verified && <StatusPill tone="success">BECCI verified</StatusPill>}
          <span className="t-caption ml-auto text-text-tertiary">Updated {fmtDate(r.updatedAt)}</span>
        </div>

        <div>
          <h3 className="t-h4 text-text-primary">{r.prospect}</h3>
          <p className="t-caption text-text-secondary">
            {dir === "received" ? `From ${r.peerName}` : `To ${r.peerName}`}{r.peerBiz ? ` (${r.peerBiz})` : ""}
          </p>
        </div>

        <p className="t-body-s text-text-secondary">{r.details}</p>
        {r.prospectContact && <p className="t-caption text-text-primary">Prospect contact: {r.prospectContact}</p>}

        {(r.estValue > 0 || r.confirmedValue > 0 || r.orders > 0) && (
          <p className="t-label-s text-text-accent">
            {[r.estValue > 0 && `Est. ${inr(r.estValue)}`, r.confirmedValue > 0 && `Closed ${inr(r.confirmedValue)}`, r.orders > 0 && `${r.orders} order${r.orders === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
          </p>
        )}

        <LifecycleBar status={r.status} />

        {(r.privateNote || r.followUpDate) && (
          <div className="rounded-ds-md bg-bg-subtle px-3 py-2 text-xs text-text-secondary">
            <span className="font-medium text-text-primary">Private note:</span> {r.privateNote || "—"}
            {r.followUpDate && ` · Follow up: ${r.followUpDate}`}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
          {nexts.length > 0 && (
            <Button type="button" variant="secondary" onClick={() => {
              setAdvFor(r); setNextSt(nexts[0]); setAdvEst(r.estValue ? String(r.estValue) : "");
              setAdvConf(r.confirmedValue ? String(r.confirmedValue) : ""); setAdvOrders(r.orders ? String(r.orders) : "");
              setAdvRating(""); setAdvFeedback(""); setErr("");
            }}>
              Update stage
            </Button>
          )}
          <button type="button" onClick={() => { setNoteFor(r); setNoteText(r.privateNote); setNoteDate(r.followUpDate); setErr(""); }}
            className="t-label-m text-text-accent hover:underline">
            {r.privateNote || r.followUpDate ? "Edit private note" : "Add note / reminder"}
          </button>
        </div>
      </Card>
    );
  };

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <PageHeader
        title="Referrals & measurable outcomes"
        lead="Track every referral from submission to verified business closure."
        actions={<Button type="button" iconLeft="plus" onClick={() => { setGiveOpen(true); setErr(""); }} disabled={peers.length === 0}>Give a referral</Button>}
      />

      {/* KPI Strip */}
      <KpiRow items={[
        { label: "Given", value: totalGiven },
        { label: "Received", value: totalReceived },
        { label: "Converted", value: convRate, format: "percent" },
        { label: "Claimed business", value: claimedVal, format: "inr" },
        { label: "Verified business", value: verifiedVal, format: "inr" },
      ]} />

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "received", label: `Received (${received.length})` },
            { value: "given", label: `Given (${given.length})` },
            { value: "growth", label: "Growth & chapter summary" },
          ]}
        />
      </div>

      {err && <Alert tone="error" title="Could not update referral">{err}</Alert>}

      {tab === "received" && (
        received.length === 0 ? (
          <Card><EmptyState icon="award" title="No referrals received yet">Referrals sent to you by BECCI members will appear here.</EmptyState></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">{received.map((r) => renderCard(r, "received"))}</div>
        )
      )}

      {tab === "given" && (
        given.length === 0 ? (
          <Card>
            <EmptyState icon="award" title="No referrals given yet"
              action={<Button type="button" onClick={() => setGiveOpen(true)} disabled={peers.length === 0}>Give your first referral</Button>}>
              Introduce prospective customers from outside BECCI to fellow members.
            </EmptyState>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">{given.map((r) => renderCard(r, "given"))}</div>
        )
      )}

      {tab === "growth" && (
        <section className="grid gap-6 lg:grid-cols-2">
          <Card className="flex flex-col gap-4 p-5">
            <h2 className="t-h3 text-text-primary">Your referral lifecycle funnel</h2>
            <ul className="flex flex-col gap-2">
              {funnel.map((f) => (
                <li key={f.key} className="flex items-center justify-between border-b border-border-subtle py-2 last:border-0">
                  <span className="t-body-s text-text-primary">{f.label}</span>
                  <span className="t-label-m text-text-accent">{f.count}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="flex flex-col gap-4 p-5">
            <h2 className="t-h3 text-text-primary">Leaderboard (verified business)</h2>
            {leaderboard.length === 0 ? (
              <p className="t-body-s text-text-secondary">No admin-verified business closures yet.</p>
            ) : (
              <ol className="flex flex-col gap-2">
                {leaderboard.map((l, i) => (
                  <li key={`${l.name}-${i}`} className="flex items-center justify-between border-b border-border-subtle py-2 last:border-0">
                    <div>
                      <p className="t-body-s font-medium text-text-primary">{i + 1}. {l.name}</p>
                      {l.business && <p className="t-caption text-text-secondary">{l.business}</p>}
                    </div>
                    <span className="t-label-m text-text-accent">{inr(l.value)} · {l.count} won</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card className="flex flex-col gap-4 p-5 lg:col-span-2">
            <h2 className="t-h3 text-text-primary">District / chapter referral performance</h2>
            {chapters.length === 0 ? (
              <p className="t-body-s text-text-secondary">No referral activity recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-sm">
                  <thead><tr className="t-label-s border-b border-border-default text-text-secondary"><th className="py-2 pr-3">Chapter / District</th><th className="py-2 pr-3">Referrals</th><th className="py-2 pr-3">Converted</th><th className="py-2">Verified business</th></tr></thead>
                  <tbody className="divide-y divide-border-subtle">
                    {chapters.map((c) => (
                      <tr key={c.chapter}>
                        <td className="py-2.5 pr-3 font-medium text-text-primary">{c.chapter}</td>
                        <td className="py-2.5 pr-3">{c.count}</td>
                        <td className="py-2.5 pr-3">{c.won}</td>
                        <td className="py-2.5 text-text-accent">{inr(c.verifiedValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </section>
      )}

      {/* Dialog: Give Referral */}
      <Dialog open={giveOpen} onClose={() => setGiveOpen(false)} title="Give a business referral"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setGiveOpen(false)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={submitNew}>{pending ? "Submitting…" : "Submit referral"}</Button>
        </>}>
        <div className="flex flex-col gap-3">
          <SelectField id="ref-peer" label="Refer to member" placeholder="Select member" options={peers.map((p) => ({ value: p.id, label: p.label }))}
            value={toId} onChange={(e) => setToId(e.target.value)} />
          <TextField id="ref-prospect" label="Prospect or company" value={prospect} onChange={(e) => setProspect(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="ref-contact" label="Prospect contact" required={false} value={contact} onChange={(e) => setContact(e.target.value)} />
            <TextField id="ref-est" type="number" min={0} label="Estimated value (₹)" required={false} value={est} onChange={(e) => setEst(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ref-details" className="t-label-m text-text-primary">Requirement details</label>
            <textarea id="ref-details" rows={3} maxLength={800} value={details} onChange={(e) => setDetails(e.target.value)} className={inputClass(false)} />
          </div>
        </div>
      </Dialog>

      {/* Dialog: Advance Status */}
      <Dialog open={!!advFor} onClose={() => setAdvFor(null)} title={advFor ? `Update: ${advFor.prospect}` : ""}
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setAdvFor(null)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={submitAdvance}>{pending ? "Saving…" : "Save update"}</Button>
        </>}>
        {advFor && (
          <div className="flex flex-col gap-3">
            <SelectField id="adv-status" label="Next stage"
              options={nextStatuses(advFor.status).map((s) => ({ value: s, label: REF_STATUS[s] ?? s }))}
              value={nextSt} onChange={(e) => setNextSt(e.target.value)} />
            {["WON", "POSITIVE", "DISCUSSION"].includes(nextSt) && (
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField id="adv-est" type="number" min={0} label="Estimated ₹" required={false} value={advEst} onChange={(e) => setAdvEst(e.target.value)} />
                <TextField id="adv-conf" type="number" min={0} label="Confirmed ₹ (if won)" required={false} value={advConf} onChange={(e) => setAdvConf(e.target.value)} />
                <TextField id="adv-ord" type="number" min={0} label="Orders count" required={false} value={advOrders} onChange={(e) => setAdvOrders(e.target.value)} />
              </div>
            )}
            {nextSt === "CLOSED" && !advFor.rating && (
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField id="adv-rating" label="Rate referral quality" required={false} placeholder="Select"
                  options={["5", "4", "3", "2", "1"].map((n) => ({ value: n, label: `${n} ★` }))}
                  value={advRating} onChange={(e) => setAdvRating(e.target.value)} />
                <TextField id="adv-fb" label="Feedback" required={false} value={advFeedback} onChange={(e) => setAdvFeedback(e.target.value)} />
              </div>
            )}
          </div>
        )}
      </Dialog>

      {/* Dialog: Private Note & Reminder */}
      <Dialog open={!!noteFor} onClose={() => setNoteFor(null)} title="Private note & follow-up reminder"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setNoteFor(null)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={submitNote}>Save note</Button>
        </>}>
        <div className="flex flex-col gap-3">
          <p className="t-caption text-text-secondary">Only you can see this note and reminder date.</p>
          <TextField id="note-date" type="date" label="Follow-up date" required={false} value={noteDate} onChange={(e) => setNoteDate(e.target.value)} />
          <textarea rows={3} maxLength={400} value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Next step or call summary…" className={inputClass(false)} />
        </div>
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
