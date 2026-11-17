import { timingSafeEqual } from "node:crypto";
import { getMember } from "@/lib/auth";

// Reports the server's outbound IP (what IDSpay / SMS providers see) for API whitelisting.
// Admins, or a caller presenting OTP_SECRET in the x-ops-key header.
export async function GET(req: Request) {
  const key = Buffer.from(req.headers.get("x-ops-key") ?? "");
  const secret = Buffer.from(process.env.OTP_SECRET ?? "");
  const opsOk = secret.length > 0 && key.length === secret.length && timingSafeEqual(key, secret);
  const m = opsOk ? null : await getMember();
  if (!opsOk && m?.role !== "admin") return new Response("Forbidden", { status: 403 });
  const ips: Record<string, string> = {};
  for (const [name, url] of [["ipify", "https://api.ipify.org"], ["ifconfig", "https://ifconfig.me/ip"]] as const) {
    try { ips[name] = (await (await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) })).text()).trim(); } catch { ips[name] = "unreachable"; }
  }
  return Response.json(ips);
}
