import "server-only";
// Birthday greetings: once a year, on the member's birthday (India time), one in-app notification and one email
// (template "birthday", category announcements, so opt-outs are respected). Idempotent: the notification is written
// once per member per year and the email's duplicate key is birthday:<year>. Runs from the daily membership cron and
// from Admin → Members (Send today's birthday greetings). Never prints dates of birth, ages or contact details.
import { db } from "./db";
import { sendNow } from "./email/send";
import { birthdayLine, firstName, isBirthday, istMonthDay } from "./birthday-core";

const SKIP = ["OTP_PENDING", "DRAFT", "REJECTED", "CANCELLED"];
const title = (name: string) => `Happy birthday, ${firstName(name)}!`;

/** Members whose birthday is today. A dob is YYYY-MM-DD, so the "-MM-DD" suffix narrows the query. */
export async function birthdaysToday(now = new Date()) {
  const { m, d } = istMonthDay(now);
  const md = `-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const ends = [md, ...(md === "-02-28" ? ["-02-29"] : [])];
  const rows = await db.member.findMany({
    where: { role: "member", status: { notIn: SKIP }, OR: ends.map((e) => ({ dob: { endsWith: e } })) },
    select: { id: true, name: true, email: true, dob: true, status: true },
  });
  return rows.filter((r) => isBirthday(r.dob, now));
}

export async function runBirthdayGreetings(now = new Date()) {
  const { y } = istMonthDay(now);
  const since = new Date(Date.UTC(y, 0, 1) - 5.5 * 3600_000);
  let notified = 0, emailed = 0, skipped = 0;
  for (const r of await birthdaysToday(now)) {
    const line = birthdayLine(r.id, y);
    const done = await db.notification.findFirst({ where: { memberId: r.id, title: title(r.name), createdAt: { gte: since } }, select: { id: true } });
    if (done) { skipped++; continue; }
    await db.notification.create({ data: { memberId: r.id, title: title(r.name), body: `${line} — With warm wishes from everyone at BECCI.`, link: "/dashboard" } });
    notified++;
    if (r.email) {
      const res = await sendNow("birthday", { email: r.email, name: r.name, memberId: r.id }, { name: r.name, line, active: r.status === "ACTIVE" }, { entity: `birthday:${y}` }).catch((e) => { console.error("birthday email error:", (e as Error).message); return null; });
      if (res && ["sent", "queued", "delivered"].includes(res.status)) emailed++;
    }
  }
  return { notified, emailed, skipped };
}
