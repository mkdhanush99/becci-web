// Save / remove this browser's push subscription for the signed-in member.
import { audit, getMember } from "@/lib/auth";
import { pushReady, removeSubscription, saveSubscription, validSubscription } from "@/lib/push";
import { sameOrigin } from "@/lib/same-origin";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const me = await getMember();
  if (!me) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!pushReady()) return Response.json({ error: "Push notifications are not switched on for this site yet." }, { status: 503 });
  const sub = validSubscription(await req.json().catch(() => null));
  if (!sub) return Response.json({ error: "Invalid subscription" }, { status: 400 });
  await saveSubscription(me.id, sub, req.headers.get("user-agent") || "");
  await audit(me.id, "push.subscribe", `member ${me.id}`);
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const me = await getMember();
  if (!me) return Response.json({ error: "Sign in required" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { endpoint?: unknown };
  await removeSubscription(me.id, String(b.endpoint ?? ""));
  await audit(me.id, "push.unsubscribe", `member ${me.id}`);
  return new Response(null, { status: 204 });
}
