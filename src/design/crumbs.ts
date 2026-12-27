// Breadcrumb trail for the member portal, built from the URL so every page gets one without page changes.
// Section (menu group, plain text) › menu item › sub-pages › current page. Record ids get the record type as label;
// the current page's own heading replaces it once the page has rendered (see shell.tsx).

export type Crumb = { label: string; href?: string; id?: boolean };

// Sub-page names.
const SEG: Record<string, string> = {
  new: "New", edit: "Edit", settings: "Settings", customers: "Customers", reports: "Reports", "credit-note": "Credit note",
  catalogue: "Catalogue", manage: "Manage", gallery: "Gallery", identity: "Identity", category: "Category", description: "Description",
  locations: "Locations", hours: "Hours", registrations: "Registrations", constitution: "Constitution", documents: "Documents",
  renewals: "Renewals and collections", apply: "Apply", promote: "Your listing", return: "Payment result", availability: "Availability",
  scope: "Scope", privacy: "Privacy", sections: "Sections", visibility: "Visibility", communication: "Communication", devices: "Devices",
  email: "Email", mobile: "Mobile number", download: "Download your data", delete: "Delete account", card: "Membership card",
  completion: "Profile completion", credentials: "Credentials", configure: "Configure", pdf: "PDF", checkin: "Check-in", check: "Check",
};
// Pages outside the menu.
const ROOT: Record<string, string> = { "/activities": "Activity", "/services": "Discover", "/business": "Business", "/network": "Network", "/apply": "Apply for membership", "/certificate": "Membership certificate" };
// What a record id under this segment is.
const ENTITY: Record<string, string> = {
  invoices: "Invoice", quotes: "Quotation", businesses: "Business", chapters: "Chapter", consortiums: "Consortium", exchange: "Opportunity",
  impact: "Impact entry", discover: "Details", opportunities: "Opportunity", item: "Product", pass: "Entry pass", startups: "Startup",
  gallery: "Album", service: "Service", apply: "Application", go: "Opportunity",
};
// Folders with no page of their own: no crumb, the record after them carries the label.
const NO_PAGE = new Set(["/marketplace/item", "/meetings/pass", "/innovation-hub/startups", "/financial-services/apply", "/opportunities/go"]);
const NO_PAGE_TAIL = /\/catalogue\/service$/;

const isRecord = (seg: string, parent: string) => !(seg in SEG) && parent in ENTITY && (seg.length >= 8 || /\d/.test(seg));
const words = (seg: string) => { const s = decodeURIComponent(seg).replace(/[-_]+/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); };

/** `here`: the active menu item; `section`: its menu group label (left out for Home). */
export function crumbTrail(path: string, here?: { label: string; href: string }, section?: string): Crumb[] {
  const out: Crumb[] = [];
  if (section) out.push({ label: section });
  const base = here?.href.split("?")[0];
  let start = "";
  if (here && base && (path === base || path.startsWith(`${base}/`))) { out.push({ label: here.label, href: here.href }); start = base; }
  else if (here) { out.push({ label: here.label, href: here.href }); return out; }
  else {
    const root = "/" + (path.split("/")[1] ?? "");
    out.push({ label: ROOT[root] ?? words(root.slice(1) || "Member portal"), href: root });
    start = root;
  }
  const rest = path.slice(start.length).split("/").filter(Boolean);
  let acc = start;
  for (let i = 0; i < rest.length; i++) {
    const seg = rest[i];
    const parent = (acc.split("/").pop() ?? "");
    acc += `/${seg}`;
    if (NO_PAGE.has(acc) || NO_PAGE_TAIL.test(acc)) continue;
    if (isRecord(seg, parent)) out.push({ label: ENTITY[parent], href: acc, id: true });
    else out.push({ label: SEG[seg] ?? words(seg), href: acc });
  }
  // The last crumb is the current page.
  const last = out[out.length - 1];
  if (last) delete last.href;
  return out;
}
