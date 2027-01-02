import "server-only";
// "Is it really you?" before a sign-in contact is changed: a code sent to the mobile number already on the account.
// The proof is a signed, httpOnly cookie tied to this one session and good for 15 minutes, so a stolen or forgotten
// open session alone cannot move the account to another phone or email.
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { currentSessionId } from "./auth";
import { otpSecret } from "./secrets";

const COOKIE = "becci_fresh", TTL = 15 * 60_000;
const sign = (sid: string, mobile: string, exp: number) => createHmac("sha256", otpSecret()).update(`fresh-code:${sid}:${mobile}:${exp}`).digest("base64url");

export async function setFresh(mobile: string) {
  const sid = await currentSessionId();
  if (!sid) return;
  const exp = Date.now() + TTL;
  (await cookies()).set(COOKIE, `${exp}.${sign(sid, mobile, exp)}`, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: TTL / 1000 });
}
export async function isFresh(mobile: string) {
  const [e, sig] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  const sid = await currentSessionId(), exp = Number(e);
  if (!sid || !sig || !Number.isInteger(exp) || exp < Date.now() || exp > Date.now() + TTL) return false;
  const a = Buffer.from(sig), b = Buffer.from(sign(sid, mobile, exp));
  return a.length === b.length && timingSafeEqual(a, b);
}
export const clearFresh = async () => { (await cookies()).delete(COOKIE); };
