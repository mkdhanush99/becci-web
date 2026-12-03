// One date style across the member portal and admin console (design audit F22). Money: `inr` in ./referrals.
const TZ = "Asia/Kolkata";
type D = Date | string | number | null | undefined;
const d = (v: D) => (v == null || v === "" ? null : v instanceof Date ? v : new Date(v));

/** "2 Dec 2026" */
export function day(v: D) { const x = d(v); return x && !isNaN(+x) ? x.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }) : "—"; }
/** "2 Dec 2026, 05:02" — records and logs */
export function when(v: D) { const x = d(v); return x && !isNaN(+x) ? `${day(x)}, ${x.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ })}` : "—"; }
/** "17 h", "3 d", "12 min" — only for waiting times */
export function ago(v: D, now = Date.now()) {
  const x = d(v); if (!x || isNaN(+x)) return "—";
  const m = Math.max(0, Math.round((now - +x) / 60000));
  return m < 1 ? "just now" : m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`;
}
