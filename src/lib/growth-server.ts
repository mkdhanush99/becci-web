import "server-only";
// Shared server helpers for the signature growth features: reference numbers, rate limits and supporting documents.
import { db } from "./db";
import { nextNumber } from "./counter";
import { saveUpload } from "./upload";

export async function nextRef(prefix: "OPP" | "CON" | "OUT") {
  const y = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 4);
  return `${prefix}-${y}-${String(await nextNumber(`${prefix.toLowerCase()}-${y}`)).padStart(6, "0")}`;
}

const DAY = 864e5;
const LIMITS = {
  opportunity: { n: 5, msg: "You can create up to 5 opportunities a day. Try again tomorrow." },
  response: { n: 20, msg: "You can respond to up to 20 opportunities a day. Try again tomorrow." },
  report: { n: 10, msg: "You have sent many reports today. Try again tomorrow." },
  consortium: { n: 3, msg: "You can create up to 3 consortium proposals a day. Try again tomorrow." },
  invite: { n: 30, msg: "You can send up to 30 invitations a day. Try again tomorrow." },
  outcome: { n: 20, msg: "You can record up to 20 outcomes a day. Try again tomorrow." },
} as const;
export type LimitKind = keyof typeof LIMITS;

/** Returns an error message when the member has reached today's limit for this action, else null. */
export async function overLimit(kind: LimitKind, memberId: string): Promise<string | null> {
  const since = new Date(Date.now() - DAY);
  const n = await ({
    opportunity: () => db.opportunity.count({ where: { ownerId: memberId, createdAt: { gt: since } } }),
    response: () => db.opportunityResponse.count({ where: { memberId, createdAt: { gt: since } } }),
    report: () => db.moderationCase.count({ where: { reporterId: memberId, createdAt: { gt: since } } }),
    consortium: () => db.consortium.count({ where: { leadId: memberId, createdAt: { gt: since } } }),
    invite: () => db.consortiumMember.count({ where: { invitedBy: memberId, createdAt: { gt: since } } }),
    outcome: () => db.businessOutcome.count({ where: { memberId, createdAt: { gt: since } } }),
  } satisfies Record<LimitKind, () => Promise<number>>)[kind]();
  return n >= LIMITS[kind].n ? LIMITS[kind].msg : null;
}

/** Saves up to `max` supporting files (PDF/JPG/PNG, 5 MB each, magic-byte checked) for one scope. */
export async function saveGrowthDocs(files: FormDataEntryValue[], scope: "opportunity" | "consortium" | "outcome", scopeId: string, memberId: string, consent: boolean, max = 3) {
  const real = files.filter((f) => f instanceof File && f.size > 0) as File[];
  if (!real.length) return 0;
  const have = await db.growthDocument.count({ where: { scope, scopeId } });
  if (have + real.length > max) throw new Error(`Attach at most ${max} documents.`);
  if (!consent && scope !== "outcome") throw new Error("Tick the box to agree to share these documents before attaching them.");
  for (const f of real) {
    const file = await saveUpload(f, false, 5);
    const d = await db.document.create({ data: { memberId, kind: `${scope}_doc`, label: f.name.slice(0, 120), file } });
    await db.growthDocument.create({ data: { scope, scopeId, documentId: d.id, label: f.name.slice(0, 120), uploadedBy: memberId, consentAt: consent ? new Date() : null } });
  }
  return real.length;
}

export const growthDocs = (scope: string, scopeId: string) => db.growthDocument.findMany({ where: { scope, scopeId }, orderBy: { createdAt: "asc" } });
