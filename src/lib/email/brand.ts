// BECCI institutional email identity. Official palette; logo is the official kit rasterised (never redrawn).
export const C = {
  midnight: "#081A30", sapphire: "#174A78", royal: "#10365C", gold: "#C6A15B", mutedGold: "#A9874C",
  ivory: "#F7F5EF", silver: "#D9E2EC", secondary: "#AAB8C8", surface: "#10243B", ink: "#121826", body: "#3B4657", white: "#FFFFFF",
} as const;
export const ORG_EMAIL = {
  name: "BAHUJAN ENTREPRENEURS CHAMBER FOR COMMERCE & INDUSTRY",
  headline: "Building Businesses · Building Bharat",
  promise: "Building Businesses • Building Bharat.",
  office: "H No.1-10-176, AltF Green Tower, Main Road, Begumpet-500016, Telangana, India.",
  grievance: "grievance@becci.in",
  website: "https://becci.in/",
};
/** Absolute base URL of the member portal (links and hosted images in email must be absolute). */
export const portal = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const assetBase = () => (process.env.EMAIL_ASSET_BASE_URL || portal()).replace(/\/$/, "");
