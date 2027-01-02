// What browsers would block (or did block) under the script policy in src/middleware.ts. Shown in Admin › Monitoring.
import { headers } from "next/headers";
import { clientIp } from "@/lib/client-ip";
import { recordError } from "@/lib/monitoring";

const seen = new Map<string, { n: number; at: number }>();
const origin = (u: string) => { try { const x = new URL(u); return ["http:", "https:"].includes(x.protocol) ? x.origin + x.pathname : x.protocol; } catch { return u.slice(0, 40); } };

export async function POST(req: Request) {
  const ip = clientIp(await headers()), now = Date.now(), s = seen.get(ip);
  const cur = s && now - s.at < 600_000 ? { n: s.n + 1, at: s.at } : { n: 1, at: now };
  seen.set(ip, cur);
  if (seen.size > 5000) seen.clear();
  if (cur.n > 20) return new Response(null, { status: 429 });
  const text = await req.text();
  if (text.length > 10_000) return new Response(null, { status: 413 });
  let r: Record<string, unknown> | undefined;
  try { r = (JSON.parse(text) as { "csp-report"?: Record<string, unknown> })["csp-report"]; } catch { /* not a report */ }
  if (!r) return new Response(null, { status: 400 });
  const blocked = origin(String(r["blocked-uri"] ?? "")), source = String(r["source-file"] ?? "");
  // Scripts added by the visitor's own browser extensions are not ours to fix.
  if (/^(chrome|moz|safari|safari-web|ms-browser)-extension/.test(blocked) || /-extension:/.test(source)) return new Response(null, { status: 204 });
  let route = ""; try { route = new URL(String(r["document-uri"])).pathname; } catch { /* no page address */ }
  await recordError({ source: "client", message: `Script policy: ${String(r["effective-directive"] ?? r["violated-directive"] ?? "").slice(0, 40)} ${blocked}`.slice(0, 300), route });
  return new Response(null, { status: 204 });
}
