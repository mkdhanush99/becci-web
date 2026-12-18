"use client";
// Visitor invitations: invite by SMS, email or a link you share yourself; see whether it was sent and opened, send
// again (up to 3 times, once a day), and keep follow-up notes. SMS/email only with the visitor's agreement.
import { day } from "@/lib/format";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, EmptyState, PageHeader, SelectField, StatusPill, TextField, cx, inputClass } from "@/design/ui";
import { Dialog, Toast } from "@/design/interactive";
import { ShareButton } from "@/design/ShareButton";
import { inviteVisitor, resendInvite, saveVisitorFollowUp } from "./actions";

type VisitorRow = {
  id: number; name: string; mobile: string; token: string; email: string; eventTitle: string | null; consent: boolean; channel: string; sendStatus: string;
  sendCount: number; sentAt: string | null; openedAt: string | null; canResend: boolean; stage: string; createdAt: string; note: string; followUpDate: string;
};
type Channel = "sms" | "email" | "link";

const OUTCOME: Record<string, string> = {
  link: "Invitation created. Share the link with the visitor.",
  sent: "Invitation sent.",
  not_configured: "Sending is not set up yet. The invitation is saved: share the link instead.",
  failed: "The invitation could not be sent. Share the link instead.",
  opted_out: "This person asked BECCI not to send invitations. Share the link only if they ask for it.",
  too_soon: "You can send it again 24 hours after the last time.",
  limit: "This invitation was already sent 3 times.",
  registered: "This person is already registered with BECCI.",
  no_email: "Add an email address to send by email.",
  no_consent: "Sending needs the visitor's agreement. Share the link instead.",
};
const via = (c: string) => (c === "sms" ? "SMS" : c === "email" ? "email" : "link");

function sendLine(r: VisitorRow) {
  if (r.sendStatus === "sent" && r.sentAt) return { text: `Sent by ${via(r.channel)} · ${day(r.sentAt)}${r.sendCount > 1 ? ` (${r.sendCount} times)` : ""}`, tone: "text-text-secondary" };
  if (r.sendStatus === "not_configured") return { text: `Not sent: ${via(r.channel)} sending is not set up yet`, tone: "text-status-warning" };
  if (r.sendStatus === "failed") return { text: `Not sent: ${via(r.channel)} failed`, tone: "text-status-error" };
  if (r.sendStatus === "opted_out") return { text: "Not sent: asked not to receive invitations", tone: "text-status-error" };
  return { text: "Link only: share it yourself", tone: "text-text-secondary" };
}

export function VisitorsClient({ rows, events, smsReady, emailReady }: { rows: VisitorRow[]; events: { id: number; label: string }[]; smsReady: boolean; emailReady: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [eventId, setEventId] = useState("");
  const [note, setNote] = useState("");
  const [channel, setChannel] = useState<Channel>(smsReady ? "sms" : "link");
  const [consent, setConsent] = useState(false);

  const [editFor, setEditFor] = useState<VisitorRow | null>(null);
  const [fNote, setFNote] = useState("");
  const [fDate, setFDate] = useState("");

  const [err, setErr] = useState("");
  const [field, setField] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submitInvite = () => start(async () => {
    setErr(""); setField("");
    const r = await inviteVisitor({ name, mobile, email, eventId, note, channel, consent });
    if ("error" in r && r.error) { setErr(r.error); setField(("field" in r && r.field) || ""); return; }
    setOpen(false); setName(""); setMobile(""); setEmail(""); setEventId(""); setNote(""); setConsent(false);
    setToast(OUTCOME[("status" in r && r.status) || "link"] ?? "Invitation saved.");
    router.refresh();
  });

  const resend = (r: VisitorRow, c: "sms" | "email") => start(async () => {
    const res = await resendInvite(r.id, c);
    setToast(OUTCOME[res.status] ?? "Could not send.");
    router.refresh();
  });

  const submitFollowUp = () => editFor && start(async () => {
    setErr("");
    const r = await saveVisitorFollowUp(editFor.id, { note: fNote, followUpDate: fDate });
    if ("error" in r && r.error) { setErr(r.error); return; }
    setEditFor(null);
    setToast("Follow-up saved");
    router.refresh();
  });

  const fe = (f: string) => (field === f ? err : null);
  const CH: [Channel, string, string, boolean][] = [
    ["sms", "Send by SMS", smsReady ? "BECCI texts the invitation link to the visitor's mobile." : "Not available yet: SMS sending is being set up.", smsReady],
    ["email", "Send by email", emailReady ? "BECCI emails the invitation to the address above." : "Not available yet: email sending is being set up.", emailReady],
    ["link", "I'll share the link myself", "Copy or share the link on WhatsApp or anywhere you like.", true],
  ];

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <PageHeader
        title="Visitor invitations & follow-up"
        lead="Invite business owners to BECCI and to chapter meetings, and follow their progress to membership."
        actions={<Button type="button" iconLeft="plus" onClick={() => { setOpen(true); setErr(""); setField(""); }}>Invite visitor</Button>}
      />

      {err && !open && <Alert tone="error" title="Could not complete action">{err}</Alert>}

      {rows.length === 0 ? (
        <Card>
          <EmptyState icon="users" title="No visitors invited yet"
            action={<Button type="button" onClick={() => setOpen(true)}>Invite your first visitor</Button>}>
            BECCI can send your invitation by SMS or email, or you can share the link yourself.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((r) => {
            const s = sendLine(r);
            return (
              <Card key={r.id} as="article" aria-label={r.name} className="flex flex-col gap-3 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone={r.stage === "Activated" ? "success" : r.stage === "Invited" ? "neutral" : "info"}>{r.stage}</StatusPill>
                  {r.openedAt && r.stage === "Invited" && <StatusPill tone="info">Opened</StatusPill>}
                  <span className="t-caption ml-auto text-text-tertiary">{day(r.createdAt)}</span>
                </div>
                <div>
                  <h2 className="t-h4 text-text-primary">{r.name}</h2>
                  <p className="t-caption text-text-secondary">+91 {r.mobile.slice(0, 5)} •••{r.mobile.slice(8)}{r.email ? ` · ${r.email}` : ""}</p>
                  {r.eventTitle && <p className="t-caption text-text-secondary">Invited to {r.eventTitle}</p>}
                </div>
                <p className={cx("t-body-s", s.tone)}>{s.text}{r.openedAt ? ` · opened ${day(r.openedAt)}` : ""}</p>
                {(r.note || r.followUpDate) && (
                  <p className="t-caption rounded-ds-md bg-bg-subtle px-3 py-2 text-text-secondary">
                    {r.note || "Follow-up scheduled"}{r.followUpDate ? ` · ${r.followUpDate}` : ""}
                  </p>
                )}
                <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border-subtle pt-3">
                  <ShareButton title="Join BECCI" text={`${r.name.split(" ")[0]}, you are invited to BECCI`} url={`/invite/${r.token}`} label="Share invite" />
                  {r.stage === "Invited" && r.canResend && smsReady && <button type="button" disabled={pending} onClick={() => resend(r, "sms")} className="t-label-m min-h-10 text-text-accent hover:underline">{r.sendStatus === "sent" ? "Send again by SMS" : "Send by SMS"}</button>}
                  {r.stage === "Invited" && r.canResend && emailReady && r.email && <button type="button" disabled={pending} onClick={() => resend(r, "email")} className="t-label-m min-h-10 text-text-accent hover:underline">{r.sendStatus === "sent" && r.channel === "email" ? "Send again by email" : "Send by email"}</button>}
                  <button type="button" onClick={() => { setEditFor(r); setFNote(r.note); setFDate(r.followUpDate); setErr(""); }} className="t-label-m min-h-10 text-text-accent hover:underline">Follow-up</button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} title="Invite a visitor"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={submitInvite}>{pending ? "Saving…" : channel === "link" ? "Create invite" : "Send invitation"}</Button>
        </>}>
        <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto">
          {err && !field && <Alert tone="error" title={err} />}
          <TextField id="v-name" label="Visitor name" value={name} error={fe("name")} onChange={(e) => setName(e.target.value)} />
          <TextField id="v-mob" label="Mobile number (10 digits)" inputMode="numeric" maxLength={10} value={mobile} error={fe("mobile")} onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))} />
          <TextField id="v-email" type="email" label="Email" required={false} value={email} error={fe("email")} onChange={(e) => setEmail(e.target.value)} />
          {events.length > 0 && <SelectField id="v-event" label="Invite to a chapter meeting" required={false} placeholder="No specific meeting" options={events.map((e) => ({ value: String(e.id), label: e.label }))} value={eventId} error={fe("eventId")} onChange={(e) => setEventId(e.target.value)} />}
          <fieldset className="flex flex-col gap-2">
            <legend className="t-label-m mb-1 text-text-primary">How to send</legend>
            {CH.map(([k, l, help, ok]) => (
              <label key={k} className={cx("flex items-start gap-3 rounded-ds-md border border-border-default p-3", ok ? "cursor-pointer has-[:checked]:border-action-primary has-[:checked]:bg-bg-accent-soft" : "opacity-60")}>
                <input type="radio" name="v-channel" value={k} checked={channel === k} disabled={!ok} onChange={() => setChannel(k)} className="mt-1 size-4" />
                <span><span className="t-label-m block text-text-primary">{l}</span><span className="t-caption text-text-secondary">{help}</span></span>
              </label>
            ))}
          </fieldset>
          {channel !== "link" && (
            <label className="t-body-s flex items-start gap-2 text-text-primary">
              <input id="v-consent" type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-4" />
              <span>{name.split(" ")[0] || "The visitor"} agreed to receive this invitation from BECCI. They can stop invitations at any time.</span>
            </label>
          )}
          {fe("consent") && <p role="alert" className="t-body-s text-status-error">{fe("consent")}</p>}
          <label htmlFor="v-note" className="t-label-m text-text-primary">Business or context <span className="text-text-secondary">(only you see this)</span></label>
          <textarea id="v-note" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass(false)} />
        </div>
      </Dialog>

      <Dialog open={!!editFor} onClose={() => setEditFor(null)} title={editFor ? `Follow-up: ${editFor.name}` : ""}
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setEditFor(null)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={submitFollowUp}>Save</Button>
        </>}>
        <div className="flex flex-col gap-3">
          <TextField id="vf-date" type="date" label="Follow-up date" required={false} value={fDate} onChange={(e) => setFDate(e.target.value)} />
          <textarea rows={3} maxLength={300} value={fNote} onChange={(e) => setFNote(e.target.value)} placeholder="Call notes or meeting attendance…" className={inputClass(false)} />
        </div>
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
