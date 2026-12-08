import "server-only";
// Shared POST handler for /api/verification/cin and /api/verification/udyam. Signed-in accounts only; same-origin
// JSON only; the response never contains credentials or the raw provider payload.
import { audit, getMember } from "@/lib/auth";
import { HTTP_FOR, type CheckResult } from "@/lib/verification-services/core";

const json = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function handleCheck(req: Request, field: string, verify: (v: unknown, actor: { id: string; role: string }) => Promise<CheckResult>) {
  const m = await getMember();
  if (!m) return json({ status: "unauthenticated", message: "Sign in to verify a registration." }, 401);
  if (!(req.headers.get("content-type") || "").includes("application/json")) return json({ status: "invalid_input", message: "Send JSON." }, 415);
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin && origin !== `https://${req.headers.get("host")}`) return json({ status: "forbidden", message: "Cross-site request refused." }, 403);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !(field in body)) return json({ status: "invalid_input", message: `Missing "${field}".` }, 400);
  const r = await verify(body[field], { id: m.id, role: m.role });
  if (r.status !== "invalid_input" && r.status !== "rate_limited") await audit(m.id, `verification.${r.type}`, `${r.number} → ${r.status}${r.cached ? " (reused)" : ""}`);
  return json(r, HTTP_FOR[r.status]);
}
