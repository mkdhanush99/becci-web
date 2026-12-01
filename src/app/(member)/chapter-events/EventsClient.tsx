"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, EmptyState, PageHeader, StatusPill, TextField } from "@/design/ui";
import { Dialog, Toast } from "@/design/interactive";
import { cancelEventRegistration, registerForEvent, registerVisitorForEvent } from "./actions";

export type EventItem = {
  id: number;
  title: string;
  date: string;
  location: string;
  description: string;
  capacity: number;
  cancelled: boolean;
  registeredCount: number;
  myStatus: "REGISTERED" | "CANCELLED" | "ATTENDED" | null;
  myVisitors: string[];
};

export function EventsClient({ items }: { items: EventItem[] }) {
  const router = useRouter();
  const [visitorEventId, setVisitorEventId] = useState<number | null>(null);
  const [vName, setVName] = useState("");
  const [vMobile, setVMobile] = useState("");
  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const register = (id: number) => start(async () => {
    setErr("");
    const res = await registerForEvent(id);
    if ("error" in res && res.error) { setErr(res.error); return; }
    setToast("Registered for event");
    router.refresh();
  });

  const cancel = (id: number) => start(async () => {
    setErr("");
    await cancelEventRegistration(id);
    setToast("Registration cancelled");
    router.refresh();
  });

  const addVisitor = () => {
    if (!visitorEventId) return;
    start(async () => {
      setErr("");
      const res = await registerVisitorForEvent(visitorEventId, vName, vMobile);
      if ("error" in res && res.error) { setErr(res.error); return; }
      setVisitorEventId(null);
      setVName("");
      setVMobile("");
      setToast("Visitor registered");
      router.refresh();
    });
  };

  return (
    <main className="flex w-full min-w-0 max-w-[1160px] flex-col gap-6 overflow-x-hidden px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        overline="BECCI Events"
        title="Chapter & Member Events"
        lead="Discover upcoming BECCI events, register yourself or invite visitors, and track attendance."
      />

      {err && <Alert tone="error" title="Could not update registration">{err}</Alert>}

      {items.length === 0 ? (
        <Card>
          <EmptyState icon="calendar" title="No upcoming events">
            New BECCI chapter and networking events will appear here.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((ev) => {
            const full = ev.capacity > 0 && ev.registeredCount >= ev.capacity;
            return (
              <Card key={ev.id} className="flex flex-col gap-3 p-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {ev.cancelled ? (
                    <StatusPill tone="error">Cancelled</StatusPill>
                  ) : full ? (
                    <StatusPill tone="warning">Full</StatusPill>
                  ) : (
                    <StatusPill tone="info">Open</StatusPill>
                  )}
                  {ev.myStatus === "REGISTERED" && <StatusPill tone="success">Registered</StatusPill>}
                  {ev.myStatus === "ATTENDED" && <StatusPill tone="success">Attended</StatusPill>}
                </div>
                <div>
                  <h2 className="t-h4 text-text-primary">{ev.title}</h2>
                  <p className="t-caption text-text-secondary">
                    {new Date(ev.date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    {ev.location ? ` · ${ev.location}` : ""}
                  </p>
                </div>
                {ev.description && <p className="t-body-s text-text-secondary">{ev.description}</p>}
                <p className="t-caption text-text-secondary">
                  Registered: <strong className="text-text-primary">{ev.registeredCount}</strong>
                  {ev.capacity > 0 ? ` / ${ev.capacity}` : " (unlimited)"}
                  {ev.myVisitors.length > 0 ? ` · Your visitors: ${ev.myVisitors.join(", ")}` : ""}
                </p>
                <div className="mt-auto flex flex-wrap gap-2 pt-2">
                  {!ev.cancelled && ev.myStatus !== "REGISTERED" && ev.myStatus !== "ATTENDED" && (
                    <Button type="button" disabled={pending || full} onClick={() => register(ev.id)}>
                      {full ? "Capacity full" : "Register"}
                    </Button>
                  )}
                  {!ev.cancelled && ev.myStatus === "REGISTERED" && (
                    <Button type="button" variant="secondary" disabled={pending} onClick={() => cancel(ev.id)}>
                      Cancel registration
                    </Button>
                  )}
                  {!ev.cancelled && (
                    <Button type="button" variant="ghost" disabled={pending || full} onClick={() => { setVisitorEventId(ev.id); setErr(""); }}>
                      Register visitor
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(visitorEventId)}
        onClose={() => setVisitorEventId(null)}
        title="Register a Visitor"
        actions={
          <div className="flex w-full justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setVisitorEventId(null)}>Cancel</Button>
            <Button type="button" disabled={pending} onClick={addVisitor}>Register visitor</Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <TextField id="ev-vname" label="Visitor name" placeholder="e.g. Suresh Reddy" value={vName} onChange={(e) => setVName(e.target.value)} />
          <TextField id="ev-vmob" label="10-digit mobile" placeholder="9876500099" value={vMobile} onChange={(e) => setVMobile(e.target.value)} />
        </div>
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
