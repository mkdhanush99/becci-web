// Cashfree webhook (notify_url and Dashboard → Developers → Webhooks, version 2025-01-01).
// The signature is checked on the raw body before anything is parsed. A success event never activates on its own:
// settleOrder re-fetches the order from Cashfree and acts only on order_status PAID. Answers 200 once a verified
// event is fully handled, 500 when it must be sent again, and 401 for an unverified one.
import { NextResponse } from "next/server";
import { verifyWebhook } from "@/lib/cashfree";
import { markAttempt, needsRetry, settleOrder } from "@/lib/membership-pay";

export const dynamic = "force-dynamic";

type Event = { type?: string; data?: { order?: { order_id?: string }; payment?: { payment_status?: string }; error_details?: { error_description?: string; error_reason?: string } } };

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhook(req.headers.get("x-webhook-timestamp"), raw, req.headers.get("x-webhook-signature"))) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  let ev: Event;
  try { ev = JSON.parse(raw); } catch { return NextResponse.json({ ok: true }); }
  const orderId = ev.data?.order?.order_id;
  if (!orderId || !orderId.startsWith("BECCI-MEM-")) return NextResponse.json({ ok: true });
  try {
    if (ev.type === "PAYMENT_SUCCESS_WEBHOOK") {
      // Paid, but the receipt or membership could not be saved: ask Cashfree to send it again.
      if (needsRetry(await settleOrder(orderId))) return NextResponse.json({ ok: false }, { status: 500 });
    }
    else if (ev.type === "PAYMENT_FAILED_WEBHOOK") await markAttempt(orderId, "FAILED", ev.data?.error_details?.error_description || ev.data?.error_details?.error_reason || "Payment failed");
    else if (ev.type === "PAYMENT_USER_DROPPED_WEBHOOK") await markAttempt(orderId, "USER_DROPPED", "Checkout closed before paying");
  } catch (e) {
    console.error("[cashfree] webhook handling failed", e instanceof Error ? e.message : "error");
    return NextResponse.json({ ok: false }, { status: 500 }); // Cashfree retries; settleOrder is idempotent
  }
  return NextResponse.json({ ok: true });
}
