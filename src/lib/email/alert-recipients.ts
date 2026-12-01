// Pure parser for ADMIN_ALERT_EMAILS ("group:a@x,b@y;group2:c@z;default:d@w").
export type AlertGroup = "membership" | "support" | "moderation" | "system";
export function recipientsFor(group: AlertGroup, raw = process.env.ADMIN_ALERT_EMAILS || ""): string[] {
  const map = Object.fromEntries(raw.split(";").map((p) => p.split(":")).filter((p) => p.length === 2).map(([k, v]) => [k.trim(), v.split(",").map((s) => s.trim()).filter(Boolean)]));
  return map[group]?.length ? map[group] : map.default ?? [];
}
