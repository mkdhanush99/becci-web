"use server";
// Figma T4 Account settings — mobile change (a code to the current number, then one to the new number), email (a code to the
// current number first), sessions, communication, data requests.
import { cookies } from "next/headers";
import { saveMemberData } from "@/lib/save-json";
import { emailMember, sendEmail } from "@/lib/email";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, currentSessionId, issueOtp, requireMember, verifyOtpCode } from "@/lib/auth";
import { clearFresh, isFresh, setFresh } from "@/lib/fresh-code";
import { notify } from "@/lib/people";
import { emailConfirmed, sendConfirmLink, tokenOk } from "@/lib/email-confirm";
import { parseObj } from "@/lib/json-merge";

const MOBILE = /^[6-9]\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CHANGE = "becci_mobile_change";

const CONFIRM_FIRST = "Confirm it is you first: go back and ask for a code to your current number.";
const backTo = (v: FormDataEntryValue | null) => (v === "email" ? "/settings/email" : "/settings/mobile");

/** Step 1 of a mobile or email change: a code to the number the member signs in with now. */
export async function sendFreshCode(_: { error?: string } | null, fd: FormData) {
  const m = await requireMember();
  const err = await issueOtp(m.mobile);
  if (err && !err.startsWith("Please wait")) return { error: err };
  redirect(`${backTo(fd.get("for"))}?confirm=1`);
}
export async function checkFreshCode(_: { error?: string } | null, fd: FormData) {
  const m = await requireMember();
  const fail = await verifyOtpCode(m.mobile, String(fd.get("code") || "").replace(/\D/g, ""));
  if (fail) return { error: fail.message };
  await setFresh(m.mobile);
  redirect(backTo(fd.get("for")));
}

export async function startMobileChange(_: { error?: string } | null, fd: FormData) {
  const m = await requireMember();
  if (!(await isFresh(m.mobile))) return { error: CONFIRM_FIRST };
  const mobile = String(fd.get("mobile") || "").replace(/\D/g, "").slice(-10);
  if (!MOBILE.test(mobile)) return { error: "Mobile number must be 10 digits." };
  if (mobile === m.mobile) return { error: "This is already your mobile number." };
  // Same message whether or not the number is taken elsewhere would hide conflicts from the member; the number is
  // the login key, so we must refuse duplicates — without revealing whose account it is.
  if (await db.member.findUnique({ where: { mobile }, select: { id: true } })) return { error: "This number cannot be used. Contact BECCI support if it is yours." };
  const err = await issueOtp(mobile);
  if (err && !err.startsWith("Please wait")) return { error: err };
  (await cookies()).set(CHANGE, mobile, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 900 });
  redirect("/settings/mobile?step=code");
}

export async function confirmMobileChange(_: { error?: string } | null, fd: FormData) {
  const m = await requireMember();
  const mobile = (await cookies()).get(CHANGE)?.value;
  if (!mobile || !(await isFresh(m.mobile))) return { error: "Your request timed out. Start again." };
  const fail = await verifyOtpCode(mobile, String(fd.get("code") || "").replace(/\D/g, ""));
  if (fail) return { error: fail.message };
  if (await db.member.findUnique({ where: { mobile }, select: { id: true } })) return { error: "This number cannot be used. Contact BECCI support if it is yours." };
  await db.member.update({ where: { id: m.id }, data: { mobile } });
  (await cookies()).delete(CHANGE);
  await clearFresh();
  // Every other signed-in device has to sign in again with the new number.
  await db.session.updateMany({ where: { memberId: m.id, revokedAt: null, id: { not: (await currentSessionId()) ?? "" } }, data: { revokedAt: new Date() } });
  await audit(m.id, "account.mobile_changed", `member ${m.id}`);
  await emailMember(m.id, "mobileChanged", { masked: `+91 ${mobile.slice(0, 5)} •••${mobile.slice(8)}` }, { entity: `mobile:${mobile}` });
  await notify(m.id, "Mobile number changed", "If you did not do this, contact BECCI support immediately.", "/settings");
  redirect("/settings?done=mobile");
}

export async function updateEmail(_: { error?: string } | null, fd: FormData) {
  const m = await requireMember();
  const email = String(fd.get("email") || "").trim().toLowerCase().slice(0, 120);
  if (!EMAIL.test(email)) return { error: "Enter an email address like name@example.com." };
  if (email === m.email.trim().toLowerCase()) redirect("/settings/email");
  if (!(await isFresh(m.mobile))) return { error: CONFIRM_FIRST };
  const old = m.email;
  await db.member.update({ where: { id: m.id }, data: { email } });
  await sendConfirmLink({ ...m, email });
  await audit(m.id, "account.email_changed", `member ${m.id}`);
  // Security alert to the previous address and the new one.
  const masked = `${email[0]}•••••@${email.split("@")[1]}`;
  for (const to of [old, email].filter((x, i, a) => x && a.indexOf(x) === i)) await sendEmail("securityAlert", { email: to, name: m.name, memberId: m.id }, { name: m.name, event: "Your email address was changed", detail: `BECCI emails now go to ${masked}.` }, { idem: `email-changed:${m.id}:${to}:${email}` });
  await notify(m.id, "Email address changed", "If you did not do this, contact BECCI support immediately.", "/settings");
  redirect("/settings?done=email");
}

/** Settings › Email: send the confirmation link again. */
export async function resendConfirm() {
  const m = await requireMember();
  await sendConfirmLink(m);
  redirect("/settings/email?sent=1");
}

/** The member, signed in, confirms that the address on the account is theirs. */
export async function confirmEmail(fd: FormData) {
  const m = await requireMember();
  const t = String(fd.get("t") || "");
  if (tokenOk(m, t) && !emailConfirmed(m)) {
    await saveMemberData(m.id, m.data, { ...parseObj(m.data), emailConfirmed: { email: m.email, at: new Date().toISOString() } });
    await audit(m.id, "account.email_confirmed", `member ${m.id}`);
  }
  redirect(`/settings/email/confirm?t=${encodeURIComponent(t)}`);
}

export async function revokeSessions(fd: FormData) {
  const m = await requireMember();
  const id = String(fd.get("id") || "");
  const current = await currentSessionId();
  await db.session.updateMany({ where: { memberId: m.id, revokedAt: null, ...(id === "others" ? { id: { not: current ?? "" } } : { id, NOT: { id: current ?? "" } }) }, data: { revokedAt: new Date() } });
  await audit(m.id, id === "others" ? "session.revoke_others" : "session.revoke", `member ${m.id}`);
  revalidatePath("/settings/devices");
}

export async function updateCommunication(fd: FormData) {
  const m = await requireMember();
  const data = JSON.parse(m.data || "{}");
  data.reg = { ...(data.reg ?? {}), consentComms: fd.get("programmeUpdates") === "on" ? "on" : "" };
  data.reg.consentRecord = { ...(data.reg.consentRecord ?? {}), comms: data.reg.consentComms === "on", commsChangedAt: new Date().toISOString() };
  await saveMemberData(m.id, m.data, data);
  redirect("/settings?done=communication");
}

export async function requestDataAction(_: { error?: string } | null, fd: FormData) {
  const m = await requireMember();
  const kind = fd.get("kind") === "DELETE" ? "DELETE" : "DEACTIVATE";
  if (fd.get("confirm") !== "on") return { error: "Confirm that you understand what happens next." };
  if (await db.dataRequest.findFirst({ where: { memberId: m.id, status: "OPEN" } })) return { error: "You already have an open request. BECCI will contact you." };
  await db.dataRequest.create({ data: { memberId: m.id, kind, reason: String(fd.get("reason") || "").slice(0, 500) } });
  await audit(m.id, `account.${kind.toLowerCase()}_requested`, `member ${m.id}`);
  await notify(m.id, kind === "DELETE" ? "Deletion request received" : "Deactivation request received", "BECCI will review it within 30 days and contact you.", "/settings");
  redirect("/settings?done=request");
}

export type PushPrefs = { enabled: boolean; categories: { enquiries: boolean; membership: boolean; security: boolean } };

export async function savePushPrefs(prefs: PushPrefs) {
  const m = await requireMember();
  const data = JSON.parse(m.data || "{}");
  const cleanPrefs: PushPrefs = {
    enabled: !!prefs.enabled,
    categories: {
      enquiries: !!prefs.categories?.enquiries,
      membership: !!prefs.categories?.membership,
      security: !!prefs.categories?.security,
    },
  };
  data.bdp = { ...(data.bdp ?? {}), pushPrefs: cleanPrefs };
  await saveMemberData(m.id, m.data, data);
  await audit(m.id, cleanPrefs.enabled ? "push.enabled" : "push.disabled", `member ${m.id}`);
  revalidatePath("/settings/communication");
  return { ok: true as const, prefs: cleanPrefs };
}

/** Email preference centre: optional categories only; security, OTP, account and support emails cannot be turned off. */
export async function saveEmailPrefs(_: { ok?: boolean } | null, fd: FormData) {
  const m = await requireMember();
  const { PREF_CATEGORIES } = await import("@/lib/email/preferences");
  const data = JSON.parse(m.data || "{}");
  const categories = Object.fromEntries(PREF_CATEGORIES.filter((c) => !c.mandatory).map((c) => [c.key, fd.get(`c_${c.key}`) === "on"]));
  data.bdp = { ...(data.bdp ?? {}), emailPrefs: { categories, quietHours: fd.get("quietHours") === "on" } };
  await saveMemberData(m.id, m.data, data);
  await audit(m.id, "account.email_prefs", Object.entries(categories).filter(([, v]) => !v).map(([k]) => k).join(",") || "all on");
  revalidatePath("/settings/communication");
  return { ok: true };
}
