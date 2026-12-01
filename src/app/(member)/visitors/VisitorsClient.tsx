"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, EmptyState, PageHeader, StatusPill, TextField, inputClass } from "@/design/ui";
import { Dialog, Toast } from "@/design/interactive";
import { ShareButton } from "@/design/ShareButton";
import { inviteVisitor, saveVisitorFollowUp } from "./actions";

type VisitorRow = { id: number; name: string; mobile: string; token: string; stage: string; createdAt: string; note: string; followUpDate: string };

export function VisitorsClient({ rows }: { rows: VisitorRow[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [note, setNote] = useState("");

  const [editFor, setEditFor] = useState<VisitorRow | null>(null);
  const [fNote, setFNote] = useState("");
  const [fDate, setFDate] = useState("");

  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submitInvite = () => start(async () => {
    setErr("");
    const r = await inviteVisitor({ name, mobile, note });
    if ("error" in r && r.error) { setErr(r.error); return; }
    setOpen(false); setName(""); setMobile(""); setNote("");
    setToast("Visitor invitation created");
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

  return (
    <main className="flex w-full min-w-0 max-w-[1160px] flex-col gap-6 px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        overline="BECCI Biz Connect"
        title="Visitor invitations & follow-up"
        lead="Invite business owners to BECCI chapter meetings and track their membership progress."
        actions={<Button type="button" iconLeft="plus" onClick={() => { setOpen(true); setErr(""); }}>Invite visitor</Button>}
      />

      {err && <Alert tone="error" title="Could not complete action">{err}</Alert>}

      {rows.length === 0 ? (
        <Card>
          <EmptyState icon="users" title="No visitors invited yet"
            action={<Button type="button" onClick={() => setOpen(true)}>Invite your first visitor</Button>}>
            Share a personalised registration invite link with prospective BECCI members.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((r) => (
            <Card key={r.id} className="flex flex-col gap-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <StatusPill tone={r.stage === "Activated" ? "success" : r.stage === "Invited" ? "neutral" : "info"}>{r.stage}</StatusPill>
                <span className="t-caption text-text-tertiary">{new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
              </div>
              <div>
                <h2 className="t-h4 text-text-primary">{r.name}</h2>
                <p className="t-caption text-text-secondary">+91 {r.mobile.slice(0, 5)} •••{r.mobile.slice(8)}</p>
              </div>
              {(r.note || r.followUpDate) && (
                <p className="t-caption rounded-ds-md bg-bg-subtle px-3 py-2 text-text-secondary">
                  {r.note || "Follow-up scheduled"}{r.followUpDate ? ` · ${r.followUpDate}` : ""}
                </p>
              )}
              <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-border-subtle pt-3">
                <ShareButton title="Join BECCI" text={`You are invited to BECCI by a member`} url={`/register?invite=${r.token}`} label="Share invite" />
                <button type="button" onClick={() => { setEditFor(r); setFNote(r.note); setFDate(r.followUpDate); setErr(""); }}
                  className="t-label-m text-text-accent hover:underline">
                  Follow-up
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} title="Invite a visitor"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={submitInvite}>{pending ? "Creating…" : "Create invite"}</Button>
        </>}>
        <div className="flex flex-col gap-3">
          <TextField id="v-name" label="Visitor name" value={name} onChange={(e) => setName(e.target.value)} />
          <TextField id="v-mob" label="Mobile number (10 digits)" inputMode="numeric" maxLength={10} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))} />
          <textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Business / context (optional)" className={inputClass(false)} />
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
