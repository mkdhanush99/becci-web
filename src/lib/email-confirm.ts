import "server-only";
// Email confirmation. A signed link goes to the address; it works only while signed in to the same account and only for
// that exact address, so a stranger who receives a mistyped email cannot confirm it. The result is kept in
// Member.data.emailConfirmed = { email, at }: changing the address un-confirms it by itself.
import { createHmac, timingSafeEqual } from "node:crypto";
import { parseObj } from "./json-merge";
import { otpSecret } from "./secrets";

const TTL = 48 * 3600_000;
type M = { id: string; name: string; email: string; data: string };
const norm = (e: string) => e.trim().toLowerCase();

export function emailConfirmed(m: Pick<M, "email" | "data">) {
  const c = parseObj(m.data).emailConfirmed as { email?: unknown } | undefined;
  return !!m.email && typeof c?.email === "string" && norm(c.email) === norm(m.email);
}
const sign = (id: string, email: string, exp: number) => createHmac("sha256", otpSecret()).update(`email-confirm:${id}:${norm(email)}:${exp}`).digest("base64url");
export const confirmToken = (m: Pick<M, "id" | "email">, exp = Date.now() + TTL) => `${exp}.${sign(m.id, m.email, exp)}`;
export function tokenOk(m: Pick<M, "id" | "email">, token: string) {
  const [e, sig] = String(token || "").split(".");
  const exp = Number(e);
  if (!m.email || !sig || !Number.isInteger(exp) || exp < Date.now()) return false;
  const a = Buffer.from(sig), b = Buffer.from(sign(m.id, m.email, exp));
  return a.length === b.length && timingSafeEqual(a, b);
}
/** Sends the confirmation link; at most one every 10 minutes for an address. Nothing is sent once it is confirmed. */
export async function sendConfirmLink(m: M) {
  if (!m.email || emailConfirmed(m)) return;
  const { sendEmail } = await import("./email"); // loaded here: lib/auth imports this file
  await sendEmail("confirmEmail", { email: m.email, name: m.name, memberId: m.id }, { name: m.name, path: `/settings/email/confirm?t=${confirmToken(m)}` }, { idem: `confirm-email:${m.id}:${norm(m.email)}:${Math.floor(Date.now() / 600_000)}` });
}
