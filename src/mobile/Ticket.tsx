// Opportunity ticket (Home and Discover rails) and the deadline label shared with the Discover list.
// Real BECCI Engine fields only; the deadline is the record's own closing date.
import Link from "next/link";

export type TicketData = { id: string; kind: string; title: string; buyer: string; state: string; deadline: string; source: string; why?: string };

export function daysTo(deadline: string, today: string) {
  return Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5);
}
const KIND: Record<string, string> = { tender: "Tender", scheme: "Scheme", opportunity: "Opportunity" };
const day = (deadline: string) => new Date(`${deadline}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** Deadline as words, toned by urgency: closes today (red), within 7 days (amber), later (blue). */
export function DeadlinePill({ deadline, today }: { deadline: string; today: string }) {
  if (!deadline) return <span className="mx-pill mx-pill-muted">No closing date</span>;
  const d = daysTo(deadline, today);
  const [tone, text] = d < 0 ? ["mx-pill-muted", `Closed ${day(deadline)}`] : d === 0 ? ["mx-pill-err", "Closes today"] : d === 1 ? ["mx-pill-err", "Closes tomorrow"]
    : d <= 7 ? ["mx-pill-warn", `${d} days left`] : ["mx-pill-info", `Closes ${day(deadline)}`];
  return <span className={`mx-pill ${tone}`} data-countdown={d}>{text}</span>;
}

/** Compact date column for the Discover list: day number and month, toned like the pill. */
export function DateBlock({ deadline, today }: { deadline: string; today: string }) {
  if (!deadline) return <span className="flex w-14 shrink-0 flex-col items-center rounded-[14px] bg-[var(--mx-muted)] py-2 text-[#4A5568]"><span className="text-[12px] font-semibold uppercase">Open</span><span className="text-[12px]">no date</span></span>;
  const d = daysTo(deadline, today);
  const tone = d <= 1 ? "bg-[#F7E4E0] text-[#A23B2A]" : d <= 7 ? "bg-[#F6EEDB] text-[#8A6516]" : "bg-[#E6EDF5] text-[#174A78]";
  const dt = new Date(`${deadline}T00:00:00Z`);
  return (
    <span className={`flex w-14 shrink-0 flex-col items-center rounded-[14px] py-1.5 ${tone}`} data-countdown={d} aria-label={`Closes ${day(deadline)}`}>
      <span className="text-[12px] font-semibold uppercase leading-4">{dt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })}</span>
      <span className="serif num text-[24px] leading-7">{dt.getUTCDate()}</span>
    </span>
  );
}

export function Ticket({ t, today, i = 0, from = "/m" }: { t: TicketData; today: string; i?: number; from?: string }) {
  const d = t.deadline ? daysTo(t.deadline, today) : null;
  const rule = d === null ? "#D9E2EC" : d <= 1 ? "#A23B2A" : d <= 7 ? "#C6A15B" : "#174A78";
  return (
    <Link prefetch={false} href={`/discover/${t.id}?from=${from}`} className="ticket mx-card press flex h-full flex-col px-4 pt-4" data-ticket={t.kind} data-i={i}>
      <span className="urgency" style={{ background: rule }} aria-hidden />
      <span className="flex items-center justify-between gap-2">
        <DeadlinePill deadline={t.deadline} today={today} />
        <span className="over text-[#5E6878]">{KIND[t.kind] ?? "Record"}</span>
      </span>
      <span className="mt-3 line-clamp-3 text-[16px] font-semibold leading-[22px]">{t.title}</span>
      <span className="mt-1 mb-3 line-clamp-1 text-[15px] text-[#4A5568]">{t.buyer || "Buyer not listed"}</span>
      {t.why && <span className="mt-2 line-clamp-2 text-[14px] leading-5 text-[#7A5C22]">Matches: {t.why}</span>}
      <span className="perf mt-auto" aria-hidden />
      <span className="flex items-center justify-between gap-3 py-3 text-[13px] leading-4 text-[#5E6878]">
        <span className="line-clamp-1">{t.source || "Official source"}</span>
        <span className="shrink-0 font-semibold text-[#121826]">{t.state || "National"}</span>
      </span>
    </Link>
  );
}
