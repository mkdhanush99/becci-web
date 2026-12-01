// S5 QR download for the signed-in owner. Encodes only the Passport URL.
import { getMember } from "@/lib/auth";
import { ensurePassport, passportQrPng, passportQrSvg, passportUrl } from "@/lib/passport";

export async function GET(req: Request) {
  const me = await getMember();
  if (!me) return new Response("Sign in required", { status: 401 });
  const p = await ensurePassport(me);
  const url = passportUrl(p.slug);
  const png = new URL(req.url).searchParams.get("format") === "png";
  const headers = { "Cache-Control": "private, no-store", "Content-Disposition": `attachment; filename="becci-passport-qr.${png ? "png" : "svg"}"` };
  return png
    ? new Response(new Uint8Array(await passportQrPng(url)), { headers: { ...headers, "Content-Type": "image/png" } })
    : new Response(await passportQrSvg(url), { headers: { ...headers, "Content-Type": "image/svg+xml" } });
}
