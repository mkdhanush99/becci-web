// Birthday greetings — pure helpers (testable with tsx). Dates of birth are stored as YYYY-MM-DD; "today" is India time.
// A 29 February birthday is greeted on 28 February in other years.

/** Today's month and day in India time. */
export function istMonthDay(now: Date = new Date()) {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now).split("-").map(Number);
  return { y, m, d };
}

export function isBirthday(dob: string | null | undefined, now: Date = new Date()) {
  const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob ?? "").trim());
  if (!x) return false;
  const bm = Number(x[2]), bd = Number(x[3]);
  const { y, m, d } = istMonthDay(now);
  if (bm === m && bd === d) return true;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return bm === 2 && bd === 29 && !leap && m === 2 && d === 28;
}

// A small curated set of light-hearted lines; one is chosen per member per year, so it changes each birthday.
export const BIRTHDAY_LINES = [
  "Another year of building — may this one bring the best deals, the best people and the best cake.",
  "May your year be full of new customers, good partners and invoices that are paid on time.",
  "Here’s to a year where every meeting turns into an opportunity — and every opportunity into a celebration.",
  "Wishing you a year of big ideas, steady growth and at least one well-deserved holiday.",
  "Today the only target is cake. Tomorrow, the rest of the world.",
  "May your network grow wider, your business stronger and your smile brighter this year.",
];

export function birthdayLine(memberId: string, year: number) {
  let h = year;
  for (const c of memberId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return BIRTHDAY_LINES[h % BIRTHDAY_LINES.length];
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
