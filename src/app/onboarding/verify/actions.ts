"use server";
// Verify step (last): KYC via DigiLocker, community declaration + certificate, and (business owners) KYB.
import { redirect } from "next/navigation";
import { saveMemberData } from "@/lib/save-json";
import { audit, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { startDigilocker } from "@/lib/digilocker";
import { INDIAN_STATES } from "@/lib/regform";
import { OPEN, latestFor, submitCertificate } from "@/lib/community-verification";

export async function startOnboardingKyc(fd: FormData) {
  const m = await requireMember();
  if (!fd.get("dlConsent")) redirect("/onboarding/verify?dl=consent");
  const r = await startDigilocker("/onboarding/verify/digilocker", { flow: "onboard", key: m.id });
  if (!("url" in r)) redirect(`/onboarding/verify?dl=${r.error}`);
  await audit(m.id, "kyc:start", m.id);
  redirect(r.url);
}

const clean = (v: unknown, max = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function saveCommunity(_: string | null, fd: FormData): Promise<string | null> {
  const m = await requireMember();
  const state = clean(fd.get("state"));
  const communityId = clean(fd.get("communityId"), 20);
  const other = clean(fd.get("communityOther"));
  const doc = clean(fd.get("communityDoc"), 40);
  if (!INDIAN_STATES.includes(state)) return "Choose your state.";
  if (!communityId) return "Choose your community. If yours is not listed, choose Others.";
  if (communityId === "other" && !other) return "Type your community as declared.";
  let cid: number | null = null;
  if (communityId !== "other") {
    const code = ({ Telangana: "TG", "Andhra Pradesh": "AP" } as Record<string, string>)[state];
    const c = code ? await db.community.findFirst({ where: { id: Number(communityId), state: code, active: true } }) : null;
    if (!c) return "Selected community is not valid. Please search again.";
    cid = c.id;
  }
  if (doc) {
    const d = await db.document.findFirst({ where: { id: doc, memberId: m.id } });
    if (!d) return "Your certificate could not be found. Please upload it again.";
    if (d.kind !== "community_certificate") await db.document.update({ where: { id: d.id }, data: { kind: "community_certificate" } });
  }
  const data = JSON.parse(m.data || "{}");
  const reg = (data.reg ??= {});
  reg.state = state;
  reg.communityId = communityId; reg.communityName = clean(fd.get("communityName")); reg.communityOther = other;
  const declared = communityId === "other" ? other : reg.communityName;
  reg.communityDeclaration = { declaredAt: new Date().toISOString(), basis: "self-declared" };
  if (doc) reg.docs = { ...(reg.docs ?? {}), community_certificate: doc };
  await saveMemberData(m.id, m.data, data, { communityId: cid });
  await audit(m.id, "community.declare", m.id);
  // A certificate turns the declaration into a verification request for an officer. Without one, it stays a declaration.
  const certId: string | undefined = reg.docs?.community_certificate;
  const open = await latestFor(m.id);
  if (certId && (doc || (open && OPEN.includes(open.status as never) && open.declared !== declared))) {
    await submitCertificate(m, { communityId: cid, declared, state, docId: certId });
  }
  redirect("/onboarding/verify?community=1");
}
