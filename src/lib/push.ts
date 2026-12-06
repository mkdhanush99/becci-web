import "server-only";
// Web Push (browser notifications). Keys come only from the environment:
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto: or https: contact)
// Without them push is off and the portal says so. Payloads never carry message text (lock screens are public).
import { mkdirSync, writeFileSync } from "node:fs";
import webpush from "web-push";
import { db } from "./db";

export type PushPayload = { title: string; body: string; url: string; tag: string };

const capture = () => process.env.PUSH_TRANSPORT === "capture" && process.env.APP_ENV !== "production";
export const pushPublicKey = () => process.env.VAPID_PUBLIC_KEY || "";
export const pushReady = () => capture() || (!!process.env.VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY && /^(mailto:|https:)/.test(process.env.VAPID_SUBJECT || ""));

let configured = false;
function configure() {
  if (configured) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT!, process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  configured = true;
}

const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;
export function validSubscription(s: unknown): { endpoint: string; p256dh: string; auth: string } | null {
  const x = s as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = typeof x?.endpoint === "string" ? x.endpoint : "";
  const p256dh = typeof x?.keys?.p256dh === "string" ? x.keys.p256dh : "";
  const auth = typeof x?.keys?.auth === "string" ? x.keys.auth : "";
  try {
    const u = new URL(endpoint);
    if (u.protocol !== "https:" || endpoint.length > 1000) return null;
  } catch { return null; }
  if (!B64URL.test(p256dh) || p256dh.length > 200 || !B64URL.test(auth) || auth.length > 60) return null;
  return { endpoint, p256dh, auth };
}

export async function saveSubscription(memberId: string, sub: { endpoint: string; p256dh: string; auth: string }, device: string) {
  await db.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: { memberId, ...sub, device: device.slice(0, 200) },
    update: { memberId, p256dh: sub.p256dh, auth: sub.auth, device: device.slice(0, 200), failures: 0 },
  });
}

export async function removeSubscription(memberId: string, endpoint: string) {
  await db.pushSubscription.deleteMany({ where: { memberId, endpoint } });
}

/** Sends to every device of the member. Dead subscriptions (404/410) are removed; nothing is logged about content. */
export async function pushTo(memberId: string, payload: PushPayload) {
  if (!pushReady()) return { sent: 0 };
  const subs = await db.pushSubscription.findMany({ where: { memberId } });
  if (!subs.length) return { sent: 0 };
  if (capture()) {
    const dir = process.env.PUSH_CAPTURE_DIR || "/tmp/becci-push";
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/${Date.now()}-${memberId}.json`, JSON.stringify({ memberId, devices: subs.length, ...payload }));
    return { sent: subs.length };
  }
  configure();
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: "high", timeout: 5000 });
      sent++;
      await db.pushSubscription.update({ where: { id: s.id }, data: { lastOkAt: new Date(), failures: 0 } });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410 || s.failures >= 9) await db.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
      else await db.pushSubscription.update({ where: { id: s.id }, data: { failures: { increment: 1 } } }).catch(() => {});
    }
  }));
  return { sent };
}
