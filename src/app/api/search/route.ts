// Member-only global search. Signed-out requests get 401; results follow each page's own visibility rules (src/lib/search.ts).
import { getMember } from "@/lib/auth";
import { cleanQuery, searchPortal } from "@/lib/search";
import { getOff } from "@/lib/visibility-server";
import { linkOff } from "@/lib/visibility";
import { allow, tooMany } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const me = await getMember();
  if (!me || me.status === "OTP_PENDING") return Response.json({ error: "Sign in to search." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!allow(`search:${me.id}`, 60, 60_000)) return tooMany(30);
  const q = cleanQuery(new URL(req.url).searchParams.get("q"));
  if (!q) return Response.json({ q: "", hits: [] }, { headers: { "Cache-Control": "no-store" } });
  const off = await getOff();
  const hits = (await searchPortal(me, q)).filter((h) => !linkOff(h.href, off)); // nothing from switched-off features
  return Response.json({ q, hits }, { headers: { "Cache-Control": "private, no-store" } });
}
