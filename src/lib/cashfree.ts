// Cashfree Payment Gateway client (REST, no SDK). Server-only: the secret key never reaches the browser; the only
// value the browser receives is the short-lived payment_session_id. Payments are confirmed with the Get Order API.
// Env: CASHFREE_APP_ID, CASHFREE_SECRET_KEY, CASHFREE_ENV = sandbox | production (default sandbox).
import { createHmac, timingSafeEqual } from "node:crypto";

export const CF_API_VERSION = "2025-01-01";
export type CfMode = "sandbox" | "production";

export const cfMode = (): CfMode => (process.env.CASHFREE_ENV === "production" ? "production" : "sandbox");
export const cashfreeReady = () => !!(process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY);

// CASHFREE_BASE_URL exists only so tests can point at a local mock. HTTPS, or plain HTTP to this machine, only.
export function cfBase() {
  const b = process.env.CASHFREE_BASE_URL?.replace(/\/+$/, "");
  if (b) {
    if (/^https:\/\//.test(b) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(b + "/")) return b;
    throw new Error("CASHFREE_BASE_URL must use https");
  }
  return cfMode() === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg";
}

const headers = () => ({
  "x-client-id": process.env.CASHFREE_APP_ID ?? "",
  "x-client-secret": process.env.CASHFREE_SECRET_KEY ?? "",
  "x-api-version": CF_API_VERSION,
  "content-type": "application/json",
  accept: "application/json",
});

export class CashfreeError extends Error {
  constructor(public status: number, public code: string) { super(`Cashfree request failed: HTTP ${status}${code ? ` ${code}` : ""}`); }
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown, idem?: string): Promise<T> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15_000);
  try {
    const r = await fetch(`${cfBase()}${path}`, { method, headers: { ...headers(), ...(idem ? { "x-idempotency-key": idem } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal, cache: "no-store" });
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    // Only the HTTP status and Cashfree's error code are surfaced — never the body, which can echo customer data.
    if (!r.ok) throw new CashfreeError(r.status, typeof j.code === "string" ? j.code : "");
    return j as T;
  } finally { clearTimeout(t); }
}

export type CfOrder = { cf_order_id?: string | number; order_id: string; order_amount: number; order_currency: string; order_status: "ACTIVE" | "PAID" | "EXPIRED" | "TERMINATED" | "TERMINATION_REQUESTED" | string; payment_session_id?: string };
export type CfPayment = { cf_payment_id?: string | number; payment_status: string; payment_group?: string; payment_amount?: number; payment_completion_time?: string; payment_message?: string };

export function createOrder(o: { orderId: string; amount: number; customer: { id: string; phone: string; name: string; email?: string }; returnUrl: string; notifyUrl: string; note: string }) {
  return call<CfOrder>("POST", "/orders", {
    order_id: o.orderId,
    order_amount: o.amount,
    order_currency: "INR",
    customer_details: { customer_id: o.customer.id, customer_phone: o.customer.phone, customer_name: o.customer.name.slice(0, 100), ...(o.customer.email ? { customer_email: o.customer.email } : {}) },
    order_meta: { return_url: o.returnUrl, ...(o.notifyUrl.startsWith("https://") ? { notify_url: o.notifyUrl } : {}) },
    order_note: o.note.slice(0, 200),
  }, o.orderId);
}

export const fetchOrder = (orderId: string) => call<CfOrder>("GET", `/orders/${encodeURIComponent(orderId)}`);
export const fetchPayments = (orderId: string) => call<CfPayment[]>("GET", `/orders/${encodeURIComponent(orderId)}/payments`);

/** Webhooks older (or further ahead) than this are refused, so a captured delivery cannot be replayed later. */
export const WEBHOOK_MAX_AGE_MS = 5 * 60_000;

/** Webhook signature: base64(HMAC-SHA256(timestamp + rawBody, secret)), compared in constant time, within the age window. */
export function verifyWebhook(timestamp: string | null, rawBody: string, signature: string | null, secret = process.env.CASHFREE_SECRET_KEY ?? "", now = Date.now()) {
  if (!timestamp || !signature || !secret) return false;
  const t = Number(timestamp);
  if (!Number.isFinite(t) || t <= 0) return false;
  const ms = t < 1e12 ? t * 1000 : t; // Cashfree sends milliseconds; accept seconds too
  if (Math.abs(now - ms) > WEBHOOK_MAX_AGE_MS) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(timestamp + rawBody).digest("base64"));
  const got = Buffer.from(signature);
  return expected.length === got.length && timingSafeEqual(expected, got);
}
