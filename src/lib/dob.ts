// Strict date of birth rules, shared by the form and the server.
export const DOB_MIN_AGE = 12;
export const DOB_MAX_AGE = 100;

const istToday = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);

/** Whole years between an ISO date (YYYY-MM-DD) and today (IST). */
export function ageOnToday(iso: string, today = istToday()): number {
  const [y, m, d] = iso.split("-").map(Number), [ty, tm, td] = today.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

/** null when the date of birth is acceptable, otherwise the message to show. */
export function dobProblem(iso: string | null | undefined, today = istToday()): string | null {
  if (!iso) return "Enter your date of birth as DD/MM/YYYY.";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return "Enter your date of birth as DD/MM/YYYY.";
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return "This date does not exist. Check the day and month.";
  if (iso > today) return "Date of birth cannot be in the future.";
  const age = ageOnToday(iso, today);
  if (age < DOB_MIN_AGE) return `You must be at least ${DOB_MIN_AGE} years old.`;
  if (age > DOB_MAX_AGE) return `Check the year. Age cannot be more than ${DOB_MAX_AGE}.`;
  return null;
}

/**
 * Formats typing into DD/MM/YYYY and refuses digits that cannot be part of a real date
 * (day 01–31, month 01–12, year starting 19 or 20). Typing "/" after one digit pads it ("4/" → "04/").
 */
export function maskDob(raw: string): string {
  let s = raw.replace(/[^\d/]/g, "");
  // pad a single-digit day or month when the user types the slash
  s = s.replace(/^(\d)\//, "0$1/").replace(/^(\d{2}\/)(\d)\//, "$10$2/");
  const digits = s.replace(/\//g, "");
  let out = "";
  for (const ch of digits) {
    const i = out.length; // position in the DDMMYYYY string being built
    const c = +ch;
    if (i === 0 && c > 3) { out += "0" + ch; continue; }               // 4–9 as first day digit → 04–09
    if (i === 1 && ((out[0] === "3" && c > 1) || (out[0] === "0" && c === 0))) continue; // 32+, 00
    if (i === 2 && c > 1) { out += "0" + ch; continue; }               // 2–9 as first month digit → 02–09
    if (i === 3 && ((out[2] === "1" && c > 2) || (out[2] === "0" && c === 0))) continue; // 13+, 00
    if (i === 4 && c !== 1 && c !== 2) continue;                        // year starts 1 or 2
    if (i === 5 && ((out[4] === "1" && c !== 9) || (out[4] === "2" && c !== 0))) continue; // 19xx or 20xx
    if (out.length >= 8) break;
    out += ch;
  }
  return [out.slice(0, 2), out.slice(2, 4), out.slice(4, 8)].filter(Boolean).join("/");
}
