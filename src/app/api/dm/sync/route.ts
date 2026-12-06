// One poll of an open chat: new messages, tick updates, typing and presence. Private: never cached.
import { getMember } from "@/lib/auth";
import { sync } from "@/lib/dm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const me = await getMember();
  if (!me) return Response.json({ error: "Sign in required" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const u = new URL(req.url);
  const n = (k: string) => Math.max(0, Math.floor(Number(u.searchParams.get(k)) || 0));
  const r = await sync(me.id, String(u.searchParams.get("c") || ""), n("after"), u.searchParams.get("v") === "1", n("before"));
  if (!r) return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}
