import { getMember } from "@/lib/auth";
import { inbox, touch } from "@/lib/dm";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getMember();
  if (!me) return Response.json({ error: "Sign in required" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  await touch(me.id);
  return Response.json({ chats: await inbox(me.id) }, { headers: { "Cache-Control": "no-store" } });
}
