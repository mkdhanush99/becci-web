import "server-only";
// Platform analytics (admin): trends over a period with comparison to the period before.
// Aggregates only. No community/caste breakdowns; small groups are folded into "Other" so
// no member can be singled out from a chart.
import { db } from "./db";
import { phase } from "./events";
import { parseEventState } from "./meetings";

export type Period = "30d" | "90d" | "12m";
export const PERIODS: Record<Period, { label: string; days: number; bucket: "day" | "week" | "month" }> = {
  "30d": { label: "Last 30 days", days: 30, bucket: "day" },
  "90d": { label: "Last 90 days", days: 90, bucket: "week" },
  "12m": { label: "Last 12 months", days: 365, bucket: "month" },
};
export const isPeriod = (p: unknown): p is Period => typeof p === "string" && p in PERIODS;
export const MIN_GROUP = 3; // groups smaller than this are folded into "Other"

const IST = 5.5 * 36e5;
const istDate = (d: Date) => new Date(d.getTime() + IST); // read with getUTC* = IST wall clock
const fromIst = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d) - IST);

export type Bucket = { key: string; label: string; start: Date; end: Date };

/** Calendar buckets in Indian time covering the period, oldest first; the last one ends now. */
export function buckets(p: Period, now = new Date()): Bucket[] {
  const { days, bucket } = PERIODS[p];
  const t = istDate(now);
  const today = fromIst(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
  const out: Bucket[] = [];
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", ...o });
  if (bucket === "day") {
    for (let i = days - 1; i >= 0; i--) {
      const s = new Date(today.getTime() - i * 864e5);
      out.push({ key: istDate(s).toISOString().slice(0, 10), label: fmt(s, { day: "numeric", month: "short" }), start: s, end: new Date(s.getTime() + 864e5) });
    }
  } else if (bucket === "week") {
    const dow = (istDate(today).getUTCDay() + 6) % 7; // Monday = 0
    const monday = new Date(today.getTime() - dow * 864e5);
    const weeks = Math.ceil(days / 7);
    for (let i = weeks - 1; i >= 0; i--) {
      const s = new Date(monday.getTime() - i * 7 * 864e5);
      out.push({ key: istDate(s).toISOString().slice(0, 10), label: `w/c ${fmt(s, { day: "numeric", month: "short" })}`, start: s, end: new Date(s.getTime() + 7 * 864e5) });
    }
  } else {
    for (let i = 11; i >= 0; i--) {
      const y = t.getUTCFullYear(), m = t.getUTCMonth() - i;
      const s = fromIst(y, m, 1), e = fromIst(y, m + 1, 1);
      out.push({ key: istDate(s).toISOString().slice(0, 7), label: fmt(s, { month: "short", year: "2-digit" }), start: s, end: e });
    }
  }
  out[out.length - 1].end = new Date(Math.max(now.getTime(), out[out.length - 1].start.getTime()));
  return out;
}

const count = (bs: Bucket[], dates: (Date | null | undefined)[]) => {
  const v = bs.map(() => 0);
  for (const d of dates) {
    if (!d) continue;
    const i = bs.findIndex((b) => d >= b.start && d < b.end);
    if (i >= 0) v[i]++;
  }
  return v;
};
const sum = (bs: Bucket[], rows: { at: Date | null; v: number }[]) => {
  const v = bs.map(() => 0);
  for (const r of rows) {
    if (!r.at) continue;
    const i = bs.findIndex((b) => r.at! >= b.start && r.at! < b.end);
    if (i >= 0) v[i] += r.v;
  }
  return v;
};
const distinct = (bs: Bucket[], rows: { at: Date; id: string }[]) => {
  const sets = bs.map(() => new Set<string>());
  for (const r of rows) {
    const i = bs.findIndex((b) => r.at >= b.start && r.at < b.end);
    if (i >= 0) sets[i].add(r.id);
  }
  return sets.map((s) => s.size);
};
const within = (d: Date | null | undefined, from: Date, to: Date) => !!d && d >= from && d < to;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);

export type Series = { key: string; title: string; unit: "count" | "inr"; values: number[]; total: number; prev: number; note: string };
export type Analytics = Awaited<ReturnType<typeof analytics>>;

export async function analytics(p: Period, now = new Date()) {
  const bs = buckets(p, now);
  const from = bs[0].start, to = now;
  const span = to.getTime() - from.getTime();
  const pFrom = new Date(from.getTime() - span), pTo = from;
  const since = pFrom;

  const [members, sessions, messages, meetings, referrals, events, rsvpPosts, chapters, chapterMembers, chapterPosts] = await Promise.all([
    db.member.findMany({ where: { role: "member" }, select: { id: true, createdAt: true, submittedAt: true, memberSince: true, status: true, memberType: true, data: true } }),
    db.session.findMany({ where: { createdAt: { gte: since }, member: { role: "member" } }, select: { memberId: true, createdAt: true } }),
    db.message.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true, senderId: true } }),
    db.meeting.findMany({ where: { OR: [{ createdAt: { gte: since } }, { completedAt: { gte: since } }] }, select: { createdAt: true, completedAt: true, status: true } }),
    db.referral.findMany({ where: { OR: [{ createdAt: { gte: since } }, { closedAt: { gte: since } }] }, select: { createdAt: true, closedAt: true, status: true, confirmedValue: true, verified: true } }),
    db.event.findMany({ where: { date: { gte: since, lt: to } }, orderBy: { date: "desc" } }),
    db.post.findMany({ where: { kind: "EVENT_RSVP" }, select: { title: true, body: true } }),
    db.chapter.findMany({ where: { status: { not: "closed" } }, orderBy: { name: "asc" } }),
    db.chapterMember.findMany({ select: { chapterId: true, status: true, joinedAt: true } }),
    db.chapterPost.findMany({ where: { createdAt: { gte: from } }, select: { chapterId: true } }),
  ]);

  const memberIds = new Set(members.map((m) => m.id));
  const signins = sessions.filter((s) => memberIds.has(s.memberId));
  const won = referrals.filter((r) => r.status === "WON");
  const S = (key: string, title: string, unit: Series["unit"], values: number[], prev: number, note: string): Series =>
    ({ key, title, unit, values, total: values.reduce((a, b) => a + b, 0), prev, note });

  const series: Series[] = [
    S("applications", "New applications", "count", count(bs, members.map((m) => m.createdAt)), members.filter((m) => within(m.createdAt, pFrom, pTo)).length, "Mobile verified and application started"),
    S("approved", "Members approved", "count", count(bs, members.map((m) => m.memberSince)), members.filter((m) => within(m.memberSince, pFrom, pTo)).length, "First activation of membership"),
    S("signins", "Members who signed in", "count", distinct(bs, signins.map((s) => ({ at: s.createdAt, id: s.memberId }))), new Set(signins.filter((s) => within(s.createdAt, pFrom, pTo)).map((s) => s.memberId)).size, "Distinct members per period bucket"),
    S("messages", "Direct messages sent", "count", count(bs, messages.map((m) => m.createdAt)), messages.filter((m) => within(m.createdAt, pFrom, pTo)).length, "Count only; message text is never read"),
    S("oneToOnes", "1:1 meetings held", "count", count(bs, meetings.filter((m) => m.status === "completed").map((m) => m.completedAt)), meetings.filter((m) => m.status === "completed" && within(m.completedAt, pFrom, pTo)).length, "Marked “We met” by a member"),
    S("referrals", "Referrals passed", "count", count(bs, referrals.map((r) => r.createdAt)), referrals.filter((r) => within(r.createdAt, pFrom, pTo)).length, "New referrals between members"),
    S("wonValue", "Business closed", "inr", sum(bs, won.map((r) => ({ at: r.closedAt, v: r.confirmedValue }))), won.filter((r) => within(r.closedAt, pFrom, pTo)).reduce((n, r) => n + r.confirmedValue, 0), "Value confirmed by the receiving member"),
    S("chapterJoins", "Chapter joins", "count", count(bs, chapterMembers.filter((c) => c.status === "active").map((c) => c.joinedAt)), chapterMembers.filter((c) => c.status === "active" && within(c.joinedAt, pFrom, pTo)).length, "Members who joined a chapter"),
  ];

  // Funnel: members who started an application in the period, and how far they have got.
  const cohort = members.filter((m) => within(m.createdAt, from, to));
  const funnel = [
    { label: "Started an application", value: cohort.length },
    { label: "Submitted for review", value: cohort.filter((m) => m.submittedAt).length },
    { label: "Approved", value: cohort.filter((m) => m.memberSince).length },
  ];

  // Events held in the period.
  const ST = new Map(rsvpPosts.map((x) => [x.title, parseEventState(x.body)]));
  const chapterName = new Map(chapters.map((c) => [c.id, c.name]));
  const eventRows = events.filter((e) => e.date >= from).map((e) => {
    const s = ST.get(`event:${e.id}`);
    const going = s ? Object.values(s.rsvps).filter((v) => v === "GOING").length : 0;
    const attended = s ? Object.keys(s.attendance).length : 0;
    return { id: e.id, title: e.title, date: e.date.toISOString(), chapter: e.chapterId ? chapterName.get(e.chapterId) ?? "" : "", phase: phase(e), going, attended, rate: pct(attended, going) };
  });
  const ended = eventRows.filter((e) => e.phase === "ended");
  const reg = ended.reduce((n, e) => n + e.going, 0), came = ended.reduce((n, e) => n + e.attended, 0);

  // Chapters.
  const chapterRows = chapters.map((c) => {
    const ms = chapterMembers.filter((m) => m.chapterId === c.id);
    const evs = ended.filter((e) => events.find((x) => x.id === e.id)?.chapterId === c.id);
    const r = evs.reduce((n, e) => n + e.going, 0), a = evs.reduce((n, e) => n + e.attended, 0);
    return { id: c.id, name: c.name, level: c.level, status: c.status, members: ms.filter((m) => m.status === "active").length,
      joined: ms.filter((m) => m.status === "active" && within(m.joinedAt, from, to)).length, pending: ms.filter((m) => m.status === "pending").length,
      meetings: evs.length, attendance: pct(a, r), posts: chapterPosts.filter((x) => x.chapterId === c.id).length };
  }).sort((a, b) => b.members - a.members || a.name.localeCompare(b.name));

  // Where members are (active members, by district from their application). Small groups folded.
  const live = members.filter((m) => ["ACTIVE", "APPROVED"].includes(m.status));
  const byDistrict = new Map<string, number>();
  for (const m of live) {
    let d = "";
    try { d = String(JSON.parse(m.data || "{}").reg?.district ?? "").trim(); } catch { /* ignore */ }
    const k = d || "Not given";
    byDistrict.set(k, (byDistrict.get(k) ?? 0) + 1);
  }
  let other = 0;
  const districts: { label: string; value: number }[] = [];
  for (const [label, value] of [...byDistrict.entries()].sort((a, b) => b[1] - a[1])) {
    if (value < MIN_GROUP || districts.length >= 10 || label === "Not given") other += value;
    else districts.push({ label, value });
  }
  if (other) districts.push({ label: "Other districts / not given", value: other });
  const TYPES: Record<string, string> = { INDIVIDUAL: "Individual", BUSINESS: "Business", INSTITUTION: "Institution" };
  const types = Object.entries(TYPES).map(([k, label]) => ({ label, value: live.filter((m) => (m.memberType || "INDIVIDUAL") === k).length }));

  return {
    period: p, label: PERIODS[p].label, buckets: bs.map((b) => ({ key: b.key, label: b.label })),
    from: from.toISOString(), to: to.toISOString(),
    series,
    funnel,
    events: { rows: eventRows, held: ended.length, registered: reg, attended: came, rate: pct(came, reg) },
    chapters: chapterRows,
    members: { live: live.length, districts, types },
  };
}

/** CSV of every trend series (one row per bucket). */
export function toCsv(a: Analytics) {
  const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["Period starting (IST)", ...a.series.map((s) => (s.unit === "inr" ? `${s.title} (INR)` : s.title))];
  const rows = a.buckets.map((b, i) => [b.key, ...a.series.map((s) => s.values[i])]);
  return [head, ...rows].map((r) => r.map(esc).join(",")).join("\n") + "\n";
}
