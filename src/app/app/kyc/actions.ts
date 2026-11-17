"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { digilockerStart } from "@/lib/idspay";

export async function startKyc(fd: FormData) {
  const m = await requireMember();
  if (!fd.get("consent")) redirect("/app/kyc?err=consent");
  const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  let url = "";
  try {
    const r = await digilockerStart(`${site}/app/kyc/done`);
    const d = r.data as { url?: string; kycUrl?: string; transactionId?: string } | null;
    await db.apiUsage.create({ data: { provider: "idspay", endpoint: "digilocker-url", key: m.id, ip: m.id, status: r.httpStatus, costPaise: 0 } });
    if (!r.ok || !d?.transactionId || !(d.kycUrl || d.url)) redirect("/app/kyc?err=start");
    const data = JSON.parse(m.data);
    data.kyc = { txn: d.transactionId, startedAt: new Date().toISOString(), consentAt: new Date().toISOString() };
    await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data) } });
    await audit(m.id, "kyc:start", m.id);
    url = d.kycUrl || d.url!;
  } catch (e) {
    if ((e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw e;
    redirect("/app/kyc?err=start");
  }
  // Only IDSpay-hosted pages are allowed as the hand-off target.
  if (!/^https:\/\/([a-z0-9-]+\.)*(idspay\.in|klr\.bz)\//.test(url)) redirect("/app/kyc?err=start");
  redirect(url);
}
