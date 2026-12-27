// Opportunity ticket (Home rail) and the countdown numeral shared with Discover. Real Engine fields only.
import Link from "next/link";

export type TicketData = { id: string; kind: string; title: string; buyer: string; state: string; deadline: string; source: string; why?: string };

export function daysTo(deadline: string, today: string) {
  return Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5);
}
const KIND: Record<string, string> = { tender: "Tender", scheme: "Scheme", opportunity: "Opportunity" };

export function Countdown({ deadline, today, size = 40 }: { deadline: string; today: string; size?: number }) {
  if (!deadline) return <span className="flex flex-col"><span className="serif text-[#5E6878]" style={{ fontSize: size * 0.55, lineHeight: 1.1 }}>Open</span><span className="text-[12px] font-medium text-[#5E6878]">no closing date</span></span>;
  const d = daysTo(deadline, today);
  const tone = d <= 0 ? "#A23B2A" : d <= 7 ? "#8A6516" : "#0A2352";
  const when = new Date(`${deadline}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <span className="flex flex-col" data-countdown={d}>
      <span className="serif num" style={{ fontSize: d <= 0 ? size * 0.62 : size, lineHeight: d <= 0 ? 1.6 : 1, color: tone }}>{d <= 0 ? "Today" : d}</span>
      <span className="mt-1 text-[12px] font-medium" style={{ color: tone }}>{d <= 0 ? when : `${d === 1 ? "day" : "days"} · ${when}`}</span>
    </span>
  );
}

export function Ticket({ t, today, i = 0 }: { t: TicketData; today: string; i?: number }) {
  return (
    <Link href={`/discover/${t.id}?from=/m`} className="press flex h-full min-h-[248px] flex-col rounded-[20px] bg-white p-5 shadow-[0_1px_2px_rgba(8,26,48,.06),0_8px_24px_rgba(8,26,48,.06)]" data-ticket={t.kind} data-i={i}>
      <span className="flex items-start justify-between gap-3">
        <Countdown deadline={t.deadline} today={today} />
        <span className="over rounded-full bg-[#E6EDF5] px-2.5 py-1 text-[#174A78]">{KIND[t.kind] ?? "Record"}</span>
      </span>
      <span className="mt-4 line-clamp-3 text-[16px] font-semibold leading-[22px]">{t.title}</span>
      <span className="mt-1 line-clamp-1 text-[14px] text-[#4A5568]">{t.buyer || "Buyer not listed"}</span>
      {t.why && <span className="mt-3 line-clamp-2 text-[13px] leading-[18px] text-[#7A5C22]">Why you: {t.why}</span>}
      <span className="mt-auto border-t border-dashed border-[#D9E2EC] pt-3 text-[12px] leading-4 text-[#5E6878]"><span className="line-clamp-1">{[t.source, t.state].filter(Boolean).join(" · ") || "Source on the record"}</span></span>
    </Link>
  );
}
