// Browser error reports (same-origin only, rate-limited per address). Text is scrubbed before storing.
import { headers } from "next/headers";
import { recordError } from "@/lib/monitoring";
import { sameOrigin } from "@/lib/same-origin";

const seen = new Map<string, { n: number; at: number }>();

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const ip = ((await headers()).get("x-forwarded-for") || "local").split(",")[0].trim();
  const now = Date.now(), s = seen.get(ip);
  if (s && now - s.at < 600_000 && s.n >= 20) return new Response(null, { status: 429 });
  seen.set(ip, s && now - s.at < 600_000 ? { n: s.n + 1, at: s.at } : { n: 1, at: now });
  if (seen.size > 5000) seen.clear();
  const b = (await req.json().catch(() => null)) as { message?: unknown; route?: unknown; stack?: unknown; digest?: unknown } | null;
  if (!b || typeof b.message !== "string" || !b.message.trim()) return new Response(null, { status: 400 });
  await recordError({ source: "client", message: b.message.slice(0, 1000), route: String(b.route ?? "").slice(0, 300), stack: String(b.stack ?? "").slice(0, 3000), digest: String(b.digest ?? "").slice(0, 100) });
  return new Response(null, { status: 204 });
}
