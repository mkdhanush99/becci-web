// Consortium Builder rules. Pure module (no server imports), unit-tested in scripts/test-growth.ts.
// Participation is voluntary. Nothing here creates a financial commitment, a contract or a payment.

export const CON_STATUS = {
  draft: "Draft", open: "Open for participants", forming: "Formation in progress", formed: "Formed",
  completed: "Completed", cancelled: "Cancelled", suspended: "Suspended",
} as const;
export type ConStatus = keyof typeof CON_STATUS;
export const CON_TONE: Record<ConStatus, "neutral" | "info" | "success" | "warning" | "error"> = {
  draft: "neutral", open: "info", forming: "info", formed: "success", completed: "success", cancelled: "neutral", suspended: "error",
};

export const PART_STATUS = { invited: "Invited", requested: "Asked to join", accepted: "Participant", declined: "Declined", left: "Left", removed: "Removed" } as const;
export type PartStatus = keyof typeof PART_STATUS;

/** Statuses in which participants can still be invited, ask to join, be accepted or removed. */
export const RECRUITING: ConStatus[] = ["draft", "open", "forming"];
/** Listed to other members (only when visibility is "open"). */
export const LISTED: ConStatus[] = ["open", "forming"];

export const LEAD_MOVES: Partial<Record<ConStatus, ConStatus[]>> = {
  draft: ["open", "cancelled"],
  open: ["forming", "formed", "cancelled"],
  forming: ["open", "formed", "cancelled"],
  formed: ["completed", "cancelled"],
};
export const MOD_MOVES: Partial<Record<ConStatus, ConStatus[]>> = { open: ["suspended"], forming: ["suspended"], formed: ["suspended"], suspended: ["open"] };
export const LEAD_LABEL: Partial<Record<ConStatus, string>> = {
  open: "Open for participants", forming: "Mark formation in progress", formed: "Mark as formed", completed: "Mark as completed", cancelled: "Cancel consortium",
};

/** A consortium is formed only with at least one accepted participant besides the lead. */
export function canMove(from: ConStatus, to: ConStatus, acceptedOthers: number): string | null {
  if (!LEAD_MOVES[from]?.includes(to)) return "That change is not possible from the current status. Reload the page.";
  if (to === "formed" && acceptedOthers < 1) return "At least one other member must accept before the consortium is formed.";
  return null;
}

export type Viewer = { id: string; active: boolean; part?: { status: string } | null };
/** Can this member see the consortium page at all? */
export function canSeeConsortium(c: { leadId: string; status: string; visibility: string }, v: Viewer): boolean {
  if (c.leadId === v.id) return true;
  if (v.part && ["invited", "requested", "accepted", "left"].includes(v.part.status)) return true;
  return c.visibility === "open" && LISTED.includes(c.status as ConStatus) && v.active;
}

export type ConInput = { name: string; purpose: string; capabilities: string[]; coverage: string; timeline: string; visibility: string };
export function checkConsortium(i: ConInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (i.name.length < 4) e.name = "Give the consortium a name of at least 4 characters.";
  if (i.purpose.length < 40) e.purpose = "Describe the purpose in at least 40 characters.";
  if (!i.capabilities.length) e.capabilities = "List at least one capability the consortium needs.";
  if (i.capabilities.length > 12) e.capabilities = "List at most 12 capabilities.";
  if (!["open", "invite"].includes(i.visibility)) e.visibility = "Choose who can see it.";
  if (/\b[6-9]\d{9}\b/.test(i.purpose) || /[\w.+-]+@[\w-]+\.[\w.]+/.test(i.purpose)) e.purpose = "Remove phone numbers and email addresses.";
  return e;
}

export const parseCaps = (s: string): string[] => { try { const v = JSON.parse(s || "[]"); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
export const splitCaps = (s: string) => [...new Set(s.split(/\n|,/).map((x) => x.trim().slice(0, 80)).filter(Boolean))];

export const NO_COMMITMENT = "Joining is voluntary. It creates no contract, payment or financial commitment, and BECCI does not guarantee any consortium's performance. Participants agree and sign their own agreements outside BECCI.";
