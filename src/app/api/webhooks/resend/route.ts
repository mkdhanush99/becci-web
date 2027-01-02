// Resend delivery webhook (docs/BECCI_RESEND_PRO_CONFIGURATION.md). Signature verified before anything is read.
// Updates the delivery log; hard bounces and complaints suppress the address; failures alert the system group.
import { db } from "@/lib/db";
import { EVENT_STATUS, verifyWebhook } from "@/lib/email/webhook";
import { adminAlert } from "@/lib/email/admin-alerts";

export async function POST(req: Request) {
  const body = await req.text();
  const ok = verifyWebhook(process.env.RESEND_WEBHOOK_SECRET || "", { id: req.headers.get("svix-id"), timestamp: req.headers.get("svix-timestamp"), signature: req.headers.get("svix-signature") }, body);
  if (!ok) return new Response("invalid signature", { status: 401 });
  let evt: { type?: string; data?: { email_id?: string; to?: string[]; bounce?: { type?: string } } };
  try { evt = JSON.parse(body); } catch { return new Response("bad json", { status: 400 }); }
  const status = EVENT_STATUS[evt.type ?? ""];
  const id = evt.data?.email_id;
  if (!status || !id) return Response.json({ ignored: true });
  const log = await db.emailLog.findFirst({ where: { providerId: id } });
  if (log) {
    // Never move a final state backwards (e.g. a late "sent" after "delivered").
    const rank: Record<string, number> = { queued: 0, sent: 1, delayed: 2, delivered: 3, bounced: 4, complained: 4, failed: 4 };
    if ((rank[status] ?? 0) >= (rank[log.status] ?? 0)) await db.emailLog.update({ where: { id: log.id }, data: { status, detail: evt.data?.bounce?.type ?? "" } });
  }
  const permanentBounce = status === "bounced" && (evt.data?.bounce?.type ?? "Permanent") !== "Transient";
  if (permanentBounce || status === "complained") {
    for (const to of evt.data?.to ?? []) await db.emailSuppression.upsert({ where: { email: to.toLowerCase() }, update: {}, create: { email: to.toLowerCase(), reason: status === "complained" ? "complaint" : "bounce" } });
  }
  if (status === "bounced" || status === "failed") await adminAlert("system", "Email delivery failure", `${log?.template ?? "unknown template"} · ${status} · log #${log?.id ?? "?"}`, "/admin/communications", `delivery:${id}`);
  return Response.json({ ok: true });
}
