"use server";
import { redirect } from "next/navigation";
import { saveMemberData } from "@/lib/save-json";
import { audit, requireMember } from "@/lib/auth";
import { startDigilocker } from "@/lib/digilocker";

export async function startKyc(fd: FormData) {
  const m = await requireMember();
  if (!fd.get("consent")) redirect("/app/kyc?err=consent");
  const r = await startDigilocker("/app/kyc/done", { flow: "kyc", key: m.id });
  if (!("url" in r)) redirect("/app/kyc?err=start");
  const data = JSON.parse(m.data);
  data.kyc = { startedAt: new Date().toISOString(), consentAt: new Date().toISOString() };
  await saveMemberData(m.id, m.data, data);
  await audit(m.id, "kyc:start", m.id);
  redirect(r.url);
}
