import { redirect } from "next/navigation";
import { requireMember, audit } from "@/lib/auth";
import { db } from "@/lib/db";
import { digilockerFetch } from "@/lib/idspay";

// Return page from DigiLocker. We fetch the result server-side by our stored transaction id,
// keep a verified flag + date, and discard the rest (fetchDetails payload isn't documented; never stored).
export default async function KycDone() {
  const m = await requireMember();
  const data = JSON.parse(m.data);
  const txn = data.kyc?.txn as string | undefined;
  if (!txn) redirect("/app/kyc");
  if (!data.kyc.verified) {
    let ok = false;
    try {
      const r = await digilockerFetch(txn);
      ok = r.ok;
      await db.apiUsage.create({ data: { provider: "idspay", endpoint: "digilocker-fetch", key: m.id, ip: m.id, status: r.httpStatus, costPaise: r.ok ? 230 : 0 } });
    } catch { ok = false; }
    if (!ok) redirect("/app/kyc?err=fetch");
    data.kyc = { verified: true, at: new Date().toISOString(), consentAt: data.kyc.consentAt };
    await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data) } });
    await audit(m.id, "kyc:verified", m.id);
  }
  redirect("/app/kyc");
}
