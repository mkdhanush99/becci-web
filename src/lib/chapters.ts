import "server-only";
// Chapters (State → District → City). The Secretariat creates chapters and appoints office-bearers;
// office-bearers approve join requests and post announcements. Member lists show name, business and
// chapter role only — never contact details, community or documents.
import { avatarUrl } from "./avatar";
import { db } from "./db";
import { audit } from "./auth";
import { notify } from "./people";
import { phase } from "./events";
import { parseEventState } from "./meetings";
import { parseMemberNos } from "./member-no";

const LIVE = ["ACTIVE", "APPROVED", "SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"];
export const MAX_CHAPTERS = 3;
export const ROLES = { president: "President", vice_president: "Vice president", secretary: "Secretary", treasurer: "Treasurer", coordinator: "Coordinator", member: "Member" } as const;
export type ChapterRole = keyof typeof ROLES;
export const LEAD_ROLES: ChapterRole[] = ["president", "vice_president", "secretary", "coordinator"];
export const LEVELS = { state: "State chapter", district: "District chapter", city: "City chapter" } as const;
export const isRole = (r: string): r is ChapterRole => r in ROLES;
const ROLE_ORDER: ChapterRole[] = ["president", "vice_president", "secretary", "treasurer", "coordinator", "member"];

type Me = { id: string; name: string };
type Fail = { error: string; field?: string };
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const text = (v: unknown, max: number) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

export function slugify(s: string) {
  return s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 60);
}

/** Where the member lives (from their application): used to suggest a chapter. */
export function homeArea(memberData: string): { state: string; district: string } {
  try {
    const reg = (JSON.parse(memberData || "{}").reg ?? {}) as Record<string, unknown>;
    return { state: clean(reg.state, 60), district: clean(reg.district, 80) };
  } catch { return { state: "", district: "" }; }
}

async function businessNames(ids: string[]) {
  const biz = await db.business.findMany({ where: { memberId: { in: ids }, archivedAt: null, primary: true }, select: { memberId: true, name: true } });
  return new Map(biz.map((b) => [b.memberId, b.name]));
}

async function isLead(memberId: string, chapterId: number) {
  return !!(await db.chapterMember.findFirst({ where: { chapterId, memberId, status: "active", role: { in: LEAD_ROLES } } }));
}

export type ChapterCard = {
  id: number; slug: string; name: string; level: string; state: string; district: string; city: string;
  description: string; rhythm: string; status: string; joinMode: string; members: number;
  mine: { status: string; role: string; home: boolean } | null; suggested: boolean; nextEvent: { title: string; date: string } | null;
};

/** Directory for the member: all open chapters, their own membership, and a suggestion from their district. */
export async function directory(me: { id: string; data: string }): Promise<{ chapters: ChapterCard[]; area: { state: string; district: string } }> {
  const area = homeArea(me.data);
  const [chapters, counts, mine, events] = await Promise.all([
    db.chapter.findMany({ where: { status: { not: "closed" } }, orderBy: [{ state: "asc" }, { level: "asc" }, { name: "asc" }] }),
    db.chapterMember.groupBy({ by: ["chapterId"], where: { status: "active" }, _count: { _all: true } }),
    db.chapterMember.findMany({ where: { memberId: me.id, status: { in: ["active", "pending"] } } }),
    db.event.findMany({ where: { chapterId: { not: null }, date: { gt: new Date() }, cancelledAt: null }, orderBy: { date: "asc" } }),
  ]);
  const C = new Map(counts.map((c) => [c.chapterId, c._count._all])), M = new Map(mine.map((m) => [m.chapterId, m]));
  const next = new Map<number, { title: string; date: string }>();
  for (const e of events) if (e.chapterId && !next.has(e.chapterId)) next.set(e.chapterId, { title: e.title, date: e.date.toISOString() });
  const lc = (s: string) => s.toLowerCase();
  const rank = (l: string) => ({ state: 0, district: 1, city: 2 }[l] ?? 3);
  chapters.sort((a, b) => a.state.localeCompare(b.state) || rank(a.level) - rank(b.level) || a.name.localeCompare(b.name));
  return {
    area,
    chapters: chapters.map((c) => {
      const m = M.get(c.id);
      const suggested = !!area.state && lc(c.state) === lc(area.state) && (c.level === "state" || (!!area.district && lc(c.district) === lc(area.district)));
      return { id: c.id, slug: c.slug, name: c.name, level: c.level, state: c.state, district: c.district, city: c.city, description: c.description, rhythm: c.rhythm,
        status: c.status, joinMode: c.joinMode, members: C.get(c.id) ?? 0, mine: m ? { status: m.status, role: m.role, home: m.home } : null, suggested, nextEvent: next.get(c.id) ?? null };
    }),
  };
}

export type ChapterPerson = { id: string; cmId: number; name: string; photo: string | null; business: string; role: ChapterRole; home: boolean; since: string | null };

export async function detail(meId: string, slug: string) {
  const c = await db.chapter.findUnique({ where: { slug: String(slug) } });
  if (!c || c.status === "closed") return null;
  const mine = await db.chapterMember.findUnique({ where: { chapterId_memberId: { chapterId: c.id, memberId: meId } } });
  const member = mine?.status === "active";
  const lead = member && LEAD_ROLES.includes(mine!.role as ChapterRole);
  const rows = await db.chapterMember.findMany({ where: { chapterId: c.id, status: { in: lead ? ["active", "pending"] : ["active"] } }, orderBy: { joinedAt: "asc" } });
  const ids = rows.map((r) => r.memberId);
  const [people, biz] = await Promise.all([
    db.member.findMany({ where: { id: { in: ids }, status: { in: LIVE } }, select: { id: true, name: true, data: true } }),
    businessNames(ids),
  ]);
  const P = new Map(people.map((p) => [p.id, p.name]));
  const PH = new Map(people.map((p) => [p.id, avatarUrl(p.id, p.data)]));
  const person = (r: (typeof rows)[number]): ChapterPerson | null => P.has(r.memberId)
    ? { id: r.memberId, cmId: r.id, name: P.get(r.memberId)!, photo: PH.get(r.memberId) ?? null, business: biz.get(r.memberId) ?? "", role: (isRole(r.role) ? r.role : "member"), home: r.home, since: r.joinedAt?.toISOString() ?? null }
    : null;
  const active = rows.filter((r) => r.status === "active").map(person).filter(Boolean) as ChapterPerson[];
  const officers = active.filter((p) => p.role !== "member").sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
  const pending = lead ? rows.filter((r) => r.status === "pending").map((r) => ({ ...person(r)!, message: r.message, requestedAt: r.requestedAt.toISOString() })).filter((p) => p.name) : [];

  const events = await db.event.findMany({ where: { chapterId: c.id }, orderBy: { date: "asc" } });
  const posts = member ? await db.post.findMany({ where: { kind: "EVENT_RSVP", title: { in: events.map((e) => `event:${e.id}`) } } }) : [];
  const S = new Map(posts.map((p) => [p.title, parseEventState(p.body)]));
  const evViews = events.map((e) => {
    const s = S.get(`event:${e.id}`);
    return { id: e.id, title: e.title, date: e.date.toISOString(), location: e.location, phase: phase(e), going: s ? Object.values(s.rsvps).filter((v) => v === "GOING").length : 0, attended: s ? Object.keys(s.attendance).length : 0, myRsvp: s?.rsvps[meId] ?? null };
  });
  const upcoming = evViews.filter((e) => e.phase === "upcoming" || e.phase === "today");
  const held = evViews.filter((e) => e.phase === "ended");
  const reg = held.reduce((n, e) => n + e.going, 0), came = held.reduce((n, e) => n + e.attended, 0);
  const activeIds = active.map((p) => p.id);
  const [oneToOnes, announcements] = await Promise.all([
    activeIds.length > 1 ? db.meeting.count({ where: { status: "completed", requesterId: { in: activeIds }, inviteeId: { in: activeIds } } }) : Promise.resolve(0),
    member ? db.chapterPost.findMany({ where: { chapterId: c.id }, orderBy: [{ pinned: "desc" }, { createdAt: "desc" }], take: 30 }) : Promise.resolve([]),
  ]);
  const authors = new Map((await db.member.findMany({ where: { id: { in: announcements.map((a) => a.authorId) } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const parent = c.parentId ? await db.chapter.findUnique({ where: { id: c.parentId }, select: { name: true, slug: true, status: true } }) : null;
  const children = await db.chapter.findMany({ where: { parentId: c.id, status: { not: "closed" } }, select: { name: true, slug: true, level: true }, orderBy: { name: "asc" } });
  const myCount = await db.chapterMember.count({ where: { memberId: meId, status: { in: ["active", "pending"] } } });

  return {
    chapter: { id: c.id, slug: c.slug, name: c.name, level: c.level, state: c.state, district: c.district, city: c.city, description: c.description, rhythm: c.rhythm, venue: c.venue, joinMode: c.joinMode, status: c.status },
    parent: parent && parent.status !== "closed" ? { name: parent.name, slug: parent.slug } : null,
    children,
    mine: mine ? { status: mine.status, role: mine.role as ChapterRole, home: mine.home, note: mine.note } : null,
    canJoin: myCount < MAX_CHAPTERS,
    lead,
    officers,
    members: member ? active : [],
    memberCount: active.length,
    pending,
    upcoming: member ? upcoming : upcoming.map((e) => ({ ...e, location: "" })),
    stats: { members: active.length, eventsHeld: held.length, attendance: reg ? Math.round((came / reg) * 100) : null, oneToOnes },
    announcements: announcements.map((a) => ({ id: a.id, title: a.title, body: a.body, pinned: a.pinned, at: a.createdAt.toISOString(), author: authors.get(a.authorId) ?? "Office-bearer", mine: a.authorId === meId })),
  };
}

async function leads(chapterId: number) {
  return (await db.chapterMember.findMany({ where: { chapterId, status: "active", role: { in: LEAD_ROLES } }, select: { memberId: true } })).map((r) => r.memberId);
}

async function ensureHome(memberId: string) {
  const rows = await db.chapterMember.findMany({ where: { memberId, status: "active" }, orderBy: { joinedAt: "asc" } });
  if (rows.length && !rows.some((r) => r.home)) await db.chapterMember.update({ where: { id: rows[0].id }, data: { home: true } });
}

export async function join(me: Me & { status: string }, chapterId: number, message: string): Promise<{ status: "active" | "pending" } | Fail> {
  if (!LIVE.includes(me.status)) return { error: "Your membership must be active to join a chapter." };
  const c = await db.chapter.findUnique({ where: { id: Number(chapterId) } });
  if (!c || c.status === "closed") return { error: "This chapter is not open." };
  const existing = await db.chapterMember.findUnique({ where: { chapterId_memberId: { chapterId: c.id, memberId: me.id } } });
  if (existing?.status === "active") return { error: "You are already a member of this chapter." };
  if (existing?.status === "pending") return { error: "Your request is already waiting for the office-bearers." };
  if (existing?.status === "removed") return { error: "You can't rejoin this chapter. Contact the BECCI Secretariat if you think this is a mistake." };
  const count = await db.chapterMember.count({ where: { memberId: me.id, status: { in: ["active", "pending"] } } });
  if (count >= MAX_CHAPTERS) return { error: `You can be in up to ${MAX_CHAPTERS} chapters. Leave one first.` };
  const open = c.joinMode === "open";
  const officers = await leads(c.id);
  // No office-bearers yet: the request waits for the Secretariat.
  const status = open ? "active" : "pending";
  const data = { status, role: "member", message: clean(message, 300), note: "", decidedBy: "", requestedAt: new Date(), joinedAt: open ? new Date() : null, home: false };
  if (existing) await db.chapterMember.update({ where: { id: existing.id }, data });
  else await db.chapterMember.create({ data: { chapterId: c.id, memberId: me.id, ...data } });
  if (open) await ensureHome(me.id);
  await audit(me.id, open ? "chapter.join" : "chapter.join_request", `chapter:${c.id}`);
  if (!open) for (const id of officers) await notify(id, `${me.name} asked to join ${c.name}`, "Review the request on the chapter page.", `/chapters/${c.slug}`);
  return { status };
}

export async function cancelRequest(me: Me, chapterId: number): Promise<{ ok: true } | Fail> {
  const r = await db.chapterMember.findUnique({ where: { chapterId_memberId: { chapterId: Number(chapterId), memberId: me.id } } });
  if (!r || r.status !== "pending") return { error: "No request to withdraw." };
  await db.chapterMember.delete({ where: { id: r.id } });
  await audit(me.id, "chapter.request_withdraw", `chapter:${r.chapterId}`);
  return { ok: true };
}

/** Office-bearer (or admin, via adminDecide) approves or declines a join request. */
export async function decide(me: Me, cmId: number, approve: boolean, note: string, asAdmin = false): Promise<{ ok: true } | Fail> {
  const r = await db.chapterMember.findUnique({ where: { id: Number(cmId) }, include: { chapter: true } });
  if (!r || r.status !== "pending") return { error: "This request has already been answered." };
  if (!asAdmin && !(await isLead(me.id, r.chapterId))) return { error: "Only the chapter's office-bearers can answer requests." };
  const why = clean(note, 300);
  if (!approve && why.length < 3) return { error: "Give a short reason so the member knows why.", field: "note" };
  if (approve && (await db.chapterMember.count({ where: { memberId: r.memberId, status: "active" } })) >= MAX_CHAPTERS) return { error: `This member is already in ${MAX_CHAPTERS} chapters.` };
  await db.chapterMember.update({ where: { id: r.id }, data: approve ? { status: "active", joinedAt: new Date(), decidedBy: me.id, note: "" } : { status: "declined", decidedBy: me.id, note: why } });
  if (approve) await ensureHome(r.memberId);
  await audit(me.id, approve ? "chapter.approve" : "chapter.decline", `chapter:${r.chapterId} member:${r.memberId}`, why);
  await notify(r.memberId, approve ? `Welcome to ${r.chapter.name}` : `Your request to join ${r.chapter.name} was declined`, approve ? "You can now see members, announcements and chapter meetings." : `Reason: ${why}`, `/chapters/${r.chapter.slug}`);
  return { ok: true };
}

export async function leave(me: Me, chapterId: number): Promise<{ ok: true } | Fail> {
  const r = await db.chapterMember.findUnique({ where: { chapterId_memberId: { chapterId: Number(chapterId), memberId: me.id } } });
  if (!r || r.status !== "active") return { error: "You are not a member of this chapter." };
  await db.chapterMember.update({ where: { id: r.id }, data: { status: "left", role: "member", home: false } });
  await ensureHome(me.id);
  await audit(me.id, "chapter.leave", `chapter:${r.chapterId}`, r.role !== "member" ? `was ${r.role}` : "");
  return { ok: true };
}

export async function setHome(me: Me, chapterId: number): Promise<{ ok: true } | Fail> {
  const r = await db.chapterMember.findUnique({ where: { chapterId_memberId: { chapterId: Number(chapterId), memberId: me.id } } });
  if (!r || r.status !== "active") return { error: "Join the chapter first." };
  await db.chapterMember.updateMany({ where: { memberId: me.id, home: true }, data: { home: false } });
  await db.chapterMember.update({ where: { id: r.id }, data: { home: true } });
  await audit(me.id, "chapter.home", `chapter:${r.chapterId}`);
  return { ok: true };
}

export async function postAnnouncement(me: Me, chapterId: number, input: { title: string; body: string; pinned: boolean }): Promise<{ ok: true; told: number } | Fail> {
  const c = await db.chapter.findUnique({ where: { id: Number(chapterId) } });
  if (!c || c.status === "closed") return { error: "Chapter not found." };
  if (!(await isLead(me.id, c.id))) return { error: "Only office-bearers can post announcements." };
  const title = clean(input.title, 120), body = text(input.body, 2000);
  if (title.length < 4) return { error: "Add a title (at least 4 characters).", field: "title" };
  if (body.length < 10) return { error: "Write the announcement (at least 10 characters).", field: "body" };
  const today = await db.chapterPost.count({ where: { chapterId: c.id, createdAt: { gt: new Date(Date.now() - 864e5) } } });
  if (today >= 10) return { error: "This chapter has posted 10 announcements today. Try again tomorrow." };
  if (input.pinned) await db.chapterPost.updateMany({ where: { chapterId: c.id, pinned: true }, data: { pinned: false } });
  const p = await db.chapterPost.create({ data: { chapterId: c.id, authorId: me.id, title, body, pinned: !!input.pinned } });
  const members = (await db.chapterMember.findMany({ where: { chapterId: c.id, status: "active", memberId: { not: me.id } }, select: { memberId: true } })).map((r) => r.memberId);
  for (const id of members) await notify(id, `${c.name}: ${title}`, `Posted by ${me.name}`, `/chapters/${c.slug}#post-${p.id}`);
  await audit(me.id, "chapter.post", `chapter:${c.id} post:${p.id}`, title);
  return { ok: true, told: members.length };
}

export async function deleteAnnouncement(me: Me, postId: number, asAdmin = false): Promise<{ ok: true } | Fail> {
  const p = await db.chapterPost.findUnique({ where: { id: Number(postId) } });
  if (!p) return { error: "Announcement not found." };
  if (!asAdmin && p.authorId !== me.id && !(await isLead(me.id, p.chapterId))) return { error: "Only office-bearers can remove announcements." };
  await db.chapterPost.delete({ where: { id: p.id } });
  await audit(me.id, "chapter.post_delete", `chapter:${p.chapterId} post:${p.id}`, p.title);
  return { ok: true };
}

/** The member's chapters (for the dashboard and calendar filters). */
export async function myChapters(meId: string) {
  const rows = await db.chapterMember.findMany({ where: { memberId: meId, status: "active" }, include: { chapter: { select: { id: true, slug: true, name: true, status: true } } }, orderBy: [{ home: "desc" }, { joinedAt: "asc" }] });
  return rows.filter((r) => r.chapter.status !== "closed").map((r) => ({ id: r.chapter.id, slug: r.chapter.slug, name: r.chapter.name, role: r.role as ChapterRole, home: r.home }));
}

/* ---------- Secretariat (admin) ---------- */

export type ChapterInput = { name: string; level: string; state: string; district: string; city: string; parentId: string; description: string; rhythm: string; venue: string; joinMode: string; status: string; bizSeats?: string };

export async function saveChapter(adminId: string, id: number | null, i: ChapterInput): Promise<{ id: number } | (Fail & { values: ChapterInput })> {
  const v: ChapterInput = {
    name: clean(i.name, 80), level: clean(i.level, 10), state: clean(i.state, 60), district: clean(i.district, 80), city: clean(i.city, 80),
    parentId: clean(i.parentId, 10), description: text(i.description, 800), rhythm: clean(i.rhythm, 80), venue: clean(i.venue, 140),
    joinMode: i.joinMode === "open" ? "open" : "approval", status: ["forming", "active", "closed"].includes(i.status) ? i.status : "active",
    bizSeats: clean(i.bizSeats ?? "0", 4),
  };
  const fail = (error: string, field?: string) => ({ error, field, values: v });
  if (v.name.length < 4) return fail("Enter the chapter name (at least 4 characters).", "name");
  const seats = Number(v.bizSeats || "0");
  if (!Number.isInteger(seats) || seats < 0 || seats > 500) return fail("Biz Connect seats must be a whole number from 0 (no limit) to 500.", "bizSeats");
  if (!(v.level in LEVELS)) return fail("Choose the chapter level.", "level");
  if (v.state.length < 2) return fail("Choose the state.", "state");
  if (v.level !== "state" && v.district.length < 2) return fail("Choose the district.", "district");
  if (v.level === "city" && v.city.length < 2) return fail("Enter the city.", "city");
  let parentId: number | null = null;
  if (v.parentId) {
    const p = await db.chapter.findUnique({ where: { id: Number(v.parentId) } });
    if (!p || p.id === id) return fail("Choose a valid parent chapter.", "parentId");
    if (p.state !== v.state) return fail("The parent chapter must be in the same state.", "parentId");
    parentId = p.id;
  }
  const dupe = await db.chapter.findFirst({ where: { name: v.name, ...(id ? { id: { not: id } } : {}) } });
  if (dupe) return fail("A chapter with this name already exists.", "name");
  const data = { name: v.name, level: v.level, state: v.state, district: v.level === "state" ? "" : v.district, city: v.level === "city" ? v.city : "", parentId,
    description: v.description, rhythm: v.rhythm, venue: v.venue, joinMode: v.joinMode, status: v.status, bizSeats: seats };
  if (id) {
    await db.chapter.update({ where: { id }, data });
    await audit(adminId, "chapter.update", `chapter:${id}`, v.name);
    return { id };
  }
  let slug = slugify(v.name) || "chapter", n = 1;
  while (await db.chapter.findUnique({ where: { slug } })) slug = `${slugify(v.name)}-${++n}`;
  const c = await db.chapter.create({ data: { ...data, slug } });
  await audit(adminId, "chapter.create", `chapter:${c.id}`, v.name);
  return { id: c.id };
}

/** Add a member (by member number or mobile) straight in, optionally as an office-bearer. */
export async function adminAdd(adminId: string, chapterId: number, who: string, role: string): Promise<{ ok: true; name: string } | Fail> {
  const c = await db.chapter.findUnique({ where: { id: chapterId } });
  if (!c) return { error: "Chapter not found." };
  const q = clean(who, 30);
  const nos = parseMemberNos(q);
  const m = /^\d{10}$/.test(q) ? await db.member.findUnique({ where: { mobile: q } }) : nos.length ? await db.member.findFirst({ where: { memberNo: { in: nos } }, orderBy: { memberNo: "desc" } }) : null;
  if (!m || !LIVE.includes(m.status)) return { error: "No active member with that member number or mobile.", field: "who" };
  const r = isRole(role) ? role : "member";
  const existing = await db.chapterMember.findUnique({ where: { chapterId_memberId: { chapterId, memberId: m.id } } });
  if (!existing || existing.status !== "active") {
    if ((await db.chapterMember.count({ where: { memberId: m.id, status: "active" } })) >= MAX_CHAPTERS) return { error: `${m.name} is already in ${MAX_CHAPTERS} chapters.`, field: "who" };
  }
  const data = { status: "active", role: r, joinedAt: existing?.joinedAt ?? new Date(), decidedBy: adminId, note: "" };
  if (existing) await db.chapterMember.update({ where: { id: existing.id }, data });
  else await db.chapterMember.create({ data: { chapterId, memberId: m.id, ...data } });
  await ensureHome(m.id);
  await audit(adminId, "chapter.add_member", `chapter:${chapterId} member:${m.id}`, r);
  await notify(m.id, r === "member" ? `You were added to ${c.name}` : `You are now ${ROLES[r]} of ${c.name}`, "Open the chapter page to see members and meetings.", `/chapters/${c.slug}`);
  return { ok: true, name: m.name };
}

export async function adminSetRole(adminId: string, cmId: number, role: string): Promise<{ ok: true } | Fail> {
  const r = await db.chapterMember.findUnique({ where: { id: cmId }, include: { chapter: true } });
  if (!r || r.status !== "active") return { error: "Member not found in this chapter." };
  if (!isRole(role)) return { error: "Choose a role." };
  if (r.role === role) return { ok: true };
  await db.chapterMember.update({ where: { id: r.id }, data: { role } });
  await audit(adminId, "chapter.role", `chapter:${r.chapterId} member:${r.memberId}`, `${r.role} → ${role}`);
  if (role !== "member") await notify(r.memberId, `You are now ${ROLES[role]} of ${r.chapter.name}`, "", `/chapters/${r.chapter.slug}`);
  return { ok: true };
}

export async function adminRemove(adminId: string, cmId: number, reason: string): Promise<{ ok: true } | Fail> {
  const why = clean(reason, 300);
  if (why.length < 5) return { error: "Give a reason (at least 5 characters). It is kept in the audit log.", field: "reason" };
  const r = await db.chapterMember.findUnique({ where: { id: cmId }, include: { chapter: true } });
  if (!r || r.status !== "active") return { error: "Member not found in this chapter." };
  await db.chapterMember.update({ where: { id: r.id }, data: { status: "removed", role: "member", home: false, note: why, decidedBy: adminId } });
  await ensureHome(r.memberId);
  await audit(adminId, "chapter.remove_member", `chapter:${r.chapterId} member:${r.memberId}`, why);
  await notify(r.memberId, `You were removed from ${r.chapter.name}`, `Reason: ${why}`, "/chapters");
  return { ok: true };
}

export async function adminOverview() {
  const [chapters, counts, pend, events] = await Promise.all([
    db.chapter.findMany({ orderBy: [{ state: "asc" }, { name: "asc" }] }),
    db.chapterMember.groupBy({ by: ["chapterId", "status"], _count: { _all: true } }),
    db.chapterMember.count({ where: { status: "pending" } }),
    db.event.groupBy({ by: ["chapterId"], where: { chapterId: { not: null } }, _count: { _all: true } }),
  ]);
  const officers = await db.chapterMember.findMany({ where: { status: "active", role: { in: ["president", "secretary"] } }, select: { chapterId: true, memberId: true, role: true } });
  const names = new Map((await db.member.findMany({ where: { id: { in: officers.map((o) => o.memberId) } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const count = (id: number, st: string) => counts.find((c) => c.chapterId === id && c.status === st)?._count._all ?? 0;
  return {
    pending: pend,
    rows: chapters.map((c) => ({
      id: c.id, slug: c.slug, name: c.name, level: c.level, state: c.state, district: c.district, city: c.city, status: c.status, joinMode: c.joinMode,
      members: count(c.id, "active"), pending: count(c.id, "pending"), events: events.find((e) => e.chapterId === c.id)?._count._all ?? 0,
      president: names.get(officers.find((o) => o.chapterId === c.id && o.role === "president")?.memberId ?? "") ?? null,
    })),
  };
}

export async function adminDetail(id: number) {
  const c = await db.chapter.findUnique({ where: { id } });
  if (!c) return null;
  const rows = await db.chapterMember.findMany({ where: { chapterId: id, status: { in: ["active", "pending"] } }, orderBy: [{ status: "asc" }, { joinedAt: "asc" }] });
  const ids = rows.map((r) => r.memberId);
  const [people, biz, posts, events, all] = await Promise.all([
    db.member.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, memberNo: true, status: true } }),
    businessNames(ids),
    db.chapterPost.findMany({ where: { chapterId: id }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.event.findMany({ where: { chapterId: id }, orderBy: { date: "desc" }, take: 20 }),
    db.chapter.findMany({ where: { id: { not: id }, state: c.state }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const P = new Map(people.map((p) => [p.id, p]));
  return {
    chapter: c,
    parents: all,
    members: rows.map((r) => ({ cmId: r.id, memberId: r.memberId, name: P.get(r.memberId)?.name ?? "Unknown", memberNo: P.get(r.memberId)?.memberNo ?? null, business: biz.get(r.memberId) ?? "", role: r.role, status: r.status, home: r.home, message: r.message, at: (r.joinedAt ?? r.requestedAt).toISOString() })),
    posts: posts.map((p) => ({ id: p.id, title: p.title, at: p.createdAt.toISOString() })),
    events: events.map((e) => ({ id: e.id, title: e.title, date: e.date.toISOString(), phase: phase(e) })),
  };
}

export async function chapterOptions() {
  return db.chapter.findMany({ where: { status: { not: "closed" } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
}
