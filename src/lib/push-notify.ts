import "server-only";
// Every in-app notification also goes to the member's devices as a web push, when they have subscribed a device and
// have that category switched on (Settings → Communication). Lock screens are public, so the push carries the
// notification's title and a neutral line — never its body, contact details or amounts.
import { db } from "./db";
import { pushReady, pushTo } from "./push";

type Cat = "enquiries" | "membership" | "security" | "other";
export function pushCategory(title: string): Cat {
  if (/sign(ed)? in|device|mobile number|security|recovery|password|otp/i.test(title)) return "security";
  if (/enquir|message|reply|buyer|response/i.test(title)) return "enquiries";
  if (/member|approv|payment|renew|certificate|verif|kyc|kyb|application|welcome|birthday/i.test(title)) return "membership";
  return "other";
}

export async function pushNotification(n: { id: string | number; memberId: string; title: string; link: string }) {
  if (!pushReady()) return;
  // Direct messages already push on their own (src/lib/dm.ts); never alert twice for one message.
  if (n.link.startsWith("/messages")) return;
  if (!(await db.pushSubscription.count({ where: { memberId: n.memberId } }))) return;
  const m = await db.member.findUnique({ where: { id: n.memberId }, select: { data: true } });
  let prefs: { enabled?: boolean; categories?: Record<string, boolean> } | undefined;
  try { prefs = JSON.parse(m?.data || "{}").bdp?.pushPrefs; } catch { prefs = undefined; }
  // A subscribed device with no saved preferences gets everything; a paused device or a switched-off category gets nothing.
  if (prefs && prefs.enabled === false) return;
  const cat = pushCategory(n.title);
  if (cat !== "other" && prefs?.categories && prefs.categories[cat] === false) return;
  const url = n.link && n.link.startsWith("/") && !n.link.startsWith("//") ? n.link : "/notifications";
  await pushTo(n.memberId, { title: n.title.slice(0, 120), body: "Tap to open in BECCI", url, tag: `note-${n.id}` });
}
