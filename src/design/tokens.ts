// BECCI member app design tokens: one place for the brand values the member app uses.
// Every value below already exists in the repository; nothing here is new or invented:
//  • logo navy and gold: public/brand/becci-logo-navy.svg (#0A2352) and the certificate seal / card finish (#C6A15B);
//  • surfaces, text, actions, borders and status: the "04 — BECCI Design System" Figma variables in globals.css
//    (`--color-bg-*`, `--color-text-*`, `--color-action-*`, `--color-border-*`, `--color-status-*`);
//  • type: Onest (UI) and Source Serif 4 (display), loaded in src/app/layout.tsx.
// CSS reads the same values through Tailwind classes (`bg-bg-inverse`, `text-signature-gold` …); this file is for
// the few places that need them in TypeScript (inline styles, canvas, SVG) and as the written reference.
export const BRAND = {
  logoNavy: "#0A2352",
  inverse: "#081A30", // deepest navy: hero bands, membership card
  inverseRaised: "#10243B",
  action: "#10365C", // primary buttons, active tab
  actionHover: "#081A30",
  accentText: "#174A78", // links, icons on light surfaces
  accentSoft: "#E6EDF5", // icon tiles, selected rows
  gold: "#C6A15B", // verified, accredited and membership accents only (one per view)
  goldDeep: "#A9874C",
  goldText: "#7A5C22", // gold as text on light surfaces (passes 4.5:1)
  page: "#F7F5EF",
  surface: "#FFFFFF",
  subtle: "#FBFAF6",
  muted: "#EFEBE1",
  text: "#121826",
  textSecondary: "#4A5568",
  textTertiary: "#5E6878",
  onInverse: "#FFFFFF",
  onInverseMuted: "#AAB8C8",
  border: "#D9E2EC",
  borderSubtle: "#E6ECF2",
  borderStrong: "#7D8A9C",
  focus: "#174A78",
  success: "#1F6B4A", successBg: "#E3F1EA",
  warning: "#8A6516", warningBg: "#F6EEDB",
  error: "#A23B2A", errorBg: "#F7E4E0",
  info: "#174A78", infoBg: "#E3ECF6",
} as const;

export const RADIUS = { sm: 4, md: 8, lg: 12, card: 16, sheet: 24, pill: 9999 } as const;
export const SPACE = [0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64] as const;
/** Motion: state changes 150–200 ms ease-out; entrances 320 ms, staggered 40 ms; nothing loops except loaders. */
export const MOTION = { fast: 150, base: 200, enter: 320, stagger: 40, ease: "cubic-bezier(.2,.7,.2,1)" } as const;
/** Minimum touch target and body size for every member screen. */
export const A11Y = { target: 48, body: 16 } as const;
