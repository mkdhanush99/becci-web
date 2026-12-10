// Return from DigiLocker (verify step). Fetch once, server-side, then save only the demographic fields the profile uses
// (date of birth, gender, parent's name, address) and the fact that KYC was completed. Aadhaar number, photo and
// documents are never requested or stored.
import { NextResponse } from "next/server";
import { audit, getMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { finishDigilocker } from "@/lib/digilocker";
import { DISTRICTS, INDIAN_STATES } from "@/lib/regform";

export const dynamic = "force-dynamic";

const title = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
const squash = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
// Aadhaar district names often carry prefixes ("K.v. Rangareddy"); pick the longest form-list district contained in it.
function matchDistrict(list: string[], raw: string) {
  const r = squash(raw);
  if (!r) return "";
  return list.filter((d) => r === squash(d) || r.includes(squash(d))).sort((a, b) => b.length - a.length)[0] ?? "";
}

export async function GET(req: Request) {
  const base = new URL("/onboarding/verify", process.env.NEXT_PUBLIC_SITE_URL || req.url); // behind the host proxy req.url can be internal
  const m = await getMember();
  if (!m) return NextResponse.redirect(new URL("/sign-in", base), 303);
  const r = await finishDigilocker("onboard");
  if ("error" in r) { base.searchParams.set("dl", r.error); return NextResponse.redirect(base, 303); }
  const p = r.prefill;
  const state = INDIAN_STATES.find((s) => s.toLowerCase() === p.addrState.trim().toLowerCase()) ?? "";
  const district = state && DISTRICTS[state] ? matchDistrict(DISTRICTS[state], p.district) : title(p.district);
  const values: Record<string, string> = {
    parentName: title(p.relationName), dob: p.dob, gender: p.gender === "Transgender" ? "Others" : p.gender,
    address1: [p.house, p.street].filter(Boolean).join(", "), address2: p.landmark, city: title(p.city), pincode: p.pincode, state, district,
  };
  for (const k of Object.keys(values)) if (!values[k]) delete values[k];
  const data = JSON.parse(m.data || "{}");
  const at = new Date().toISOString();
  data.reg = { ...(data.reg ?? {}), ...values, kyc: { verified: true, at, via: "digilocker" } };
  data.kyc = { verified: true, at };
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data), ...(values.dob ? { dob: values.dob } : {}) } });
  await audit(m.id, "kyc:verified", m.id);
  base.searchParams.set("kyc", "1");
  return NextResponse.redirect(base, 303);
}
