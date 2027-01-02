import { headers } from "next/headers";
import { clientIp, SITE_CAPS } from "@/lib/client-ip";
import { getMember, audit } from "@/lib/auth";
import { db } from "@/lib/db";
import { runVerification, type VerifyKind } from "@/lib/verify";
import { crossSite } from "@/lib/same-origin";

// Udyam / GST / CIN verification inside the application form. Works before login (mobile OTP is the
// last step), so it is limited per connection; logged-in applicants get a higher daily limit.
export async function POST(req: Request) {
  if (crossSite(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const { kind, value } = await req.json().catch(() => ({}));
  if (!["udyam", "gst", "cin"].includes(kind)) return Response.json({ error: "Bad request" }, { status: 400 });
  const m = await getMember();
  const ip = clientIp(await headers());
  const actor = m?.id ?? `anon:${ip}`;
  const [hour, day] = await Promise.all([
    db.apiUsage.count({ where: { provider: "idspay", ip: actor, at: { gt: new Date(Date.now() - 3600_000) } } }),
    db.apiUsage.count({ where: { provider: "idspay", ip: actor, at: { gt: new Date(Date.now() - 86400_000) } } }),
  ]);
  const site = m ? 0 : await db.apiUsage.count({ where: { provider: "idspay", ip: { startsWith: "anon:" }, at: { gt: new Date(Date.now() - 86400_000) } } });
  if (site >= SITE_CAPS.anonChecksDay() || (!m && hour >= 5) || day >= (m ? 15 : 15)) return Response.json({ status: "Manual Verification Required", error: "Verification limit reached. Please continue — our team will verify manually." }, { status: 429 });
  const r = await runVerification(kind as VerifyKind, String(value || ""), actor);
  await audit(actor, `applicant-verify:${kind}`, `${String(value).toUpperCase()} → ${r.result ? "verified" : "failed"}`);
  if (!r.result) return Response.json({ status: "Verification Failed", error: r.error });
  return Response.json({ status: r.result.active ? "Verified" : `Verified — ${r.result.status}`, fields: r.result.fields, prefill: r.result.prefill });
}
