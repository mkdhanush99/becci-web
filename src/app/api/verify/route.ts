import { getMember, audit } from "@/lib/auth";
import { db } from "@/lib/db";
import { runVerification, type VerifyKind } from "@/lib/verify";

// Member-facing Udyam / GST / CIN verification inside the registration form (logged-in applicants only).
export async function POST(req: Request) {
  const m = await getMember();
  if (!m) return Response.json({ status: "Manual Verification Required", error: "Please log in to verify." }, { status: 401 });
  const { kind, value } = await req.json().catch(() => ({}));
  if (!["udyam", "gst", "cin"].includes(kind)) return Response.json({ error: "Bad request" }, { status: 400 });
  const today = await db.apiUsage.count({ where: { provider: "idspay", ip: m.id, at: { gt: new Date(Date.now() - 86400_000) } } });
  if (today >= 15) return Response.json({ status: "Manual Verification Required", error: "Daily verification limit reached." }, { status: 429 });
  const r = await runVerification(kind as VerifyKind, String(value || ""), m.id);
  await audit(m.id, `member-verify:${kind}`, `${String(value).toUpperCase()} → ${r.result ? "verified" : "failed"}`);
  if (!r.result) return Response.json({ status: "Verification Failed", error: r.error });
  return Response.json({ status: r.result.active ? "Verified" : `Verified — ${r.result.status}`, fields: r.result.fields, prefill: r.result.prefill });
}
