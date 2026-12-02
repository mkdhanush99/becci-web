// Share image for a Passport link (WhatsApp, LinkedIn, email previews). Built from the same server-filtered
// public view as the page: only a live, public Passport shows a name; members-only, hidden or unknown links get
// the plain BECCI card, so a preview never reveals more than the link itself would.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { getPassportView } from "@/lib/passport";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "BECCI Digital Passport";

const C = { navy: "#081A30", muted: "#AAB8C8", gold: "#C6A15B", white: "#FFFFFF" };

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const font = (n: string) => readFile(path.join(process.cwd(), "src/lib/pdf/fonts", n));
  const [serif, sans, logo] = await Promise.all([font("SourceSerif4-SemiBold.ttf"), font("Onest-Regular.ttf"), readFile(path.join(process.cwd(), "public/brand/becci-logo-white.png"))]);
  const r = await getPassportView((await params).slug);
  const v = r.kind === "view" && r.view.status === "live" && r.view.audience === "public" ? r.view : null;
  const initials = v ? v.person.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") : "";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: C.navy, padding: "64px 72px", fontFamily: "Onest" }}>
        <img src={`data:image/png;base64,${logo.toString("base64")}`} width={146} height={36} alt="BECCI" />
        {v ? (
          <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
            <div style={{ width: 140, height: 140, borderRadius: 70, background: "#E6EDF5", color: "#174A78", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Serif", fontSize: 56 }}>{initials}</div>
            <div style={{ display: "flex", flexDirection: "column", maxWidth: 840 }}>
              <div style={{ fontFamily: "Serif", fontSize: 72, lineHeight: 1.1, color: C.white }}>{v.person.name}</div>
              <div style={{ fontSize: 30, color: C.muted, marginTop: 12 }}>{v.person.headline}</div>
              {v.person.place && <div style={{ fontSize: 26, color: C.muted, marginTop: 8 }}>{v.person.place}</div>}
            </div>
          </div>
        ) : (
          <div style={{ fontFamily: "Serif", fontSize: 72, color: C.white }}>Digital Passport</div>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ width: 64, height: 3, background: C.gold }} />
          <div style={{ fontSize: 22, letterSpacing: 6, color: C.muted }}>BECCI DIGITAL PASSPORT</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Serif", data: serif, weight: 600 }, { name: "Onest", data: sans, weight: 400 }] },
  );
}
