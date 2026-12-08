"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { startDigilocker } from "@/lib/digilocker";

export async function startKyc(fd: FormData) {
  const m = await requireMember();
  if (!fd.get("consent")) redirect("/app/kyc?err=consent");
  const r = await startDigilocker("/app/kyc/done", { flow: "kyc", key: m.id });
  if (!("url" in r)) redirect("/app/kyc?err=start");
  const data = JSON.parse(m.data);
  data.kyc = { startedAt: new Date().toISOString(), consentAt: new Date().toISOString() };
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data) } });
  await audit(m.id, "kyc:start", m.id);
  redirect(r.url);
}
