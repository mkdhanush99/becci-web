// Business Networking & Community — Phase 2 domain types, interest communities and privacy-safe projections.
// No private fields (Aadhaar, community, DOB, parent, street/PIN, salary, PAN) are ever read or returned.
import { roleTitle } from "./bdp";
import { categoryItem, parseBiz } from "./business";

export type CommunityGroup = {
  id: string;
  name: string;
  kind: "sector" | "interest" | "chapter";
  description: string;
  icon: "building" | "package" | "briefcase" | "users" | "award" | "graduation-cap" | "map-pin" | "heart";
};

export const COMMUNITY_GROUPS: CommunityGroup[] = [
  { id: "manufacturing", name: "Manufacturing & MSME", kind: "sector", description: "Factory owners, fabrication, packaging, quality and plant operations.", icon: "building" },
  { id: "food-agri", name: "Food Processing & Agri", kind: "sector", description: "Pickles, spices, millets, dairy, FSSAI compliance and cold-chain supply.", icon: "package" },
  { id: "textiles-craft", name: "Textiles, Handloom & Artisans", kind: "sector", description: "Weavers, garment makers, crafts, design and export readiness.", icon: "award" },
  { id: "services-it", name: "Professional & IT Services", kind: "sector", description: "CA, legal, consulting, software, marketing and B2B service providers.", icon: "briefcase" },
  { id: "women-entrepreneurs", name: "Women Entrepreneurs Circle", kind: "interest", description: "Peer support, SHG-to-MSME scale-up and market linkages.", icon: "heart" },
  { id: "founders-youth", name: "Young Founders & Students", kind: "interest", description: "First-time founders, campus innovators and mentorship seekers.", icon: "graduation-cap" },
  { id: "telangana-chapter", name: "Telangana Chapter", kind: "chapter", description: "Regional meetups, district hubs and local procurement across Telangana.", icon: "map-pin" },
  { id: "andhra-chapter", name: "Andhra Pradesh Chapter", kind: "chapter", description: "Regional meetups, district hubs and local procurement across Andhra Pradesh.", icon: "map-pin" },
];

export const isCommunityId = (id: string) => COMMUNITY_GROUPS.some((g) => g.id === id);

export type DirectoryMember = {
  id: string;
  name: string;
  headline: string;
  roles: string[];
  place: string;
  state: string;
  district: string;
  businessName: string | null;
  categories: string[];
  offers: string[];
  seeking: string[];
  status: string;
  passportSlug: string | null;
  // Connection state relative to viewer
  connState: "none" | "sent" | "incoming" | "connected";
  connId?: number;
  // Contact only populated when connState === "connected" and member allows
  sharedContact?: { mobile?: string; email?: string } | null;
};

type RawMember = {
  id: string;
  name: string;
  status: string;
  mobile: string;
  email: string;
  mobileVis: string;
  emailVis: string;
  data: string;
};

type RawBiz = { memberId: string; name: string; visibility: string; data: string };

export function projectDirectoryMember(
  m: RawMember,
  biz: RawBiz | undefined,
  passportSlug: string | null,
  conn: { state: DirectoryMember["connState"]; id?: number },
): DirectoryMember {
  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(m.data || "{}"); } catch { parsed = {}; }
  const reg = parsed.reg ?? {};
  const bdp = parsed.bdp ?? {};
  const roles = Array.isArray(bdp.roles) ? bdp.roles.filter((r): r is string => typeof r === "string") : [];
  const primary = typeof bdp.primaryRole === "string" ? bdp.primaryRole : roles[0] ?? "";
  const profiles = (bdp.profiles && typeof bdp.profiles === "object" ? bdp.profiles : {}) as Record<string, Record<string, unknown>>;
  const aspirations = Array.isArray(bdp.aspirations) ? bdp.aspirations.filter((a): a is string => typeof a === "string") : [];

  const skills = Object.values(profiles).flatMap((p) => (Array.isArray(p?.skills) ? p.skills.filter((s): s is string => typeof s === "string") : []));
  const offers = [...new Set(skills)].slice(0, 6);
  const seeking = [...new Set(aspirations)].slice(0, 5);

  const bd = biz ? parseBiz(biz.data) : null;
  const bizVisible = !!biz; // signed-in BECCI members can see both "public" and "members" businesses
  const categories = bizVisible && bd?.categories ? bd.categories.map(categoryItem) : [];

  const district = typeof reg.district === "string" ? reg.district : "";
  const state = typeof reg.state === "string" ? reg.state : "";
  const place = [district, state].filter(Boolean).join(", ");

  let headline = primary ? roleTitle(primary) : "BECCI member";
  if (primary === "business" && bizVisible && biz) headline = `Owner, ${biz.name}`;
  else if (profiles[primary]?.occupation && typeof profiles[primary].occupation === "string") headline = String(profiles[primary].occupation);
  else if (profiles[primary]?.designation && typeof profiles[primary].designation === "string") headline = String(profiles[primary].designation);

  const sharedContact = conn.state === "connected"
    ? {
        mobile: m.mobileVis !== "hidden" ? m.mobile : undefined,
        email: m.emailVis !== "hidden" ? m.email : undefined,
      }
    : null;

  return {
    id: m.id,
    name: m.name,
    headline,
    roles: roles.map(roleTitle),
    place,
    state,
    district,
    businessName: bizVisible && biz ? biz.name : null,
    categories,
    offers,
    seeking,
    status: m.status,
    passportSlug,
    connState: conn.state,
    connId: conn.id,
    sharedContact,
  };
}

/** Who may move a connection request where (respondConnection). Null when allowed, else the message to show.
 *  - Accept or decline: only the recipient, only while the request is pending and not expired
 *    (a removed, declined or expired request cannot be re-approved).
 *  - Block: only the recipient, from a pending or accepted connection.
 *  - Remove (revoked): either side of a pending or accepted connection; a block is lifted only by the member who
 *    blocked (the recipient), never by the blocked sender. */
export function connectionDecisionError(
  r: { fromId: string; toId: string; status: string; expiresAt: Date },
  meId: string,
  decision: "approved" | "rejected" | "blocked" | "revoked",
  now = new Date(),
): string | null {
  if (decision === "revoked") {
    if (r.fromId !== meId && r.toId !== meId) return "Not allowed.";
    if (r.status === "blocked" && r.toId !== meId) return "Not allowed.";
    if (!["pending", "approved", "blocked"].includes(r.status)) return "This connection has already ended.";
    return null;
  }
  if (r.toId !== meId) return "Only the recipient can decide.";
  if (decision === "blocked") return ["pending", "approved"].includes(r.status) ? null : "This request is no longer open.";
  return r.status === "pending" && r.expiresAt > now ? null : "This request is no longer open.";
}
