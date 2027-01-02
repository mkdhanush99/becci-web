"use server";
// N1 digital presence — personal or business-owned links with per-link visibility. Audited.
import { randomBytes } from "node:crypto";
import { saveBusinessData } from "@/lib/save-json";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { readBdp, updateBdp } from "@/lib/member-data";
import { MAX_LINKS, normaliseLink, platform, type PlatformKey, type StoredLink } from "@/lib/presence";
import type { Vis } from "@/design/ui";

const VIS: Vis[] = ["public", "members", "request", "private"];
export type LinkResult = { errors?: Record<string, string>; ok?: boolean };

async function owners(memberId: string) {
  const biz = await db.business.findMany({ where: { memberId, archivedAt: null }, select: { id: true } });
  return new Set(["me", ...biz.map((b) => b.id)]);
}

export async function saveLink(linkId: string | null, input: { platform: string; value: string; belongsTo: string; label: string; vis: string }): Promise<LinkResult> {
  const me = await requireMember();
  const errors: Record<string, string> = {};
  const p = platform(input.platform);
  if (!p) errors.platform = "Choose a platform.";
  const norm = p ? normaliseLink(p.key, String(input.value ?? "").slice(0, 300)) : null;
  if (norm && "error" in norm) errors.value = norm.error;
  const own = await owners(me.id);
  if (!own.has(input.belongsTo)) errors.belongsTo = "Choose who this link belongs to.";
  if (Object.keys(errors).length || !norm || "error" in norm) return { errors };
  const links = ((readBdp(me.data).presence as StoredLink[] | undefined) ?? []).filter((l) => l.id !== linkId);
  if (links.length >= MAX_LINKS) return { errors: { value: `You can add up to ${MAX_LINKS} links.` } };
  if (links.some((l) => l.url === norm.url && l.belongsTo === input.belongsTo)) return { errors: { value: "You have already added this link." } };
  const vis = VIS.includes(input.vis as Vis) ? (input.vis as Vis) : p!.key === "whatsapp" ? "request" : "public";
  const link: StoredLink = { id: linkId ?? randomBytes(6).toString("hex"), platform: p!.key as PlatformKey, url: norm.url, display: norm.display,
    label: String(input.label ?? "").replace(/\s+/g, " ").trim().slice(0, 60), belongsTo: input.belongsTo, vis };
  await updateBdp(me.id, (b) => ({ ...b, presence: [...links, link] }));
  await audit(me.id, linkId ? "presence.update" : "presence.add", `link ${link.id} ${link.platform}`);
  revalidatePath("/presence");
  return { ok: true };
}

export async function setLinkVisibility(linkId: string, vis: Vis) {
  if (!VIS.includes(vis)) return;
  const me = await requireMember();
  await updateBdp(me.id, (b) => ({ ...b, presence: ((b.presence as StoredLink[] | undefined) ?? []).map((l) => (l.id === linkId ? { ...l, vis } : l)) }));
  await audit(me.id, `presence.visibility_${vis}`, `link ${linkId}`);
  revalidatePath("/presence");
}

export async function removeLink(linkId: string) {
  const me = await requireMember();
  await updateBdp(me.id, (b) => ({ ...b, presence: ((b.presence as StoredLink[] | undefined) ?? []).filter((l) => l.id !== linkId) }));
  await audit(me.id, "presence.remove", `link ${linkId}`);
  revalidatePath("/presence");
}

/** The business website lives in the Business identity (G2); N1 only changes its visibility. */
export async function setBusinessWebsiteVisibility(bizId: string, vis: Vis) {
  if (!VIS.includes(vis)) return;
  const me = await requireMember();
  const b = await db.business.findFirst({ where: { id: bizId, memberId: me.id } });
  if (!b) return;
  const d = JSON.parse(b.data || "{}");
  await saveBusinessData(b.id, b.data, { ...d, websiteVis: vis });
  await audit(me.id, `business.website_visibility_${vis}`, `business ${b.id}`);
  revalidatePath("/presence");
}
