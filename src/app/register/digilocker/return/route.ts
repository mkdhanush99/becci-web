// Return from DigiLocker. Fetch the details once (server-side, by the client_id kept in an httpOnly cookie), map only the
// demographic fields the registration form asks for, and hand them to the form in a 2-minute httpOnly cookie scoped to
// /register/details. Aadhaar number, photo and documents are never requested or stored.
import { NextResponse } from "next/server";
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
  const base = new URL("/register/details", process.env.NEXT_PUBLIC_SITE_URL || req.url); // behind the host proxy req.url can be internal
  const r = await finishDigilocker("register");
  if ("error" in r) { base.searchParams.set("dl", r.error); return NextResponse.redirect(base, 303); }
  const p = r.prefill;
  const state = INDIAN_STATES.find((s) => s.toLowerCase() === p.addrState.trim().toLowerCase()) ?? "";
  const district = state && DISTRICTS[state] ? matchDistrict(DISTRICTS[state], p.district) : title(p.district);
  const values: Record<string, string> = {
    firstName: title(p.firstName), lastName: p.lastName === p.firstName ? "" : title(p.lastName), parentName: title(p.relationName),
    dob: p.dob, gender: p.gender === "Transgender" ? "Other" : p.gender,
    address1: [p.house, p.street].filter(Boolean).join(", "), address2: p.landmark, city: title(p.city), pincode: p.pincode, state, district,
  };
  for (const k of Object.keys(values)) if (!values[k]) delete values[k];
  base.searchParams.set("from", "digilocker");
  const res = NextResponse.redirect(base, 303);
  res.cookies.set("becci_dl_prefill", Buffer.from(JSON.stringify(values)).toString("base64url"), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/register/details", maxAge: 120,
  });
  return res;
}
