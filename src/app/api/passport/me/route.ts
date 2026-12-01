// GET /api/passport/me — S0 hub + S1 config for the signed-in owner.
// POST /api/passport/me — { action: "config" | "regenerate" | "status" | "audience", ... } (same logic as the server actions).
import { getMember } from "@/lib/auth";
import { getPassportConfig, getPassportHub } from "@/lib/passport";
import { regeneratePassportLink, savePassportConfig, setPassportAudience, setPassportStatus } from "@/lib/passport-actions";

const noStore = { "Cache-Control": "private, no-store" };
const sameOrigin = (req: Request) => { const o = req.headers.get("origin"); return !o || o === new URL(req.url).origin; };

export async function GET() {
  if (!(await getMember())) return Response.json({ error: "Sign in required" }, { status: 401, headers: noStore });
  const [hub, config] = await Promise.all([getPassportHub(), getPassportConfig()]);
  return Response.json({ hub, config }, { headers: noStore });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  if (!(await getMember())) return Response.json({ error: "Sign in required" }, { status: 401, headers: noStore });
  const body = await req.json().catch(() => ({}));
  switch (body?.action) {
    case "config": return Response.json(await savePassportConfig(body.config), { headers: noStore });
    case "regenerate": return Response.json(await regeneratePassportLink(), { headers: noStore });
    case "status": return Response.json(await setPassportStatus(body.status), { headers: noStore });
    case "audience": return Response.json(await setPassportAudience(body.audience), { headers: noStore });
    default: return Response.json({ error: "Unknown action" }, { status: 400, headers: noStore });
  }
}
