// BECCI Opportunity Engine — Phase 2 domain types, sample non-scheme entries (clearly labelled), and parsers.
// Government schemes come exclusively from `db.scheme` (never fabricated).
import { match, type Label, type Profile } from "./match";

export type OppCategory = "scheme" | "tender" | "funding" | "training";

export const OPP_CATEGORIES: { value: OppCategory; label: string }[] = [
  { value: "scheme", label: "Government schemes & incentives" },
  { value: "tender", label: "Tenders & procurement" },
  { value: "funding", label: "Funding & finance" },
  { value: "training", label: "Training & capacity building" },
];

export type OpportunityItem = {
  id: string; // "scheme:<id>" | "post:<id>" | "sample:<id>"
  category: OppCategory;
  title: string;
  provider: string;
  level: string;
  state: string;
  summary: string;
  description: string;
  eligibility: string[];
  missing: string[];
  matchLabel?: Label;
  deadline: string | null; // ISO YYYY-MM-DD or null
  link: string;
  status: "published" | "draft";
  isSample?: boolean;
};

export type OppActivity = { id: string; title: string; action: "saved" | "applied" | "opened"; at: string }; // "applied" = legacy record of opening the official portal

export type PostOppBody = {
  category: OppCategory;
  provider: string;
  level?: string;
  state?: string;
  summary: string;
  description?: string;
  eligibility: string;
  deadline?: string;
  status: "published" | "draft";
};

export function parseOppPost(p: { id: number; title: string; body: string; link: string }): OpportunityItem | null {
  try {
    const b = JSON.parse(p.body || "{}") as Partial<PostOppBody>;
    const cat: OppCategory = OPP_CATEGORIES.some((c) => c.value === b.category) ? (b.category as OppCategory) : "tender";
    return {
      id: `post:${p.id}`,
      category: cat,
      title: p.title,
      provider: b.provider || "BECCI Partner",
      level: b.level || "State",
      state: b.state || "",
      summary: b.summary || "",
      description: b.description || b.summary || "",
      eligibility: (b.eligibility || "").split(/\n|;/).map((s) => s.trim()).filter(Boolean),
      missing: [],
      deadline: b.deadline || null,
      link: p.link,
      status: b.status === "published" ? "published" : "draft",
    };
  } catch {
    return null;
  }
}

export function schemeToOpportunity(
  s: {
    id: number; name: string; level: string; state: string; ministry: string; fundingType: string;
    beneficiaries: string; benefit: string; description: string; link: string; status: string;
    stages: string; socialBasis: string; applicant: string; requiresUdyam: boolean; newUnitOnly: boolean;
  },
  profile: Profile | null,
): OpportunityItem {
  const m = profile ? match(profile, s) : null;
  return {
    id: `scheme:${s.id}`,
    category: "scheme",
    title: s.name,
    provider: `${s.ministry} (${s.fundingType})`,
    level: s.level,
    state: s.state,
    summary: s.benefit,
    description: s.description,
    eligibility: m ? m.reasons : [s.beneficiaries].filter(Boolean),
    missing: m ? m.missing : [],
    matchLabel: m?.label,
    deadline: null,
    link: s.link,
    status: s.status === "published" ? "published" : "draft",
  };
}

// Clearly labelled illustrative samples for non-scheme categories when no admin-published items exist yet.
export const SAMPLE_OPPORTUNITIES: OpportunityItem[] = [
  {
    id: "sample:tender-msme",
    category: "tender",
    title: "[Sample] GeM MSE Public Procurement Preference",
    provider: "Government e-Marketplace (Sample guide)",
    level: "Central",
    state: "",
    summary: "Illustrative procurement listing showing how Udyam-registered MSEs participate in public tenders.",
    description: "Sample entry — replace with live BECCI-curated tenders from the Admin Opportunity Manager.",
    eligibility: ["Udyam-registered Micro or Small Enterprise", "Valid GSTIN where applicable"],
    missing: [],
    deadline: null,
    link: "https://gem.gov.in",
    status: "published",
    isSample: true,
  },
  {
    id: "sample:training-export",
    category: "training",
    title: "[Sample] MSME Export & Packaging Readiness Workshop",
    provider: "BECCI Capacity Building (Sample)",
    level: "State",
    state: "TS",
    summary: "Sample training listing for entrepreneurs preparing retail and export-grade packaging.",
    description: "Sample entry — replace with live BECCI workshops from the Admin Opportunity Manager.",
    eligibility: ["BECCI registered member", "Manufacturing or food-processing enterprise"],
    missing: [],
    deadline: null,
    link: "https://msme.gov.in",
    status: "published",
    isSample: true,
  },
];
