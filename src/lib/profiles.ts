// M04 profession-specific onboarding schemas (Figma 06 — Professional Profiles, C1–F2).
// One schema drives the wizard, server validation and the profile/Passport later. Roles without
// Figma frames (retired, other) reuse the same pattern with PRD fields — see docs/figma/FIGMA_TO_CODE.md.
import type { RoleKey } from "./bdp";
import type { Vis } from "@/design/ui";

export type PField =
  | { k: string; type: "text" | "search"; label: string; required?: boolean; hint?: string; half?: boolean; placeholder?: string }
  | { k: string; type: "select"; label: string; options: string[]; required?: boolean; hint?: string; half?: boolean; never?: boolean }
  | { k: string; type: "radio"; label: string; options: string[]; required?: boolean; reveals?: { when: string[]; fields: PField[]; note?: string } }
  | { k: string; type: "chips"; label: string; options: string[]; required?: boolean; addable?: boolean }
  | { k: string; type: "textarea"; label: string; max: number; required?: boolean; hint?: string; vis?: Vis }
  | { k: string; type: "toggle"; label: string }
  | { k: string; type: "visibility"; label: string; vis: Vis }
  | { k: string; type: "list"; label: string; hint?: string; placeholder: string; max: number };

export type PStep = { key: string; nav: string; title: string; lead?: string; fields: PField[]; note?: string };
export type PSchema = { role: RoleKey; label: string; steps: PStep[] };

const YEARS = ["Less than 1 year", "1–2 years", "2–5 years", "5–10 years", "10+ years"];
const QUAL = ["School (up to Class 10)", "Intermediate / Class 12", "Diploma / ITI", "Undergraduate degree", "Postgraduate degree", "Doctorate", "Other"];
const SUPPORT = ["Skills training", "Finance and loans guidance", "Government schemes", "Market linkage", "Mentoring", "Business registration", "Digital and online selling", "Childcare-friendly programmes"];
const PRO_ASP = ["Grow my client base", "Start my own firm", "Hire and build a team", "Get certified", "Mentoring", "Government schemes", "Export or new markets", "Collaborate with BECCI members"];

const proSteps = (craft: boolean): PStep[] => [
  { key: "identity", nav: craft ? "Your craft" : "Your practice", title: craft ? "Your craft" : "Your profession", lead: craft ? undefined : "Tell us what you practise. Detailed services go in your catalogue later.", fields: [
    { k: "occupation", type: "search", label: craft ? "Occupation / craft" : "Profession", required: true, half: true, placeholder: craft ? "e.g. Handloom weaving" : "e.g. Chartered accountant" },
    { k: "specialisation", type: "search", label: "Specialisation", half: true },
    { k: "experience", type: "select", label: "Experience", options: YEARS, required: true, half: true },
    { k: "workplace", type: "select", label: "Where you work", options: ["Home / workshop", "Own office or shop", "Client sites", "Online", "Cluster or cooperative"], required: true, half: true },
    { k: "brand", type: "radio", label: "Do you work under a business or brand name?", options: ["Yes", "Not yet"], reveals: { when: ["Yes"], fields: [{ k: "brandName", type: "text", label: "Business or brand name", required: true }] } },
    { k: "learned", type: "chips", label: "How you learned (optional)", options: craft ? ["Family tradition", "Cluster / cooperative", "Formal training", "Self-taught"] : ["Degree", "Professional certification", "Apprenticeship", "Self-taught"] },
  ] },
  { key: "services", nav: craft ? "Products and methods" : "Services and skills", title: "Services and products you offer", lead: "Add the main ones. Detailed items with prices go in your catalogue.", fields: [
    { k: "services", type: "list", label: "Main services or products", placeholder: craft ? "e.g. Ikat sarees" : "e.g. GST registration and returns", max: 8 },
    { k: "skills", type: "chips", label: "Skills", addable: true, options: craft ? ["Natural dyeing", "Design", "Quality finishing", "Packaging", "Online selling"] : ["Client advisory", "Compliance", "Accounting", "Project management", "Digital tools"] },
  ] },
  { key: "aspirations", nav: "Aspirations", title: "Where do you want to go next?", fields: [
    { k: "aspirations", type: "chips", label: "Pick any that apply", options: PRO_ASP },
    { k: "plan", type: "textarea", label: "Anything specific in mind?", max: 300, vis: "private" },
  ] },
];

export const PROFILE_SCHEMAS: Partial<Record<RoleKey, PSchema>> = {
  student: { role: "student", label: "Student", steps: [
    { key: "education", nav: "Education", title: "Your education", lead: "Tell us what you are studying now. Add past qualifications later from your profile.", fields: [
      { k: "institution", type: "search", label: "Institution", required: true, hint: "Name of your college or school, and its city." },
      { k: "level", type: "select", label: "Qualification level", options: QUAL, required: true, half: true },
      { k: "course", type: "text", label: "Course", required: true, half: true },
      { k: "specialisation", type: "text", label: "Specialisation", half: true },
      { k: "year", type: "select", label: "Year / semester", options: ["1st year", "2nd year", "3rd year", "4th year", "5th year", "Final semester"], required: true, half: true },
      { k: "completion", type: "select", label: "Expected completion", options: ["2026", "2027", "2028", "2029", "2030", "2031"], required: true, half: true },
      { k: "mode", type: "select", label: "Mode", options: ["Full-time", "Part-time", "Distance / online"], half: true },
      { k: "skills", type: "chips", label: "Skills and interests (pick or type)", addable: true, options: ["Embedded systems", "PCB design", "Python", "Public speaking", "Design", "Marketing"] },
    ] },
    { key: "aspirations", nav: "Aspirations", title: "What are you looking for?", lead: "Pick any that apply.", fields: [
      { k: "looking", type: "chips", label: "I am looking for", options: ["Internships", "First job", "Higher studies", "Scholarships", "Mentoring", "Skills training", "Start a business", "Competitions and hackathons"] },
    ] },
    { key: "entrepreneurial", nav: "Entrepreneurial interest", title: "Interested in starting something?", fields: [
      { k: "interest", type: "radio", label: "Are you thinking about starting a business?", options: ["Yes, I have an idea", "Maybe later", "Not right now"] },
      { k: "idea", type: "textarea", label: "Your idea in a few lines", max: 300, hint: "Private unless you choose to show it", vis: "private" },
    ] },
  ] },
  homemaker: { role: "homemaker", label: "Homemaker", steps: [
    { key: "activity", nav: "Home-based activity", title: "Your home-based activity", lead: "There are no wrong answers. This helps BECCI suggest the right programmes.", fields: [
      { k: "stage", type: "radio", label: "Which describes you today?", required: true, options: ["I already run a home-based activity", "I am planning to start one", "Not yet — I want to explore ideas"], reveals: { when: ["I already run a home-based activity", "I am planning to start one"], note: "Revealed only after you choose an option above — the form stays short.", fields: [
        { k: "offer", type: "search", label: "What do you make or offer?", required: true },
        { k: "duration", type: "select", label: "How long?", options: ["Just starting", "Less than 1 year", "1–2 years", "2–5 years", "5+ years"], half: true },
        { k: "buyers", type: "select", label: "Who buys from you?", options: ["Family and friends", "Neighbours and WhatsApp groups", "Local shops", "Online marketplaces", "Exhibitions and melas"], half: true },
        { k: "grow", type: "toggle", label: "Interested in growing this into a registered business" },
      ] } },
    ] },
    { key: "interests", nav: "Business interests", title: "What would you like to grow into?", lead: "There are no wrong answers. This helps BECCI suggest the right programmes.", fields: [
      { k: "interests", type: "chips", label: "Areas of interest", options: ["Food and catering", "Tailoring and textiles", "Beauty and wellness", "Handicrafts", "Tuition and teaching", "Online reselling", "Dairy and farm produce", "Something else"] },
      { k: "readiness", type: "radio", label: "How ready do you feel?", options: ["Ready to start now", "Need some guidance first", "Just exploring"] },
    ] },
    { key: "support", nav: "Support you need", title: "What support would help?", lead: "BECCI uses this to point you to relevant programmes. It does not guarantee eligibility.", fields: [
      { k: "support", type: "chips", label: "Pick any", options: SUPPORT },
    ] },
  ] },
  professional: { role: "professional", label: "Self-employed / Professional", steps: proSteps(false) },
  artisan: { role: "artisan", label: "Artisan", steps: proSteps(true) },
  salaried: { role: "salaried", label: "Salaried", steps: [
    { key: "employment", nav: "Employment", title: "Your current work", fields: [
      { k: "employer", type: "search", label: "Employer", required: true, half: true },
      { k: "industry", type: "search", label: "Industry", required: true, half: true },
      { k: "designation", type: "text", label: "Designation", required: true, half: true },
      { k: "employmentType", type: "select", label: "Employment type", options: ["Full-time permanent", "Full-time contract", "Part-time", "Government / PSU", "Gig / freelance"], required: true, half: true },
      { k: "experience", type: "select", label: "Total experience", options: YEARS, required: true, half: true },
      { k: "qualification", type: "search", label: "Highest qualification", required: true, half: true },
      { k: "salary", type: "select", label: "Monthly salary range", options: ["Prefer not to say", "Below ₹25,000", "₹25,000–50,000", "₹50,000–1,00,000", "Above ₹1,00,000"], hint: "Private. Never shown on your Passport.", never: true },
      { k: "employerVis", type: "visibility", label: "Show employer name on Passport", vis: "members" },
    ] },
    { key: "career", nav: "Career aspirations", title: "Career aspirations", fields: [
      { k: "aspirations", type: "chips", label: "Pick any that apply", options: ["Promotion and leadership", "Switch industry", "Upskilling and certification", "Start a side business", "Start a full-time business", "Mentoring", "Networking"] },
    ] },
  ] },
  retired: { role: "retired", label: "Retired", steps: [
    { key: "experience", nav: "Your experience", title: "Your working life", lead: "Your experience can help other BECCI members.", fields: [
      { k: "previous", type: "search", label: "Previous profession", required: true, half: true },
      { k: "sector", type: "search", label: "Sector", half: true },
      { k: "years", type: "select", label: "Years of experience", options: ["Under 10 years", "10–20 years", "20–30 years", "30+ years"], required: true, half: true },
      { k: "lastRole", type: "text", label: "Last role or designation", half: true },
      { k: "skills", type: "chips", label: "Skills", addable: true, options: ["Leadership", "Finance", "Operations", "Teaching", "Engineering", "Law", "Public administration"] },
    ] },
    { key: "giving", nav: "Mentoring and advisory", title: "How would you like to contribute?", fields: [
      { k: "contribute", type: "chips", label: "Pick any", options: ["Mentor young entrepreneurs", "Advise businesses", "Teach or train", "Board or advisory roles", "Start a venture"] },
      { k: "availability", type: "select", label: "Availability", options: ["A few hours a month", "A few hours a week", "Part-time"] },
    ] },
  ] },
  other: { role: "other", label: "Other", steps: [
    { key: "about", nav: "About your work", title: "Tell us what you do", fields: [
      { k: "occupation", type: "text", label: "Occupation, in your own words", required: true },
      { k: "skills", type: "chips", label: "Skills", addable: true, options: ["Communication", "Sales", "Teaching", "Farming", "Driving", "Computer skills"] },
    ] },
    { key: "aspirations", nav: "Aspirations", title: "What would you like to do next?", fields: [
      { k: "aspirations", type: "chips", label: "Pick any", options: ["Find work", "Start a business", "Learn new skills", "Government schemes", "Mentoring"] },
      { k: "interests", type: "textarea", label: "Anything else?", max: 300, vis: "private" },
    ] },
  ] },
};

/** Ordered roles that have a profile flow; primary first. "business" goes to the Business builder (G1). */
export function profileQueue(roles: string[], primary: string) {
  const ordered = [primary, ...roles.filter((r) => r !== primary)];
  return ordered.filter((r) => r in PROFILE_SCHEMAS) as RoleKey[];
}

const allFields = (fs: PField[]): PField[] => fs.flatMap((f) => (f.type === "radio" && f.reveals ? [f, ...f.reveals.fields] : [f]));

export function validateProfileStep(step: PStep, v: Record<string, unknown>) {
  const e: Record<string, string> = {};
  for (const f of step.fields) {
    const check = (x: PField) => {
      if (!("required" in x) || !x.required) return;
      const val = v[x.k];
      if (Array.isArray(val) ? !val.length : !String(val ?? "").trim()) e[x.k] = `${x.label.replace(/ \(.*\)$/, "")} is required.`;
    };
    check(f);
    if (f.type === "radio" && f.reveals && f.reveals.when.includes(String(v[f.k] ?? ""))) f.reveals.fields.forEach(check);
  }
  return e;
}

/** Keep only known keys with bounded sizes (server-side). */
export function sanitizeProfile(step: PStep, v: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const f of allFields(step.fields)) {
    const val = v[f.k];
    if (f.type === "chips" || f.type === "list") out[f.k] = (Array.isArray(val) ? val : []).map((x) => String(x).trim().slice(0, 80)).filter(Boolean).slice(0, 20);
    else if (f.type === "toggle") out[f.k] = val === true || val === "on";
    else if (f.type === "textarea") out[f.k] = String(val ?? "").slice(0, f.max);
    else out[f.k] = String(val ?? "").trim().slice(0, 150);
  }
  return out;
}
