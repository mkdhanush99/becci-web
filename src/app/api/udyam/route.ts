import { headers } from "next/headers";
import { db } from "@/lib/db";
import { UDYAM_RE, verifyUdyam, mapUdyam } from "@/lib/idspay";

const COST_PAISE = 240; // ₹2.40 per successful hit (HTTP 200/422), excl. GST
const PER_IP_HOUR = 5;
const DAILY_CAP = Number(process.env.IDSPAY_DAILY_CAP || 200);
const CACHE_DAYS = 30;

export async function POST(req: Request) {
  const { udyam: raw } = await req.json().catch(() => ({ udyam: "" }));
  const udyam = String(raw || "").trim().toUpperCase();
  if (!UDYAM_RE.test(udyam)) return Response.json({ error: "Enter the Udyam number as UDYAM-XX-00-0000000." }, { status: 400 });

  // Cache: never pay twice for the same number.
  const cached = await db.apiUsage.findFirst({ where: { provider: "idspay", key: udyam, status: 200, at: { gt: new Date(Date.now() - CACHE_DAYS * 86400_000) } }, orderBy: { at: "desc" } });
  if (cached?.result) return Response.json(publicFields(JSON.parse(cached.result)));

  const ip = ((await headers()).get("x-forwarded-for") || "local").split(",")[0].trim();
  const [byIp, today] = await Promise.all([
    db.apiUsage.count({ where: { provider: "idspay", ip, at: { gt: new Date(Date.now() - 3600_000) } } }),
    db.apiUsage.count({ where: { provider: "idspay", at: { gt: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
  ]);
  if (byIp >= PER_IP_HOUR) return Response.json({ error: "Too many lookups. Please fill in the details manually." }, { status: 429 });
  if (today >= DAILY_CAP) return Response.json({ error: "Udyam lookup is busy today. Please fill in the details manually." }, { status: 429 });

  let status = 0, json: unknown = {};
  try { const r = await verifyUdyam(udyam); status = r.ok ? 200 : r.httpStatus; json = r.data; }
  catch (e) { console.error("IDSpay error:", (e as Error).message); return Response.json({ error: "Udyam lookup unavailable. Please fill in the details manually." }, { status: 502 }); }

  const info = status === 200 ? mapUdyam(json) : null; // public form gets only business fields below
  const ok = !!info?.enterpriseName;
  await db.apiUsage.create({ data: { provider: "idspay", endpoint: "udyam-basic", key: udyam, ip, status: ok ? 200 : status, costPaise: status === 200 || status === 422 ? COST_PAISE : 0, result: ok ? JSON.stringify(info) : "" } });
  if (!ok) {
    if (status === 200) console.error("IDSpay: 200 but no enterprise name mapped — check field mapping in src/lib/idspay.ts");
    return Response.json({ error: "Udyam number not found. Please check it or fill in manually." }, { status: 404 });
  }
  return Response.json(publicFields(info!));
}

// Social category / registration details are not sent back to the browser.
const publicFields = (i: NonNullable<ReturnType<typeof mapUdyam>>) => ({ enterpriseName: i.enterpriseName, enterpriseType: i.enterpriseType, majorActivity: i.majorActivity,
  constitution: i.constitution, incorporationDate: i.incorporationDate, nic: i.nic, address: i.address, district: i.district, state: i.state });
