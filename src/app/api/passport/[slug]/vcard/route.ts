import { NextResponse } from "next/server";
import { getPassportView } from "@/lib/passport";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");

// GET /api/passport/[slug]/vcard — privacy-filtered .vcf download.
// Reads only PassportView (already filtered by passport-filter.ts); never emits Aadhaar, DOB, private phone/email, or street address.
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lookup = await getPassportView(slug);
  if (lookup.kind === "members-only") return NextResponse.json({ error: "Sign in as a BECCI member to download." }, { status: 403 });
  if (lookup.kind === "not-available") return NextResponse.json({ error: "Passport not available." }, { status: 404 });

  const v = lookup.view;
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${esc(v.person.name)}`,
    `TITLE:${esc(v.person.headline)}`,
  ];
  if (v.enterprise?.name) lines.push(`ORG:${esc(v.enterprise.name)}`);
  lines.push(`URL:${esc(v.url)}`);
  if (v.presence?.links?.[0]?.href) lines.push(`URL:${esc(v.presence.links[0].href)}`);
  if (v.person.place) {
    const parts = v.person.place.split(",").map((p) => p.trim());
    const district = parts[0] ?? "";
    const state = parts[1] ?? "";
    lines.push(`ADR;TYPE=WORK:;;${esc("")};${esc(district)};${esc(state)};;India`);
  }
  const noteParts = [`BECCI Digital Passport (${v.passportId})`, v.about?.title].filter(Boolean) as string[];
  lines.push(`NOTE:${esc(noteParts.join(" — "))}`);
  lines.push("END:VCARD");

  return new NextResponse(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="${v.slug}.vcf"`,
      "Cache-Control": "no-store",
    },
  });
}
