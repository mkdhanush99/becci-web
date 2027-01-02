import "server-only";
import { avatarUrl } from "./avatar";
import { myRefCode, refLink, site as refSite } from "./member-referral";
// Digital Passport data service (M11). Pages read data only through these functions.
// All privacy filtering happens here (via passport-filter) before data reaches any component.
import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { db } from "./db";
import { audit, getMember, requireMember } from "./auth";
import { emailMember } from "./email";
import { renderPassportPdf } from "./pdf/passport-pdf";
import { primaryBusiness } from "./business-server";
import { SECTION_ADD, buildView, configFor, sourceOf as sourceOfRow, type Audience, type MemberSourceRow, type StoredConfig } from "./passport-filter";
/** Member + primary business → filter input. */
export async function sourceOf(m: MemberRow) {
  const b = await primaryBusiness(m.id);
  const items = b ? await db.catalogueItem.findMany({ where: { businessId: b.id, visibility: { not: "private" } }, orderBy: { position: "asc" } }) : [];
  return { ...sourceOfRow(m, b, items), photoUrl: avatarUrl(m.id, m.data) };
}
import type { PassportConfig, PassportHub, PassportView } from "./passport-types";

type MemberRow = MemberSourceRow & { id: string; status: string };
type PassportRow = { id: string; memberId: string; slug: string; status: string; audience: string; linkVersion: number; config: string; lastPdfAt: Date | null; pdfPages: number | null; pdfVersion: number; publicPdf: boolean; updatedAt: Date };

export type PassportLookup =
  | { kind: "view"; view: PassportView; owner: boolean }
  | { kind: "members-only" }
  | { kind: "not-available" };

const GONE = ["REJECTED", "CANCELLED", "EXPIRED", "OTP_PENDING", "DRAFT"];

export function passportUrl(slug: string) {
  const base = process.env.PASSPORT_BASE_URL || `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/p`;
  return `${base.replace(/\/$/, "")}/${slug}`;
}

/** QR encodes only the Passport URL. Dependency: `qrcode` (MIT) — see DECISIONS.md. */
export async function passportQrSvg(url: string) {
  return QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 2, color: { dark: "#000000", light: "#ffffff" } });
}
export async function passportQrPng(url: string, width = 1024) {
  return QRCode.toBuffer(url, { type: "png", errorCorrectionLevel: "M", margin: 2, width });
}

const ALPHA = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o/1/l/i
/** `{first-last}-{6 random chars}`: unguessable suffix (≈30 bits); a new suffix is drawn on revoke. */
export function slugFor(name: string) {
  const base = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().split(/\s+/).slice(0, 2).join("-").slice(0, 32) || "member";
  return `${base}-${Array.from(randomBytes(6), (b) => ALPHA[b % ALPHA.length]).join("")}`;
}

const cfgOf = (p: PassportRow): StoredConfig => { try { return JSON.parse(p.config || "{}"); } catch { return {}; } };

export async function ensurePassport(m: { id: string; name: string; status?: string; tempNo?: number | null }): Promise<PassportRow> {
  const found = await db.passport.findUnique({ where: { memberId: m.id } });
  if (found) return found;
  for (let i = 0; i < 5; i++) {
    try {
      const row = await db.passport.create({ data: { memberId: m.id, slug: slugFor(m.name) } });
      // "Passport published" — once per member (idempotent on the passport id), only for a registered, active account.
      if (m.tempNo && m.status && !GONE.includes(m.status) && m.status !== "HOLD") await emailMember(m.id, "passportLive", { url: passportUrl(row.slug), qrUrl: `${(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "")}/passport`, audience: "Anyone with the link (Public view)" }, { entity: `passport-live:${row.id}` });
      return row;
    }
    catch (e) {
      const raced = await db.passport.findUnique({ where: { memberId: m.id } }); // concurrent first request created it
      if (raced) return raced;
      if (i === 4) throw e; // else slug collision: retry with a new suffix
    }
  }
  throw new Error("Could not create Passport");
}

function statusOf(m: MemberRow, p: PassportRow): PassportView["status"] {
  if (m.status === "HOLD") return "suspended";
  if (!m.tempNo || GONE.includes(m.status)) return "revoked";
  return p.status === "hidden" ? "hidden" : "live";
}

async function assemble(m: MemberRow, p: PassportRow, audience: Audience) {
  const built = buildView(await sourceOf(m), cfgOf(p), audience);
  const url = passportUrl(p.slug);
  const status = statusOf(m, p);
  const view: PassportView = { ...built.view, status, slug: p.slug, url, qrSvg: await passportQrSvg(url) };
  // Enquiries (Q1) go through BECCI: a live Passport offers the form, and each public product links to it.
  if (status === "live") {
    const enquire = `/p/${p.slug}/enquire`;
    view.enquiryHref = enquire;
    if (view.catalogue) view.catalogue = { ...view.catalogue, items: view.catalogue.items.map((it) => ({ ...it, enquireHref: `${enquire}?about=${encodeURIComponent(it.name)}` })) };
  }
  return { view, built };
}

/**
 * Public/member Passport by slug. Audience is decided by the server from the session, never by the client.
 * `preview` is honoured only for the owner (S1 live preview, S3 member preview).
 */
export async function getPassportView(slug: string, opts: { preview?: Audience } = {}): Promise<PassportLookup> {
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) return { kind: "not-available" };
  const p = await db.passport.findUnique({ where: { slug } });
  if (!p) return { kind: "not-available" };
  const m = await db.member.findUnique({ where: { id: p.memberId } });
  if (!m) return { kind: "not-available" };
  const viewer = await getMember();
  const owner = viewer?.id === m.id;
  if (owner) return { kind: "view", owner, view: (await assemble(m, p, opts.preview ?? "public")).view };
  if (statusOf(m, p) !== "live") return { kind: "not-available" };
  const audience: Audience = viewer && viewer.tempNo && !GONE.includes(viewer.status) && viewer.status !== "HOLD" ? "member" : "public";
  if (p.audience === "members" && audience === "public") return { kind: "members-only" };
  return { kind: "view", owner, view: (await assemble(m, p, audience)).view };
}

const countItems = (v: PassportView) =>
  (v.about ? 1 : 0) + (v.services?.items.length ?? 0) + (v.networking ? v.networking.offer.length + v.networking.seek.length + (v.networking.availability ? 1 : 0) : 0) +
  (v.education ? 1 : 0) + (v.membersOnly?.fields.length ?? 0) + (v.catalogue?.items.length ?? 0) + (v.credentials?.items.length ?? 0) + (v.presence?.links.length ?? 0);

/** S0 hub for the signed-in member. */
export async function getPassportHub(): Promise<PassportHub> {
  const me = await requireMember();
  const p = await ensurePassport(me);
  const { view: publicView, built } = await assemble(me, p, "public");
  const src = await sourceOf(me);
  const members = buildView(src, cfgOf(p), "member").view as PassportView;
  const config = configFor(src, cfgOf(p));
  const extra = countItems(members) - countItems(publicView);
  // What the current audience actually sees, section by section (same rules as the live page).
  // The hub previews this same view, so the preview never shows a view nobody gets.
  const seen = (p.audience === "members" ? (await assemble(me, p, "member")).view : publicView) as PassportView;
  const view = seen;
  const off = new Set(cfgOf(p).off ?? []);
  const visible = config.sections.map((sec) => {
    const count = sec.count ?? 0;
    const shown = !off.has(sec.key) && seen[sec.key as keyof PassportView] !== undefined;
    const state = shown ? "shown" as const : count === 0 ? "empty" as const : off.has(sec.key) ? "hidden" as const : "restricted" as const;
    const link = state === "hidden" ? { href: "/passport/configure", cta: "Show" }
      : state === "restricted" ? { href: "/settings/privacy", cta: "Change in Privacy" }
        : state === "empty" ? SECTION_ADD[sec.key] : { href: "/passport/configure", cta: "Edit" };
    return { key: sec.key, label: sec.label, state, count, ...link };
  });
  return {
    visible,
    view, sharedCount: countItems(view), privateCount: built.privateCount,
    lastChanged: p.updatedAt.toISOString(),
    pdf: { lastGenerated: p.lastPdfAt?.toISOString() ?? null, pages: p.pdfPages, version: p.pdfVersion },
    settings: { status: p.status === "hidden" ? "hidden" : "live", audience: p.audience === "members" ? "members" : "public", publicPdf: p.publicPdf },
    sectionsOn: config.sections.filter((x) => x.on).length, sectionsTotal: config.sections.length,
    audienceSummary: p.audience === "members"
      ? "Only signed-in BECCI members can open your Passport"
      : `Anyone with your link or QR${extra > 0 ? ` · BECCI members see ${extra} more detail${extra === 1 ? "" : "s"}` : ""}`,
  };
}

/** S1 configuration for the signed-in member. */
export async function getPassportConfig(): Promise<PassportConfig> {
  const me = await requireMember();
  const p = await ensurePassport(me);
  return configFor(await sourceOf(me), cfgOf(p));
}

const pdfName = (slug: string) => `becci-passport-${slug.replace(/-[a-z0-9]{6}$/, "")}.pdf`;

/**
 * S6 PDF for the signed-in owner. `record` = "Generate PDF" (counts as a new snapshot, audited);
 * otherwise a preview that is not recorded. The view is filtered for the chosen audience before rendering.
 */
export async function ownerPassportPdf(as: Audience, record: boolean) {
  const me = await requireMember();
  const p = await ensurePassport(me);
  const at = new Date();
  const version = record ? p.pdfVersion + 1 : Math.max(1, p.pdfVersion);
  const { view } = await assemble(me, p, as);
  const pdf = await renderPassportPdf({ ...view, generatedAt: at.toISOString() }, { version, at, joinUrl: await joinLink(me.id) });
  if (record) {
    await db.passport.update({ where: { id: p.id }, data: { lastPdfAt: at, pdfPages: pdf.pages, pdfVersion: version } });
    await audit(me.id, "passport.pdf_generated", `passport ${p.id} v${version} ${as}`);
  }
  return { ...pdf, filename: pdfName(p.slug), version };
}

/** The owner's invite link for "Register as a BECCI member" (falls back to the register page). */
export async function joinLink(memberId: string) {
  try { return refLink(await myRefCode(memberId)); } catch { return `${refSite()}/register`; }
}

/** Visitor PDF: any live Passport open to this viewer. It is rendered from the same filtered view as the page. */
export async function visitorPassportPdf(slug: string) {
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) return null;
  const p = await db.passport.findUnique({ where: { slug } });
  if (!p) return null;
  const r = await getPassportView(slug);
  if (r.kind !== "view" || (r.owner && r.view.status !== "live")) return null;
  const at = new Date();
  const pdf = await renderPassportPdf({ ...r.view, generatedAt: at.toISOString() }, { version: Math.max(1, p.pdfVersion), at, joinUrl: await joinLink(p.memberId) });
  return { ...pdf, filename: pdfName(p.slug) };
}

/** Whether a visitor may download a PDF of this Passport (S2 "Save PDF"). */
export async function publicPdfAllowed(slug: string) {
  // Every live Passport can be saved and shared as a PDF (same fields as the page).
  return !!(await db.passport.findUnique({ where: { slug }, select: { id: true } }));
}

/** S1 live preview: both filtered views with every section present (on/off and order are applied client-side). */
export async function getPassportPreviewViews() {
  const me = await requireMember();
  const p = await ensurePassport(me);
  const src = await sourceOf(me);
  const cfg = { ...cfgOf(p), off: [] };
  const url = passportUrl(p.slug);
  const qrSvg = await passportQrSvg(url);
  const mk = (a: Audience): PassportView => ({ ...buildView(src, cfg, a).view, status: statusOf(me, p), slug: p.slug, url, qrSvg });
  return { public: mk("public"), member: mk("member"), roles: src.roles };
}
