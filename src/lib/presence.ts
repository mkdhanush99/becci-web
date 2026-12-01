// Digital presence (Figma N1) and networking preferences (O1–O4). Shared by pages, actions and the Passport filter.
// Links are format-checked and normalised to the platform's own domain. No outbound request is made
// (avoids server-side request forgery); we never connect to the member's accounts.
import type { Vis } from "@/design/ui";

export type PlatformKey = "website" | "instagram" | "facebook" | "linkedin" | "youtube" | "x" | "whatsapp" | "google" | "other";
export type StoredLink = { id: string; platform: PlatformKey; url: string; display: string; label: string; belongsTo: string; vis: Vis };
export type Networking = {
  offer?: string[]; offerOn?: boolean; offerVis?: Vis;
  seek?: string[]; seekOn?: boolean; seekVis?: Vis;
  availability?: string[]; availabilityVis?: Vis;
  scope?: string;
};
export const MAX_LINKS = 20;

export const PLATFORMS: { key: PlatformKey; label: string; icon: "globe" | "image" | "users" | "link" | "message" | "map-pin"; placeholder: string }[] = [
  { key: "website", label: "Website", icon: "globe", placeholder: "example.in" },
  { key: "instagram", label: "Instagram", icon: "image", placeholder: "@yourhandle" },
  { key: "facebook", label: "Facebook", icon: "users", placeholder: "facebook.com/yourpage" },
  { key: "linkedin", label: "LinkedIn", icon: "users", placeholder: "linkedin.com/in/yourname" },
  { key: "youtube", label: "YouTube", icon: "link", placeholder: "youtube.com/@yourchannel" },
  { key: "x", label: "X (Twitter)", icon: "link", placeholder: "@yourhandle" },
  { key: "whatsapp", label: "WhatsApp Business", icon: "message", placeholder: "10-digit mobile number" },
  { key: "google", label: "Google Business Profile", icon: "map-pin", placeholder: "g.page/yourbusiness" },
  { key: "other", label: "Other link", icon: "link", placeholder: "https://…" },
];
export const platform = (k: string) => PLATFORMS.find((p) => p.key === k);
/** Rows shown as "Not added" in N1 when the member has no link for them. */
export const SUGGESTED: PlatformKey[] = ["website", "instagram", "facebook", "linkedin", "youtube", "whatsapp"];

const HANDLE = /^[A-Za-z0-9._]{1,30}$/;
function hostPath(v: string, hosts: string[]): string | null {
  const s = v.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/^m\./i, "");
  const host = s.split(/[/?#]/)[0].toLowerCase();
  if (!hosts.includes(host)) return null;
  const path = s.slice(host.length).split(/[?#]/)[0].replace(/\/+$/, "");
  return path && /^[/A-Za-z0-9._@%-]+$/.test(path) ? path : null;
}

/** Normalise a member-typed handle/URL to a canonical https link on the platform's domain. */
export function normaliseLink(p: PlatformKey, raw: string): { url: string; display: string } | { error: string } {
  const v = raw.trim();
  if (!v) return { error: "Enter a handle or link." };
  const bad = (example: string) => ({ error: `This doesn't look like a valid link. Check the spelling (${example}).` });
  switch (p) {
    case "website":
    case "other": {
      const url = /^https?:\/\//i.test(v) ? v : `https://${v}`;
      try {
        const u = new URL(url);
        if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".") || u.username || u.password) return bad("example.in");
        return { url: u.toString().replace(/\/$/, ""), display: u.host.replace(/^www\./, "") + u.pathname.replace(/\/$/, "") };
      } catch { return bad("example.in"); }
    }
    case "instagram":
    case "x": {
      const hosts = p === "instagram" ? ["instagram.com"] : ["x.com", "twitter.com"];
      const h = v.startsWith("@") ? v.slice(1) : HANDLE.test(v) ? v : hostPath(v, hosts)?.split("/")[1];
      if (!h || !HANDLE.test(h)) return bad(p === "instagram" ? "instagram.com/yourhandle" : "x.com/yourhandle");
      return { url: `https://${p === "instagram" ? "instagram.com" : "x.com"}/${h}`, display: `@${h}` };
    }
    case "facebook": {
      const path = hostPath(v, ["facebook.com", "fb.com"]);
      return path ? { url: `https://facebook.com${path}`, display: `facebook.com${path}` } : bad("facebook.com");
    }
    case "linkedin": {
      const path = hostPath(v, ["linkedin.com", "in.linkedin.com"]);
      return path && /^\/(in|company|school)\//.test(path) ? { url: `https://linkedin.com${path}`, display: `linkedin.com${path}` } : bad("linkedin.com/in/yourname");
    }
    case "youtube": {
      const path = hostPath(v, ["youtube.com"]);
      return path && /^\/(@|c\/|channel\/|user\/)/.test(path) ? { url: `https://youtube.com${path}`, display: `youtube.com${path}` } : bad("youtube.com/@yourchannel");
    }
    case "google": {
      const path = hostPath(v, ["g.page", "maps.app.goo.gl", "goo.gl", "google.com", "business.google.com"]);
      const host = v.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0].toLowerCase();
      return path ? { url: `https://${host}${path}`, display: `${host}${path}` } : bad("g.page/yourbusiness");
    }
    case "whatsapp": {
      const d = v.replace(/[\s()+-]/g, "").replace(/^91(?=\d{10}$)/, "").replace(/^0(?=\d{10}$)/, "");
      if (!/^[6-9]\d{9}$/.test(d)) return { error: "Enter a 10-digit Indian mobile number." };
      return { url: `https://wa.me/91${d}`, display: `+91 ${d.slice(0, 5)} •••${d.slice(8)}` };
    }
  }
}

// Figma O1–O3 master lists (BECCI master data; editable by admins later, Figma U4).
export const OFFER = ["Products", "Services", "Employment", "Internships", "Distributorship", "Franchise", "Mentoring", "Training", "Partnerships", "Vendor supply", "Bulk purchases", "Investment opportunities", "Other"];
export const SEEK = ["Customers", "Suppliers", "Distributors", "Dealers", "Franchise partners", "Investors", "Joint ventures", "Manufacturers", "Service providers", "Export buyers", "Import suppliers", "Procurement", "Technology partners", "Mentors", "Other"];
export const AVAILABILITY = ["Accepting orders", "Taking projects", "Appointing distributors", "Appointing franchisees", "Seeking partners", "Available for consulting", "Hiring", "Other"];
export const scopes = (district: string, state: string) => [
  { value: "district", label: district ? `My district (${district})` : "My district" },
  { value: "state", label: state || "My state" },
  { value: "south", label: "South India" }, { value: "india", label: "Pan-India" }, { value: "international", label: "International" },
];
export const scopeLabel = (v: string | undefined, district: string, state: string) => scopes(district, state).find((s) => s.value === v)?.label.replace(/^My district \((.+)\)$/, "$1") ?? null;
export const onlyFrom = (list: string[], allowed: string[]) => [...new Set((Array.isArray(list) ? list : []).filter((x) => allowed.includes(x)))];

// Figma M1 — credentials and achievements (self-declared; verification is P1).
export type Credential = { id: string; title: string; issuer: string; year: string; vis: Vis };
export const MAX_CREDENTIALS = 30;
export const CREDENTIAL_YEARS = Array.from({ length: 60 }, (_, i) => String(new Date().getFullYear() - i));
