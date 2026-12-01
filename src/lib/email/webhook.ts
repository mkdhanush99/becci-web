// Resend webhooks are signed with Svix: HMAC-SHA256 over `${svix-id}.${svix-timestamp}.${body}` using the
// base64 secret after the "whsec_" prefix. Pure, unit-tested (scripts/test-email.ts).
import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyWebhook(secret: string, headers: { id?: string | null; timestamp?: string | null; signature?: string | null }, body: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
  const { id, timestamp, signature } = headers;
  if (!secret || !id || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300) return false; // replay window: 5 minutes
  const key = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  return signature.split(" ").some((part) => {
    const [ver, sig] = part.split(",");
    if (ver !== "v1" || !sig) return false;
    const got = Buffer.from(sig, "base64");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

export const EVENT_STATUS: Record<string, string> = {
  "email.sent": "sent", "email.delivered": "delivered", "email.delivery_delayed": "delayed",
  "email.bounced": "bounced", "email.complained": "complained", "email.failed": "failed",
};
