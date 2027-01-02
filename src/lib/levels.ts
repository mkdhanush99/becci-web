// Membership levels (BECCI membership policy): Free registration → Affiliate (₹999/yr) → Associate (₹9,999 lifetime
// + ₹500/yr maintenance) → Biz Connect (₹25,000/yr, includes Associate-level privileges). Pure: safe on client and server.
// Which level each member section needs is set in System configuration (AppSetting "levels"); these are the defaults.
export const LEVELS = ["free", "affiliate", "associate", "bizconnect"] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, string> = { free: "Free registration", affiliate: "Affiliate", associate: "Associate", bizconnect: "Biz Connect" };
export const LEVEL_SHORT: Record<Level, string> = { free: "All members", affiliate: "Affiliate and above", associate: "Associate and above", bizconnect: "Biz Connect only" };
export const levelRank = (l: Level) => LEVELS.indexOf(l);
export const isLevel = (v: unknown): v is Level => typeof v === "string" && (LEVELS as readonly string[]).includes(v);
export const LEVELS_KEY = "levels";

/** Policy defaults: quotations and invoices for paid members; structured networking for Biz Connect. */
export const DEFAULT_LEVELS: Readonly<Record<string, Level>> = {
  "/invoices": "affiliate", "/quotes": "affiliate",
  "/referrals": "bizconnect", "/requirements": "bizconnect", "/networking": "bizconnect", "/visitors": "bizconnect",
};

/** Where a member at `level` goes to reach `need`. */
export const upgradeHref = (need: Level) => (need === "bizconnect" ? "/biz-connect/apply" : "/upgrade");
