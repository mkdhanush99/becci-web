// src/lib/passport-types.ts  (you create it exactly like this; Claude Code owns it after adoption)
export type PassportSectionKey = "about" | "enterprise" | "catalogue" | "services" | "hours" | "locations" | "networking" | "credentials" | "presence" | "education" | "membersOnly";
export type Badge = { kind: "self-declared" | "verified"; label: string };   // "verified" only after a BECCI officer approves the exact number
export type PassportView = {
  status: "live" | "hidden" | "suspended" | "revoked";
  audience: "public" | "member";                 // which filtered view this is (server decides)
  slug: string; url: string;                     // e.g. "lakshmi-murthy", "https://passport.becci.in/lakshmi-murthy"
  passportId: string;                            // "BDP-TS-2026-000184"
  generatedAt?: string;                          // ISO; PDF only
  person: { name: string; headline: string; place: string | null; avatarUrl: string | null; roles: string[]; registeredSince: string; verified?: boolean }; // verified = KYC done (DigiLocker)
  qrSvg: string;                                 // server-generated SVG markup encoding only `url`
  sections: PassportSectionKey[];                // display order; only non-empty, permitted sections are present
  about?: { title: string | null; body: string };
  enterprise?: { name: string; category: string | null; constitution: string | null; established: string | null; serves: string | null; registrations: { label: string; maskedValue: string; badge: Badge }[] };
  catalogue?: { items: { name: string; variant: string | null; price: string | null; priceNote: string | null; imageUrl: string | null; enquireHref: string | null }[]; totalPublic: number; viewAllHref: string | null };
  services?: { items: { name: string; detail: string | null }[] };
  hours?: { lines: string[]; serviceArea: string | null };
  locations?: { lines: string[] };               // never a residential address
  networking?: { offer: string[]; seek: string[]; availability: string | null };
  credentials?: { items: { title: string; issuer: string | null; year: string | null; badge: Badge }[] };
  presence?: { links: { label: string; display: string; href: string }[] };
  education?: { institution: string; course: string | null; completion: string | null };
  membersOnly?: { fields: { label: string; value: string }[] };  // present only when audience === "member"
  enquiryHref: string | null;                    // null hides the CTA
};
export type PassportHub = { view: PassportView; sharedCount: number; privateCount: number; lastChanged: string; pdf: { lastGenerated: string | null; pages: number | null; version: number }; audienceSummary: string;
  settings: { status: "live" | "hidden"; audience: "public" | "members"; publicPdf: boolean }; sectionsOn: number; sectionsTotal: number;
  /** What a visitor of the current audience sees, section by section, with the real reason when something is not shown. */
  visible: { key: PassportSectionKey; label: string; state: "shown" | "hidden" | "empty" | "restricted"; count: number; href: string; cta: string }[] };
export type PassportConfig = { leadWith: string; sections: { key: PassportSectionKey; label: string; on: boolean; count: number | null; note: string | null }[] };
