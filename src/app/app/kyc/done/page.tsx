import { redirect } from "next/navigation";
import { requireMember, audit } from "@/lib/auth";
import { db } from "@/lib/db";
import { finishDigilocker } from "@/lib/digilocker";

// Return page from DigiLocker. We fetch the result server-side by our stored transaction id,
// keep a verified flag + date, and discard the rest (the details are never stored).
export default async function KycDone() {
  const m = await requireMember();
  const data = JSON.parse(m.data);
  if (!data.kyc?.startedAt && !data.kyc?.verified) redirect("/app/kyc");
  if (!data.kyc.verified) {
    const r = await finishDigilocker("kyc");
    if (!("prefill" in r)) redirect("/app/kyc?err=fetch");
    data.kyc = { verified: true, at: new Date().toISOString(), consentAt: data.kyc.consentAt };
    await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data) } });
    await audit(m.id, "kyc:verified", m.id);
  }
  redirect("/app/kyc");
}
