"use client";
// Admin chapter forms: create/edit (keeps typed values on error), add member / office-bearer,
// change role, remove with reason, answer join requests, remove announcements.
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, inputClass, StatusPill } from "@/design/ui";
import { Dialog } from "@/design/interactive";
import { DISTRICTS } from "@/lib/regform";
import type { ChapterInput } from "@/lib/chapters";
import { addMemberAction, createChapterAction, decideAction, deletePostAction, removeMemberAction, setRoleAction, updateChapterAction, type CState } from "./actions";
import { formatMemberNo } from "@/lib/member-no";

const label = "t-label-m text-text-primary";
const ROLE_OPTS: [string, string][] = [["member", "Member"], ["president", "President"], ["vice_president", "Vice president"], ["secretary", "Secretary"], ["treasurer", "Treasurer"], ["coordinator", "Coordinator"]];
const STATES = Object.keys(DISTRICTS);

export function ChapterForm({ id, initial, parents }: { id?: number; initial?: ChapterInput; parents: { id: number; name: string; state: string }[] }) {
  const [st, act, pending] = useActionState(id ? updateChapterAction.bind(null, id) : createChapterAction, null as CState);
  const v: ChapterInput = st?.values ?? initial ?? { name: "", level: "district", state: "Telangana", district: "", city: "", parentId: "", description: "", rhythm: "", venue: "", joinMode: "approval", status: "active" };
  return (
    <form action={act} className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5">
      <h2 className="t-h3 text-text-primary">{id ? "Chapter details" : "Create a chapter"}</h2>
      {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
      {st?.ok && <Alert tone="success" title={st.ok} />}
      {/* Fields remount from the submitted/saved values after every action (React resets the form after an action). */}
      <Fields key={JSON.stringify([v, st])} v={v} field={st?.field} parents={parents} />
      <Button type="submit" disabled={pending} className="w-fit">{pending ? "Saving…" : id ? "Save changes" : "Create chapter"}</Button>
    </form>
  );
}

function Fields({ v, field, parents }: { v: ChapterInput; field?: string; parents: { id: number; name: string; state: string }[] }) {
  const [level, setLevel] = useState(v.level);
  const [state, setState] = useState(v.state);
  const bad = (f: string) => field === f;
  const districts = DISTRICTS[state] ?? [];
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="flex flex-col gap-1.5 md:col-span-2"><label htmlFor="c-name" className={label}>Name</label><input id="c-name" name="name" defaultValue={v.name} maxLength={80} placeholder="Hyderabad Chapter" className={inputClass(bad("name"))} /></div>
      <div className="flex flex-col gap-1.5"><label htmlFor="c-level" className={label}>Level</label>
        <select id="c-level" name="level" defaultValue={v.level} onChange={(e) => setLevel(e.target.value)} className={inputClass(bad("level"))}>
          <option value="state">State chapter</option><option value="district">District chapter</option><option value="city">City chapter</option>
        </select></div>
      <div className="flex flex-col gap-1.5"><label htmlFor="c-state" className={label}>State</label>
        <select id="c-state" name="state" defaultValue={v.state} onChange={(e) => setState(e.target.value)} className={inputClass(bad("state"))}>
          {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select></div>
      {level !== "state" && (
        <div className="flex flex-col gap-1.5"><label htmlFor="c-district" className={label}>District</label>
          <select id="c-district" name="district" defaultValue={v.district} className={inputClass(bad("district"))}>
            <option value="">Choose a district</option>
            {districts.map((d) => <option key={d} value={d}>{d}</option>)}
          </select></div>
      )}
      {level === "city" && <div className="flex flex-col gap-1.5"><label htmlFor="c-city" className={label}>City</label><input id="c-city" name="city" defaultValue={v.city} maxLength={80} className={inputClass(bad("city"))} /></div>}
      <div className="flex flex-col gap-1.5"><label htmlFor="c-parent" className={label}>Part of <span className="text-text-secondary">(optional)</span></label>
        <select id="c-parent" name="parentId" defaultValue={v.parentId} className={inputClass(bad("parentId"))}>
          <option value="">None</option>
          {parents.filter((p) => p.state === state).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></div>
      <div className="flex flex-col gap-1.5"><label htmlFor="c-rhythm" className={label}>Usually meets <span className="text-text-secondary">(optional)</span></label><input id="c-rhythm" name="rhythm" defaultValue={v.rhythm} maxLength={80} placeholder="every second Saturday, 10 am" className={inputClass(false)} /></div>
      <div className="flex flex-col gap-1.5"><label htmlFor="c-venue" className={label}>Usual venue <span className="text-text-secondary">(members only)</span></label><input id="c-venue" name="venue" defaultValue={v.venue} maxLength={140} className={inputClass(false)} /></div>
      <div className="flex flex-col gap-1.5"><label htmlFor="c-join" className={label}>Who can join</label>
        <select id="c-join" name="joinMode" defaultValue={v.joinMode} className={inputClass(false)}>
          <option value="approval">Office-bearers approve each request</option><option value="open">Any active member joins straight away</option>
        </select></div>
      <div className="flex flex-col gap-1.5"><label htmlFor="c-seats" className={label}>Biz Connect seats <span className="text-text-secondary">(0 = no limit)</span></label><input id="c-seats" name="bizSeats" type="number" min={0} max={500} defaultValue={v.bizSeats ?? "0"} className={inputClass(field === "bizSeats")} /></div>
      <div className="flex flex-col gap-1.5"><label htmlFor="c-status" className={label}>Status</label>
        <select id="c-status" name="status" defaultValue={v.status} className={inputClass(false)}>
          <option value="forming">Forming</option><option value="active">Active</option><option value="closed">Closed (hidden from members)</option>
        </select></div>
      <div className="flex flex-col gap-1.5 md:col-span-2"><label htmlFor="c-desc" className={label}>About <span className="text-text-secondary">(optional)</span></label><textarea id="c-desc" name="description" rows={3} maxLength={800} defaultValue={v.description} className={inputClass(false)} /></div>
    </div>
  );
}

export function AddMember({ id }: { id: number }) {
  const [st, act, pending] = useActionState(addMemberAction.bind(null, id), null as CState);
  return (
    <form action={act} className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5">
      <h2 className="t-h3 text-text-primary">Add a member or office-bearer</h2>
      <div className="grid gap-3 md:grid-cols-[1fr_200px]">
        <div className="flex flex-col gap-1.5"><label htmlFor="c-who" className={label}>Member number or mobile</label><input id="c-who" name="who" autoComplete="off" placeholder="BECCI-TS-000123 or 98765 43210" className={inputClass(st?.field === "who")} /></div>
        <div className="flex flex-col gap-1.5"><label htmlFor="c-role" className={label}>Role</label>
          <select id="c-role" name="role" defaultValue="member" className={inputClass(false)}>{ROLE_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      </div>
      {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
      {st?.ok && <p role="status" className="t-body-s text-status-success">{st.ok}</p>}
      <Button type="submit" disabled={pending} className="w-fit">{pending ? "Adding…" : "Add to chapter"}</Button>
    </form>
  );
}

type Row = { cmId: number; name: string; memberNo: number | null; business: string; role: string; status: string; home: boolean; message: string; at: string };

export function MemberRows({ chapterId, rows }: { chapterId: number; rows: Row[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Row | null>(null);
  const [declining, setDeclining] = useState<Row | null>(null);
  const [reason, setReason] = useState("");
  const go = (fn: () => Promise<object>, after?: () => void) => start(async () => {
    const r = await fn();
    if ("error" in r) setErr(String((r as { error: string }).error)); else { setErr(null); after?.(); router.refresh(); }
  });
  const pend = rows.filter((r) => r.status === "pending"), act = rows.filter((r) => r.status === "active");
  const no = (r: Row) => (formatMemberNo(r.memberNo) ?? "");
  return (
    <div className="flex flex-col gap-6">
      {err && <p role="alert" className="t-body-s text-status-error">{err}</p>}
      {pend.length > 0 && (
        <section aria-label="Join requests" className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
          <h2 className="t-h3 text-text-primary">Join requests ({pend.length})</h2>
          <ul className="mt-3 flex flex-col divide-y divide-border-subtle">
            {pend.map((r) => (
              <li key={r.cmId} className="flex flex-col gap-2 py-3 md:flex-row md:items-center">
                <div className="min-w-0 flex-1"><p className="t-label-m text-text-primary">{r.name} <span className="t-caption text-text-secondary">{no(r)}</span></p><p className="t-caption text-text-secondary">{r.business}</p>{r.message && <p className="t-body-s">“{r.message}”</p>}</div>
                <div className="flex gap-2"><Button type="button" disabled={pending} onClick={() => go(() => decideAction(chapterId, r.cmId, true, ""))}>Approve</Button><Button type="button" variant="ghost" onClick={() => { setReason(""); setDeclining(r); }}>Decline</Button></div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label="Members" className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
        <h2 className="t-h3 text-text-primary">Members ({act.length})</h2>
        {act.length === 0 ? <p className="t-body-s mt-2 text-text-secondary">No members yet. Add the office-bearers first.</p> : (
          <ul className="mt-3 flex flex-col divide-y divide-border-subtle">
            {act.map((r) => (
              <li key={r.cmId} className="flex flex-col gap-2 py-3 md:flex-row md:items-center" data-admin-member={r.name}>
                <div className="min-w-0 flex-1"><p className="t-label-m text-text-primary">{r.name} <span className="t-caption text-text-secondary">{no(r)}</span> {r.home && <StatusPill tone="info">Home</StatusPill>}</p><p className="t-caption text-text-secondary">{r.business}</p></div>
                <div className="flex items-center gap-2">
                  <label className="sr-only" htmlFor={`role-${r.cmId}`}>Role for {r.name}</label>
                  <select id={`role-${r.cmId}`} value={r.role} disabled={pending} onChange={(e) => go(() => setRoleAction(chapterId, r.cmId, e.target.value))} className={inputClass(false) + " !h-10 !w-44"}>
                    {ROLE_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                  <Button type="button" variant="ghost" onClick={() => { setReason(""); setRemoving(r); }}>Remove</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Dialog open={!!removing} onClose={() => setRemoving(null)} tone="destructive" title={removing ? `Remove ${removing.name}?` : ""}
        actions={<><Button type="button" variant="secondary" onClick={() => setRemoving(null)}>Cancel</Button><Button type="button" variant="danger" disabled={pending} onClick={() => removing && go(() => removeMemberAction(chapterId, removing.cmId, reason), () => setRemoving(null))}>Remove</Button></>}>
        <div className="flex flex-col gap-2"><p>The member is told and can&apos;t rejoin on their own. The reason is kept in the audit log.</p>
          <label htmlFor="c-reason" className={label}>Reason</label><textarea id="c-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={300} className={inputClass(false)} />
          {err && <p role="alert" className="t-body-s text-status-error">{err}</p>}</div>
      </Dialog>
      <Dialog open={!!declining} onClose={() => setDeclining(null)} tone="destructive" title={declining ? `Decline ${declining.name}?` : ""}
        actions={<><Button type="button" variant="secondary" onClick={() => setDeclining(null)}>Cancel</Button><Button type="button" variant="danger" disabled={pending} onClick={() => declining && go(() => decideAction(chapterId, declining.cmId, false, reason), () => setDeclining(null))}>Decline</Button></>}>
        <div className="flex flex-col gap-2"><label htmlFor="c-dreason" className={label}>Reason (the member sees this)</label><textarea id="c-dreason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={300} className={inputClass(false)} />
          {err && <p role="alert" className="t-body-s text-status-error">{err}</p>}</div>
      </Dialog>
    </div>
  );
}

export function PostRow({ chapterId, id, title }: { chapterId: number; id: number; title: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <Button type="button" variant="ghost" disabled={pending} aria-label={`Remove ${title}`} onClick={() => start(async () => { await deletePostAction(chapterId, id); router.refresh(); })}>Remove</Button>;
}
