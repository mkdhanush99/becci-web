// Who may take part in the signature growth features (Opportunity Exchange, Consortium Builder, Impact Ledger).
// One isolated setting so BECCI can change it in one place. Current default (conservative, matching the Marketplace
// "active member = verified member" signal): any signed-in member may browse; only ACTIVE members may publish,
// respond, create or join consortiums and record outcomes. Requires BECCI confirmation (see the report).
export const GROWTH_POLICY = {
  browse: "signed_in",
  act: "active_member",
} as const;

type Who = { role: string; status: string };

export const mayAct = (m: Who) => m.role === "member" && m.status === "ACTIVE";
export const ACT_DENIED = "Only active BECCI members can do this. Your membership becomes active once BECCI approves it and the Secretariat activates it.";

/** India date (YYYY-MM-DD) for today or a given instant. */
export const istDate = (d: Date = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export const clip = (v: FormDataEntryValue | null | undefined, n: number) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, n);

export const inr = (n: number | null | undefined) => (n == null ? "—" : `₹${n.toLocaleString("en-IN")}`);
