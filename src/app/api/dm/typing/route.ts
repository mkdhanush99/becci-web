import { getMember } from "@/lib/auth";
import { typing } from "@/lib/dm";
import { sameOrigin } from "@/lib/same-origin";
import { allow, tooMany } from "@/lib/rate-limit";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const me = await getMember();
  if (!me) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!allow(`typing:${me.id}`, 60, 60_000)) return tooMany(10);
  const b = (await req.json().catch(() => ({}))) as { c?: unknown };
  await typing(me.id, String(b.c ?? ""));
  return new Response(null, { status: 204 });
}
