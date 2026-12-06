import { getMember } from "@/lib/auth";
import { typing } from "@/lib/dm";
import { sameOrigin } from "@/lib/same-origin";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const me = await getMember();
  if (!me) return Response.json({ error: "Sign in required" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { c?: unknown };
  await typing(me.id, String(b.c ?? ""));
  return new Response(null, { status: 204 });
}
