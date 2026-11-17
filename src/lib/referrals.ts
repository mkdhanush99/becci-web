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
