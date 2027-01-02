"use server";
// Passport mutations (S1 configure, S4 share/revoke). Owner-only; every change is audited.
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { audit, requireMember } from "./auth";
import { emailMember } from "./email";
import { ensurePassport, getPassportView, passportUrl, slugFor, sourceOf } from "./passport";
import { sanitizeConfig } from "./passport-filter";
import type { PassportConfig } from "./passport-types";

const done = () => { revalidatePath("/passport", "layout"); revalidatePath("/p/[slug]", "page"); };

export async function savePassportConfig(config: PassportConfig) {
  const me = await requireMember();
  const p = await ensurePassport(me);
  const clean = sanitizeConfig(config, await sourceOf(me));
  await db.passport.update({ where: { id: p.id }, data: { config: JSON.stringify(clean) } });
  await audit(me.id, "passport.config", `passport ${p.id}`);
  done();
  return { ok: true as const };
}

/** "Regenerate link": new unguessable slug — old links and QR codes stop working immediately. */
export async function regeneratePassportLink() {
  const me = await requireMember();
  const p = await ensurePassport(me);
  for (let i = 0; i < 5; i++) {
    const slug = slugFor(me.name);
    try {
      await db.passport.update({ where: { id: p.id }, data: { slug, linkVersion: { increment: 1 } } });
      await audit(me.id, "passport.regenerate_link", `passport ${p.id} v${p.linkVersion + 1}`);
      await emailMember(me.id, "passportQr", { url: passportUrl(slug) }, { entity: `passport-link:${p.id}:v${p.linkVersion + 1}` });
      done();
      return { ok: true as const, link: passportUrl(slug) };
    } catch (e) { if (i === 4) throw e; }
  }
  return { ok: false as const };
}

export async function setPassportStatus(status: "live" | "hidden") {
  if (status !== "live" && status !== "hidden") return { ok: false as const };
  const me = await requireMember();
  const p = await ensurePassport(me);
  await db.passport.update({ where: { id: p.id }, data: { status } });
  await audit(me.id, `passport.${status}`, `passport ${p.id}`);
  if (p.status !== status) await emailMember(me.id, "passportUpdate", { change: status === "hidden" ? "Your Passport is now hidden. Anyone opening your link sees a “not available” page until you show it again." : "Your Passport is visible again to the audience you chose." }, { entity: `passport-status:${status}:${new Date().toISOString().slice(0, 16)}` });
  done();
  return { ok: true as const };
}

export async function setPassportAudience(audience: "public" | "members") {
  if (audience !== "public" && audience !== "members") return { ok: false as const };
  const me = await requireMember();
  const p = await ensurePassport(me);
  await db.passport.update({ where: { id: p.id }, data: { audience } });
  await audit(me.id, "passport.audience", `passport ${p.id} ${audience}`);
  done();
  return { ok: true as const };
}

/** S1 live preview (Public / Members tabs) — owner only, filtered server-side. */
export async function previewPassport(as: "public" | "member") {
  const me = await requireMember();
  const p = await ensurePassport(me);
  const r = await getPassportView(p.slug, { preview: as === "member" ? "member" : "public" });
  return r.kind === "view" ? r.view : null;
}

/** S4 "Allow public PDF download" — off by default; when on, visitors can download a PDF of the view they are allowed to see. */
export async function setPublicPdf(on: boolean) {
  const me = await requireMember();
  const p = await ensurePassport(me);
  await db.passport.update({ where: { id: p.id }, data: { publicPdf: on === true } });
  await audit(me.id, `passport.public_pdf_${on === true ? "on" : "off"}`, `passport ${p.id}`);
  done();
  return { ok: true as const };
}
