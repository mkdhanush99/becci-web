// Entry-pass QR image (used in the ticket email and the member's pass page). Renders only a valid signed pass;
// the image holds a check-in reference, no personal details.
import QRCode from "qrcode";
import { parsePass, passUrl } from "@/lib/events";

export async function GET(req: Request) {
  const c = new URL(req.url).searchParams.get("c") ?? "";
  if (!parsePass(c)) return new Response("not found", { status: 404 });
  const png = await QRCode.toBuffer(passUrl(c), { type: "png", width: 360, margin: 2, errorCorrectionLevel: "M" });
  return new Response(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "private, max-age=86400" } });
}
