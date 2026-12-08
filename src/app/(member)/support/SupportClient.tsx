"use client";
import { day } from "@/lib/format";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, EmptyState, PageHeader, SelectField, StatusPill, TextField, inputClass } from "@/design/ui";
import { Dialog, Toast } from "@/design/interactive";
import { createTicket, replyTicket } from "./actions";

type TicketRow = {
  id: number;
  subject: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  messages: { id: number; staff: boolean; body: string; createdAt: string }[];
};

const TONE: Record<string, "warning" | "info" | "success" | "neutral"> = {
  pending: "warning",
  in_progress: "info",
  resolved: "success",
  closed: "neutral",
};

export function SupportClient({ tickets }: { tickets: TicketRow[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("Membership");
  const [priority, setPriority] = useState("normal");
  const [body, setBody] = useState("");
  const [replyText, setReplyText] = useState<Record<number, string>>({});
  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submitTicket = () => start(async () => {
    setErr("");
    const res = await createTicket({ subject, category, priority, body });
    if ("error" in res && res.error) { setErr(res.error); return; }
    setOpen(false);
    setSubject("");
    setBody("");
    setToast("Support ticket submitted");
    router.refresh();
  });

  const sendReply = (ticketId: number) => start(async () => {
    setErr("");
    const res = await replyTicket(ticketId, replyText[ticketId] ?? "");
    if ("error" in res && res.error) { setErr(res.error); return; }
    setReplyText((prev) => ({ ...prev, [ticketId]: "" }));
    setToast("Reply sent");
    router.refresh();
  });

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <PageHeader
        title="Support Centre"
        lead="Raise a support request with the BECCI Secretariat and track responses."
        actions={<Button type="button" iconLeft="plus" onClick={() => { setOpen(true); setErr(""); }}>New support ticket</Button>}
      />

      {err && <Alert tone="error" title="Could not update ticket">{err}</Alert>}

      {tickets.length === 0 ? (
        <Card>
          <EmptyState
            icon="message"
            title="No support tickets yet"
            action={<Button type="button" onClick={() => setOpen(true)}>Submit your first ticket</Button>}
          >
            Need help with verification, Digital Passport, or Biz Connect? Start a conversation with the secretariat.
          </EmptyState>
        </Card>
      ) : (
        <ul className="divide-y divide-border-subtle overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
          {tickets.map((t) => (
            <li key={t.id} className="flex flex-col gap-3 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="t-h4 text-text-primary">#{t.id} {t.subject}</h2>
                  <p className="t-caption text-text-secondary">
                    {t.category} · Priority: {t.priority} · {day(t.createdAt)}
                  </p>
                </div>
                <StatusPill tone={TONE[t.status] ?? "neutral"}>{t.status.replace("_", " ")}</StatusPill>
              </div>

              <div className="space-y-2 rounded-ds-md bg-bg-subtle p-3">
                {t.messages.map((msg) => (
                  <div key={msg.id} className="text-sm">
                    <span className="font-semibold text-text-primary">{msg.staff ? "BECCI Secretariat" : "You"}: </span>
                    <span className="text-text-secondary">{msg.body}</span>
                  </div>
                ))}
              </div>

              {t.status !== "closed" && (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={replyText[t.id] ?? ""}
                    onChange={(e) => setReplyText((prev) => ({ ...prev, [t.id]: e.target.value }))}
                    placeholder="Write a follow-up reply..."
                    className={`${inputClass(false)} flex-1`}
                    aria-label={`Reply to ticket ${t.id}`}
                  />
                  <Button type="button" variant="secondary" disabled={pending} onClick={() => sendReply(t.id)}>
                    Send reply
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="New Support Ticket"
        actions={
          <div className="flex w-full justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="button" disabled={pending} onClick={submitTicket}>
              {pending ? "Submitting..." : "Submit ticket"}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <TextField
            id="tk-subject"
            label="Subject"
            placeholder="e.g. Need help updating GST document"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <SelectField
            id="tk-cat"
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={[
              { value: "Membership", label: "Membership" },
              { value: "Verification", label: "Verification" },
              { value: "Digital Passport", label: "Digital Passport" },
              { value: "Referrals & Biz Connect", label: "Referrals & Biz Connect" },
              { value: "Technical", label: "Technical" },
              { value: "Other", label: "Other" },
            ]}
          />
          <SelectField
            id="tk-prio"
            label="Priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            options={[
              { value: "low", label: "Low" },
              { value: "normal", label: "Normal" },
              { value: "high", label: "High" },
            ]}
          />
          <div>
            <label htmlFor="tk-body" className="t-label-m mb-1 block text-text-primary">Details</label>
            <textarea
              id="tk-body"
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Describe how the secretariat can help..."
              className={`${inputClass(false)} h-auto py-2`}
            />
          </div>
        </div>
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
