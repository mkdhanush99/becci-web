// Public health check for an external uptime monitor. Reveals nothing but up/down.
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.member.count({ take: 1 });
    return Response.json({ status: "ok", time: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ status: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
