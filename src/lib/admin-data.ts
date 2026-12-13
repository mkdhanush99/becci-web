import "server-only";
// Admin console data (Figma U1–U3). Rows carry only what the member list shows; sensitive fields are masked here,
// on the server, and revealed only through the audited reveal action.
import { decryptField } from "./business-server";
import { db } from "./db";
import { registrationId, roleTitle } from "./bdp";
import { bizCompletion, parseBiz } from "./business";
import { memberView } from "./member-view";
import { STATUS } from "./org";
import { memberWhere, type Scope } from "./jurisdiction";
import { getOff } from "./visibility-server";

export type Account = "Active" | "Suspended" | "Cancelled";
export function accountOf(status: string): Account {
  return status === "HOLD" ? "Suspended" : status === "CANCELLED" ? "Cancelled" : "Active";
}
export function membershipOf(status: string): { label: string; tone: "success" | "warning" | "neutral" | "error" | "info" } {
  if (["SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED", "CLARIFICATION", "DOCS_REQUIRED"].includes(status)) return { label: "Pending", tone: "warning" };
  if (status === "APPROVED") return { label: "Approved", tone: "info" };
  if (status === "ACTIVE") return { label: "Active", tone: "success" };
  if (status === "REJECTED") return { label: "Rejected", tone: "error" };
  if (status === "EXPIRED") return { label: "Expired", tone: "neutral" };
  if (status === "HOLD") return { label: STATUS.HOLD.label, tone: "error" };
  if (status === "CANCELLED") return { label: "Cancelled", tone: "neutral" };
  return { label: "Not applied", tone: "neutral" };
}

export const maskEmail = (e: string) => { const [u, d] = e.split("@"); return d ? `${u[0] ?? ""}•••••@${d}` : e ? "•••••" : "—"; };
export const maskMobileAdmin = (m: string) => (m.length === 10 ? `+91 ${m.slice(0, 5)} •••${m.slice(8)}` : "—");

export type AdminMemberRow = {
  id: string; regId: string; name: string; primaryRole: string; state: string; district: string;
  businesses: number; completion: number; account: Account; membership: ReturnType<typeof membershipOf>; status: string; createdAt: Date;
};

/** All registered members (mobile confirmed) for U1/U2. Computed per request from live data — no cached or illustrative numbers. */
export async function adminMembers(scope: Scope = { national: true }): Promise<AdminMemberRow[]> {
  const [members, businesses, cat] = await Promise.all([
    db.member.findMany({ where: { role: "member", status: { notIn: ["OTP_PENDING", "DRAFT"] }, ...memberWhere(scope) }, orderBy: { createdAt: "desc" } }),
    db.business.findMany({ where: { archivedAt: null }, select: { id: true, memberId: true, name: true, primary: true, data: true } }),
    db.catalogueItem.groupBy({ by: ["businessId"], where: { visibility: { not: "private" } }, _count: true }),
  ]);
  const catCount = new Map(cat.map((c) => [c.businessId, c._count]));
  const off = await getOff();
  const bizBy = new Map<string, typeof businesses>();
  for (const b of businesses) bizBy.set(b.memberId, [...(bizBy.get(b.memberId) ?? []), b]);
  return members.map((m) => {
    const reg = (JSON.parse(m.data || "{}").reg ?? {}) as Record<string, string>;
    const own = bizBy.get(m.id) ?? [];
    const pb = own.find((b) => b.primary) ?? own[0];
    const d = pb ? parseBiz(pb.data) : null;
    const v = memberView(m, pb && d ? { id: pb.id, name: pb.name, ...bizCompletion(pb.name, d), catalogue: catCount.get(pb.id) ?? 0, website: !!d.website && d.websiteVis !== "private", photos: (d.albums ?? []).reduce((n, a) => n + a.photos.length, 0), hours: !!d.hours, locations: (d.locations?.length ?? 0) > 0 } : null, off);
    const state = reg.state || reg.addrState || "";
    return {
      id: m.id, regId: registrationId(m.tempNo, state, m.submittedAt ?? m.createdAt) || m.appRef || "—", name: m.name,
      primaryRole: v.primary ? roleTitle(v.primary) : m.profession || "—", state, district: reg.district || "",
      businesses: own.length, completion: v.completion, account: accountOf(m.status), membership: membershipOf(m.status), status: m.status, createdAt: m.createdAt,
    };
  });
}

/** Sensitive fields on U3 — each is masked until revealed with a reason. */
export const SENSITIVE = {
  mobile: "Mobile number",
  email: "Email",
  dob: "Date of birth",
  address: "Residential address",
  community: "Community",
  disability: "Disability status",
} as const;
export type SensitiveField = keyof typeof SENSITIVE;
export const REVEAL_REASONS = ["Account recovery request", "Duplicate investigation", "Member asked for support", "Welfare-scheme eligibility check"] as const;

export async function sensitiveValue(memberId: string, field: SensitiveField): Promise<string> {
  const m = await db.member.findUnique({ where: { id: memberId }, include: { community: true } });
  if (!m) return "";
  const reg = (JSON.parse(m.data || "{}").reg ?? {}) as Record<string, string>;
  switch (field) {
    case "mobile": return m.mobile ? `+91 ${m.mobile}` : "—";
    case "email": return m.email || "—";
    case "dob": return m.dob || "—";
    case "address": {
      const comm = [reg.addressLine1 || reg.address1, reg.addressLine2 || reg.address2, reg.addressLine3 || reg.city, reg.district, reg.state || reg.addrState, reg.pin || reg.pincode].filter(Boolean).join(", ") || "—";
      const addrs = (reg as unknown as { addresses?: Record<string, Record<string, string> | string> }).addresses;
      const extra = (k: "correspondence" | "permanent") => {
        const a = addrs?.[k];
        if (!a || typeof a === "string") return "";
        return a.sameAs ? ` · ${k}: same` : ` · ${k}: ${[a.door, a.street, a.city, a.district, a.state, a.pin].filter(Boolean).join(", ") || "not given"}`;
      };
      // Newer registrations: the main address is the permanent one, followed by the correspondence address.
      if (addrs?.primary === "permanent") return `permanent: ${comm}${extra("correspondence")}`;
      return comm + extra("correspondence") + extra("permanent");
    }
    case "disability": {
      const ct = (JSON.parse(m.data || "{}").sensitive ?? {}).disability as string | undefined;
      if (!ct) return "Not answered";
      try {
        const d = JSON.parse(decryptField(ct)) as { status: string; type?: string; certificate?: string; consent: { at: string } | null };
        return d.status === "Yes" ? ["Yes", d.type, d.certificate, `consent given ${d.consent?.at?.slice(0, 10) ?? ""}`].filter(Boolean).join(" · ") : "No";
      } catch { return "Stored value could not be read (encryption key changed)"; }
    }
    case "community": return m.community ? `${m.community.name} (${m.community.state})` : reg.communityOther || "—";
  }
}
