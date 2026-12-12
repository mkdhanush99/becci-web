// Display title for an Engine record (client-safe). GeM titles are lists of category codes, so they read as
// "GeM bid <reference> · <department>" instead.
export function displayTitle(title: string, department: string, authority: string): string {
  const m = /^GeM Bid (\S+?):\s*[\d,\s]+$/.exec(title.trim());
  if (m) return `GeM bid ${m[1]}${department || authority ? ` · ${department || authority}` : ""}`;
  return title.trim();
}
