// One chapter (admin): edit details, appoint office-bearers, members and requests, meetings, announcements.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { adminDetail } from "@/lib/chapters";
import { istWhen } from "@/lib/events";
import { AdminHeader } from "@/design/admin-shell";
import { Alert, ButtonLink, StatusPill } from "@/design/ui";
import { AddMember, ChapterForm, MemberRows, PostRow } from "../ChapterForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Chapter" };

export default async function AdminChapter({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const a = await requireAdmin("operations", "see");
  const id = Number((await params).id);
  const d = Number.isInteger(id) ? await adminDetail(id) : null;
  if (!d) notFound();
  const c = d.chapter;
  const edit = canAct(a.adminRole, "operations");
  const done = (await searchParams).done === "created";
  return (
    <>
      <Link href="/admin/chapters" className="t-label-m mb-3 inline-block text-text-accent hover:underline">← All chapters</Link>
      <AdminHeader title={c.name} lead={[c.city, c.district, c.state].filter(Boolean).join(", ")}
        actions={<ButtonLink href={`/admin/meetings?chapter=${c.id}`} variant="secondary" iconLeft="calendar">Schedule a meeting</ButtonLink>} />
      {done && <Alert tone="success" title="Chapter created" className="mb-6">Now add its office-bearers. Members can already find it on their Chapters page.</Alert>}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="flex min-w-0 flex-col gap-6">
          {edit && <AddMember id={c.id} />}
          {edit ? <MemberRows chapterId={c.id} rows={d.members} /> : <p className="t-body-s">{d.members.filter((m) => m.status === "active").length} members.</p>}
          <section aria-label="Meetings" className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
            <h2 className="t-h3 text-text-primary">Meetings</h2>
            {d.events.length === 0 ? <p className="t-body-s mt-2 text-text-secondary">No meetings yet.</p> : (
              <ul className="mt-3 flex flex-col gap-2">{d.events.map((e) => <li key={e.id} className="flex items-center justify-between gap-3"><Link href={`/admin/meetings/${e.id}`} className="t-label-m text-text-accent hover:underline">{e.title}</Link><span className="t-caption text-text-secondary">{istWhen(new Date(e.date))} · {e.phase}</span></li>)}</ul>
            )}
          </section>
          <section aria-label="Announcements" className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
            <h2 className="t-h3 text-text-primary">Announcements</h2>
            {d.posts.length === 0 ? <p className="t-body-s mt-2 text-text-secondary">None posted.</p> : (
              <ul className="mt-3 flex flex-col gap-2">{d.posts.map((p) => <li key={p.id} className="flex items-center justify-between gap-3"><span className="t-body-s">{p.title} <span className="t-caption text-text-secondary">· {istWhen(new Date(p.at))}</span></span>{edit && <PostRow chapterId={c.id} id={p.id} title={p.title} />}</li>)}</ul>
            )}
          </section>
        </div>
        <div className="flex flex-col gap-4">
          <p className="t-body-s">Status: <StatusPill tone={c.status === "active" ? "success" : c.status === "forming" ? "warning" : "neutral"}>{c.status}</StatusPill> · Member page: <Link className="text-text-accent underline" href={`/chapters/${c.slug}`}>/chapters/{c.slug}</Link></p>
          {edit && <ChapterForm id={c.id} parents={d.parents.map((p) => ({ ...p, state: c.state }))}
            initial={{ name: c.name, level: c.level, state: c.state, district: c.district, city: c.city, parentId: c.parentId ? String(c.parentId) : "", description: c.description, rhythm: c.rhythm, venue: c.venue, joinMode: c.joinMode, status: c.status, bizSeats: String((c as { bizSeats?: number }).bizSeats ?? 0) }} />}
        </div>
      </div>
    </>
  );
}
