export const REF_STATUS: Record<string, string> = {
  SUBMITTED: "Awaiting acknowledgement", ACKNOWLEDGED: "Acknowledged", CONTACTED: "Contact initiated",
  DISCUSSION: "Business discussion in progress", POSITIVE: "Positive opportunity", WON: "Business won / converted",
  NOT_CONVERTED: "Not converted", CLOSED: "Closed",
};
// Receiver may move forward from ACKNOWLEDGED; WON/NOT_CONVERTED end in CLOSED.
export const NEXT: Record<string, string[]> = {
  ACKNOWLEDGED: ["CONTACTED", "DISCUSSION", "POSITIVE", "WON", "NOT_CONVERTED"],
  CONTACTED: ["DISCUSSION", "POSITIVE", "WON", "NOT_CONVERTED"],
  DISCUSSION: ["POSITIVE", "WON", "NOT_CONVERTED"],
  POSITIVE: ["WON", "NOT_CONVERTED"],
  WON: ["CLOSED"], NOT_CONVERTED: ["CLOSED"],
};
export const POSITIVE_SET = ["POSITIVE", "WON"];

export const REF_STAGES: { key: string; label: string }[] = [
  { key: "SUBMITTED", label: "Submitted" },
  { key: "ACKNOWLEDGED", label: "Acknowledged" },
  { key: "CONTACTED", label: "Contacted" },
  { key: "DISCUSSION", label: "Discussion" },
  { key: "POSITIVE", label: "Positive" },
  { key: "WON", label: "Won / Lost" },
  { key: "CLOSED", label: "Closed" },
];

export const nextStatuses = (current: string): string[] =>
  current === "SUBMITTED" ? ["ACKNOWLEDGED"] : (NEXT[current] ?? []);

export const stageIndex = (status: string): number => {
  if (status === "NOT_CONVERTED") return 5;
  const i = REF_STAGES.findIndex((s) => s.key === status);
  return i >= 0 ? i : 0;
};

export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
