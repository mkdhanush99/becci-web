"use server";
// Q1 send. The target comes from the Passport the sender can see (server-checked), never from the form.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getMember } from "@/lib/auth";
import { getPassportView } from "@/lib/passport";
import { createEnquiry, enquiryLimit, sourceHash, validateEnquiry, type EnquiryInput, type FieldErrors } from "@/lib/enquiries";

export type EnqState = { errors?: FieldErrors; limit?: string; failed?: string; values?: Partial<Record<keyof EnquiryInput, string>> } | null;

export async function sendEnquiry(slug: string, _: EnqState, fd: FormData): Promise<EnqState> {
  const s = (k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
  const i: EnquiryInput = { name: s("name", 80), business: s("business", 120), email: s("email", 160), type: s("type", 20), about: s("about", 160), subject: s("subject", 120), message: s("message", 1000), consent: fd.get("consent") === "on", website: s("website", 200) };
  const values = { ...i, consent: i.consent ? "on" : "" };
  const r = await getPassportView(slug);
  if (r.kind !== "view" || r.view.status !== "live" || !r.view.enquiryHref) return { failed: "This Passport is not accepting enquiries right now.", values };
  if (r.owner) return { failed: "This is your own Passport. Enquiries you receive are in Enquiries.", values };
  const options = (r.view.catalogue?.items ?? []).map((x) => x.name);
  const errors = validateEnquiry(i, options);
  if (Object.keys(errors).length) return { errors, values };
  const p = await db.passport.findUnique({ where: { slug }, select: { memberId: true } });
  if (!p) return { failed: "This Passport is not accepting enquiries right now.", values };
  const ip = ((await headers()).get("x-forwarded-for") || "local").split(",")[0].trim();
  const hash = sourceHash(ip);
  // Honeypot: a field people never see. Bots that fill it get no record and no delivery.
  if (i.website) redirect(`/p/${slug}/enquire/sent`);
  const wait = await enquiryLimit(hash, i.email.toLowerCase(), p.memberId);
  if (wait) return { limit: wait >= 60 * 24 ? "You have sent the most enquiries allowed today from this email address. Try again tomorrow." : `You can send more in ${wait} minute${wait === 1 ? "" : "s"}. This protects members from spam.`, values };
  const me = await getMember();
  const e = await createEnquiry(p.memberId, i, hash, me?.role === "member" ? me.id : null);
  redirect(`/p/${slug}/enquire/sent?ref=${e.ref}`);
}
