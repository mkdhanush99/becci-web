// Startup, Innovation & Manufacturing Hub — Phase 3 modular foundation.
// Real member businesses come from `db.business` (privacy-safe); illustrative ecosystem entries are clearly labelled [Sample].
import { categoryGroup, categoryItem, parseBiz } from "./business";

export type HubStartup = {
  id: string;
  name: string;
  track: "manufacturing" | "startup" | "craft";
  sector: string;
  place: string;
  stage: string;
  summary: string;
  fullDesc: string;
  isSample?: boolean;
};

export type HubProgramme = {
  id: string;
  title: string;
  host: string;
  kind: "Incubation" | "Accelerator" | "Manufacturing Clinic";
  location: string;
  duration: string;
  focus: string;
  isSample: true;
};

export type HubMentor = {
  id: string;
  name: string;
  role: string;
  domain: string;
  institution: string;
  isSample: true;
};

export type HubInvestor = {
  id: string;
  name: string;
  stage: string;
  ticket: string;
  focus: string;
  isSample: true;
};

export const SAMPLE_PROGRAMMES: HubProgramme[] = [
  {
    id: "prog-thub-cohort",
    title: "[Sample] Bahujan Founders Pre-Incubation Cohort",
    host: "BECCI Innovation Cell & Regional Incubators",
    kind: "Incubation",
    location: "Hyderabad & Hybrid",
    duration: "12 weeks",
    focus: "Product validation, Udyam & DPIIT readiness, and pitch preparation.",
    isSample: true,
  },
  {
    id: "prog-mfg-lean",
    title: "[Sample] Lean Manufacturing & Quality Readiness Clinic",
    host: "MSME Manufacturing Support Desk",
    kind: "Manufacturing Clinic",
    location: "Telangana & Andhra Pradesh",
    duration: "6 weeks",
    focus: "Packaging standards, FSSAI/ISO documentation, and B2B vendor onboarding.",
    isSample: true,
  },
  {
    id: "prog-accel-scale",
    title: "[Sample] Growth-Stage Accelerator for BC Enterprises",
    host: "BECCI Partner Accelerator Network",
    kind: "Accelerator",
    location: "Hybrid",
    duration: "16 weeks",
    focus: "Working-capital readiness, institutional procurement, and export compliance.",
    isSample: true,
  },
];

export const SAMPLE_MENTORS: HubMentor[] = [
  { id: "m-1", name: "[Sample] Industrial Operations Mentor", role: "Plant & Quality Advisor", domain: "Manufacturing, Food Processing, Packaging", institution: "BECCI Industry Panel", isSample: true },
  { id: "m-2", name: "[Sample] Startup Finance & DPIIT Mentor", role: "Chartered Accountant & Angel Advisor", domain: "DPIIT, Pitch Decks, Working Capital", institution: "BECCI Finance Circle", isSample: true },
  { id: "m-3", name: "[Sample] Export & GeM Procurement Expert", role: "Trade & Procurement Specialist", domain: "GeM Onboarding, IEC, Retail Supply", institution: "BECCI Trade Desk", isSample: true },
];

export const SAMPLE_INVESTORS: HubInvestor[] = [
  { id: "inv-1", name: "[Sample] Early-Stage Impact & Micro-VC Fund", stage: "Pre-seed / Seed", ticket: "₹15L – ₹75L", focus: "Agri-tech, food processing, sustainable manufacturing", isSample: true },
  { id: "inv-2", name: "[Sample] Regional Angel Syndicate (TG/AP)", stage: "Seed / Angel", ticket: "₹10L – ₹50L", focus: "B2B services, SaaS, D2C consumer brands", isSample: true },
  { id: "inv-3", name: "[Sample] Debt & Mudra / CGTMSE Facilitation Desk", stage: "Micro & Growing MSMEs", ticket: "₹1L – ₹2Cr (Institutional)", focus: "Machinery, working capital, collateral-free credit pathways", isSample: true },
];

export const SAMPLE_STARTUPS: HubStartup[] = [
  {
    id: "sample-millet",
    name: "[Sample] Deccan Millet & Nutrition Unit",
    track: "manufacturing",
    sector: "Food processing · Millets & grains",
    place: "Hyderabad, Telangana",
    stage: "Micro enterprise",
    summary: "Value-added millet snacks and institutional nutrition supply.",
    fullDesc: "Sample showcase entry illustrating how manufacturing enterprises present plant capabilities, certifications, and B2B readiness.",
    isSample: true,
  },
  {
    id: "sample-pack",
    name: "[Sample] Godavari Eco-Packaging",
    track: "startup",
    sector: "Manufacturing · Plastics & packaging",
    place: "Visakhapatnam, Andhra Pradesh",
    stage: "Early startup",
    summary: "Biodegradable food containers and corrugated retail boxes.",
    fullDesc: "Sample showcase entry illustrating a startup profile in the BECCI Innovation & Manufacturing Hub.",
    isSample: true,
  },
];

/** Owners whose businesses may appear in the Hub: the same listed statuses as the Community directory. */
export const HUB_OWNER_STATUSES = ["ACTIVE", "APPROVED", "SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"];

export function businessToHubStartup(
  b: { id: string; name: string; data: string },
  place: string,
): HubStartup {
  const d = parseBiz(b.data);
  const cats = d.categories ?? [];
  const firstGroup = cats[0] ? categoryGroup(cats[0]) : "";
  const track: HubStartup["track"] = ["Manufacturing", "Food processing", "Construction & real estate"].includes(firstGroup)
    ? "manufacturing"
    : ["Handicrafts", "Textiles & handloom"].includes(firstGroup)
      ? "craft"
      : "startup";
  return {
    id: b.id,
    name: b.name,
    track,
    sector: cats.map(categoryItem).join(", ") || "Enterprise",
    place: place || "Telangana / Andhra Pradesh",
    stage: d.constitution?.replace(/ \(.*\)$/, "") || "Member enterprise",
    summary: d.shortDesc || "BECCI member enterprise.",
    fullDesc: d.fullDesc || d.shortDesc || "BECCI member enterprise.",
  };
}
