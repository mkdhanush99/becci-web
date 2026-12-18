"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, StatusPill, TextField, inputClass } from "@/design/ui";
import { Dialog, Tabs, Toast } from "@/design/interactive";
import type { ConnectionNote } from "@/lib/connections";
import { removeConnectionNote, saveConnectionNote } from "./actions";

export type ConnectionRow = {
  id: string;
  name: string;
  profession: string;
  businessName: string;
  connected: boolean;
  note: ConnectionNote | null;
};

export function ConnectionsClient({ rows }: { rows: ConnectionRow[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<"all" | "saved" | "reminders">("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<ConnectionRow | null>(null);
  const [note, setNote] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [tag, setTag] = useState("");
  const [saved, setSaved] = useState(true);
  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const openEditor = (row: ConnectionRow) => {
    setEditing(row);
    setNote(row.note?.note ?? "");
    setFollowUpDate(row.note?.followUpDate ?? "");
    setTag(row.note?.tag ?? "");
    setSaved(row.note ? row.note.saved : true);
    setErr("");
  };

  const submit = () => {
    if (!editing) return;
    start(async () => {
      setErr("");
      const res = await saveConnectionNote(editing.id, { note, followUpDate, tag, saved });
      if ("error" in res && res.error) { setErr(res.error); return; }
      setEditing(null);
      setToast("Private note saved");
      router.refresh();
    });
  };

  const clear = (peerId: string) => {
    start(async () => {
      const res = await removeConnectionNote(peerId);
      if ("error" in res && res.error) { setErr(res.error); return; }
      setEditing(null);
      setToast("Note removed");
      router.refresh();
    });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab === "saved" && !r.note?.saved && !r.note?.note && !r.connected) return false;
      if (tab === "reminders" && !r.note?.followUpDate) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.profession.toLowerCase().includes(q) ||
        r.businessName.toLowerCase().includes(q) ||
        (r.note?.tag ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, tab, query]);

  const savedCount = rows.filter((r) => r.note?.saved || r.note?.note || r.connected).length;
  const reminderCount = rows.filter((r) => Boolean(r.note?.followUpDate)).length;

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <PageHeader
        title="Connections & Private Notes"
        lead="Bookmark member connections, keep private meeting notes, and set follow-up reminders. Only you can see your notes."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "all", label: `Members (${rows.length})` },
              { value: "saved", label: `Saved & Connected (${savedCount})` },
              { value: "reminders", label: `Follow-up Reminders (${reminderCount})` },
            ]}
          />
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, business, or tag..."
          className={`${inputClass(false)} sm:w-64`}
          aria-label="Search connections"
        />
      </div>

      {err && <Alert tone="error" title="Could not save note">{err}</Alert>}

      {filtered.length === 0 ? (
        <Card>
          <EmptyState icon="users" title="No matching connections">
            {tab === "reminders"
              ? "Add a follow-up date on any member to track your next touchpoint here."
              : "No members matched your current filter."}
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((r) => (
            <Card key={r.id} className="flex flex-col gap-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="t-h4 text-text-primary">{r.name}</h2>
                  <p className="t-body-s text-text-secondary">
                    {r.profession}{r.businessName ? ` · ${r.businessName}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {r.connected && <StatusPill tone="success">Connected</StatusPill>}
                  {r.note?.saved && <StatusPill tone="info">Saved</StatusPill>}
                  {r.note?.tag && <StatusPill tone="neutral">{r.note.tag}</StatusPill>}
                </div>
              </div>

              {r.note?.note && (
                <p className="t-body-s rounded-ds-md bg-bg-subtle p-3 text-text-primary">
                  {r.note.note}
                </p>
              )}

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="t-caption text-text-secondary">
                  {r.note?.followUpDate ? `Follow-up: ${r.note.followUpDate}` : "No follow-up reminder"}
                </span>
                <div className="flex flex-wrap gap-2">
                  {r.connected && <ButtonLink href={`/messages?to=${r.id}`} variant="secondary" iconLeft="message">Message</ButtonLink>}
                  <Button type="button" variant="secondary" onClick={() => openEditor(r)}>
                    {r.note ? "Edit note & reminder" : "Save & add note"}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Private note · ${editing.name}` : "Private note"}
        actions={
          <div className="flex w-full items-center justify-between gap-2">
            <div>
              {editing?.note && (
                <Button type="button" variant="ghost" disabled={pending} onClick={() => clear(editing.id)}>
                  Remove
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="button" disabled={pending} onClick={submit}>
                {pending ? "Saving..." : "Save note"}
              </Button>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <label className="flex items-center gap-2 text-sm text-text-primary">
            <input
              type="checkbox"
              checked={saved}
              onChange={(e) => setSaved(e.target.checked)}
              className="size-4 accent-action-primary"
            />
            Bookmark as saved connection
          </label>
          <TextField
            id="cn-tag"
            label="Private tag (optional)"
            placeholder="e.g. Packaging supplier, Hyderabad"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
          />
          <TextField
            id="cn-date"
            label="Follow-up reminder date"
            type="date"
            value={followUpDate}
            onChange={(e) => setFollowUpDate(e.target.value)}
          />
          <div>
            <label htmlFor="cn-note" className="t-label-m mb-1 block text-text-primary">Private note</label>
            <textarea
              id="cn-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Context from your meeting, referral needs, or next step..."
              className={`${inputClass(false)} h-auto py-2`}
            />
          </div>
        </div>
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
