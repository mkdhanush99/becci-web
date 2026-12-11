// On-screen rendition of the BECCI Certificate of Membership (src/lib/pdf/certificate-pdf.ts). Same layout, same
// coordinates (PDF points, A4 landscape), scaled to the container with container-query units so it never distorts.
// The PDF stays the official document; this is the preview used in the member and admin portals.
import QRCode from "qrcode";
import { CERT_COLORS as K, CERT_H, CERT_W, certDate, validityLine, type CertificateDoc } from "@/lib/pdf/certificate-pdf";

const u = (n: number) => `calc(var(--cu) * ${n})`;
const ORG = "Bahujan Entrepreneurs Chamber for Commerce & Industry";
const FONTS = `
@font-face{font-family:"BECCI Cert Title";src:url(/fonts/certificate/Cinzel-SemiBold.ttf) format("truetype");font-weight:600;font-display:swap}
@font-face{font-family:"BECCI Cert Serif";src:url(/fonts/certificate/CormorantGaramond-Medium.ttf) format("truetype");font-weight:500;font-display:swap}
@font-face{font-family:"BECCI Cert Serif";src:url(/fonts/certificate/CormorantGaramond-SemiBold.ttf) format("truetype");font-weight:600;font-display:swap}
@font-face{font-family:"BECCI Cert Serif";src:url(/fonts/certificate/CormorantGaramond-MediumItalic.ttf) format("truetype");font-weight:500;font-style:italic;font-display:swap}`;
const TITLE = '"BECCI Cert Title", Georgia, serif', SERIF = '"BECCI Cert Serif", Georgia, serif', SANS = "var(--font-onest-var), system-ui, sans-serif";

/** Text whose baseline sits `y` points above the bottom edge, centred on `cx` (or left-aligned at `x`). */
function T({ y, cx, x, size, font, color, track = 0, weight, italic, children, nowrap = true }: { y: number; cx?: number; x?: number; size: number; font: string; color: string; track?: number; weight?: number; italic?: boolean; children: React.ReactNode; nowrap?: boolean }) {
  const pos: React.CSSProperties = cx !== undefined ? { left: u(cx), transform: "translateX(-50%)" } : { left: u(x ?? 0) };
  return <span style={{ position: "absolute", ...pos, bottom: u(y - size * 0.24), fontFamily: font, fontSize: u(size), lineHeight: 1, color, letterSpacing: track ? u(track) : undefined, fontWeight: weight, fontStyle: italic ? "italic" : undefined, whiteSpace: nowrap ? "nowrap" : undefined, textAlign: "center" }}>{children}</span>;
}

export async function CertificateSheet({ d, label }: { d: CertificateDoc; label?: string }) {
  const W = CERT_W, H = CERT_H;
  const qr = await QRCode.toString(d.verifyUrl, { type: "svg", errorCorrectionLevel: "M", margin: 0, color: { dark: K.navy, light: "#0000" } });
  const role = [d.designation, d.businessName].filter(Boolean).join(", ");
  let y = H - 280;
  const roleY = role ? y : null; y = role ? y - 20 : y - 4;
  const declY = y; y -= 22; const orgY = y; y -= 20; const recY = y;
  const cols: [string, string][] = [["Membership ID", d.memberNo], ["Membership category", d.category], ["Date of issue", certDate(d.issuedOn)], ["Membership validity", validityLine(d)], ["Certificate no.", d.certNo]];
  const bx = 78, bw = W - 156, bTop = 196, colW = bw / cols.length;
  const sx = W - 252, sw = 190, sl = 84, sd = 96, scx = sx - 20, scy = 80;
  const corner = (l: number, b: number, sx_: number, sy_: number) => (
    <svg key={`${l}-${b}`} aria-hidden style={{ position: "absolute", left: u(l - (sx_ < 0 ? 46 : 0)), bottom: u(b - (sy_ < 0 ? 46 : 0)), width: u(46), height: u(46), overflow: "visible" }} viewBox="0 0 46 46">
      <g transform={`translate(${sx_ < 0 ? 46 : 0} ${sy_ < 0 ? 0 : 46}) scale(${sx_} ${-sy_})`} stroke={K.gold} strokeWidth="0.9" fill="none"><path d="M8 8 H46 M8 8 V46" /><rect x="10" y="10" width="4" height="4" fill={K.gold} stroke="none" /></g>
    </svg>
  );
  return (
    <figure aria-label={label ?? `Certificate of Membership ${d.certNo} for ${d.name}`} style={{ containerType: "inline-size", margin: 0, width: "100%" }}>
      <style>{FONTS}</style>
      <div style={{ ["--cu" as string]: `calc(100cqw / ${W})`, position: "relative", width: "100%", aspectRatio: `${W} / ${H}`, background: K.ivory, overflow: "hidden", boxShadow: "0 1px 2px rgba(6,56,95,.08), 0 12px 32px rgba(6,56,95,.10)" } as React.CSSProperties}>
        <div style={{ position: "absolute", inset: u(20), border: `${u(1.6)} solid ${K.navy}` }} />
        <div style={{ position: "absolute", inset: u(27), border: `${u(0.6)} solid ${K.gold}` }} />
        <div style={{ position: "absolute", inset: u(31), border: `${u(0.3)} solid ${K.goldSoft}` }} />
        {corner(31, 31, 1, 1)}{corner(W - 31, 31, -1, 1)}{corner(31, H - 31, 1, -1)}{corner(W - 31, H - 31, -1, -1)}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/becci-logo-navy.png" alt="" aria-hidden style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", bottom: u(268 - 52), width: u(420), opacity: 0.025 }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/becci-logo-navy.png" alt="BECCI" style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", top: u(64), width: u(116) }} />
        <T y={H - 112} cx={W / 2} size={9} font={TITLE} color={K.graphite} track={1.6} weight={600}>{ORG.toUpperCase()}</T>
        <div aria-hidden style={{ position: "absolute", left: u(W / 2 - 110), bottom: u(H - 126), width: u(220), height: 0, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ width: u(100), borderTop: `${u(0.6)} solid ${K.gold}` }} /><span style={{ width: u(6), height: u(6), background: K.gold, transform: "rotate(45deg)" }} /><span style={{ width: u(100), borderTop: `${u(0.6)} solid ${K.gold}` }} />
        </div>
        <T y={H - 172} cx={W / 2} size={28} font={TITLE} color={K.navy} track={3} weight={600}>{d.heading.toUpperCase()}</T>
        <T y={H - 206} cx={W / 2} size={15} font={SERIF} color={K.graphite} italic weight={500}>This is to certify that</T>
        <T y={H - 250} cx={W / 2} size={d.name.length > 30 ? 30 : 40} font={SERIF} color={K.navy} weight={600}>{d.name}</T>
        <div aria-hidden style={{ position: "absolute", left: u(W / 2 - 180), width: u(360), bottom: u(H - 262), borderTop: `${u(0.6)} solid ${K.gold}` }} />
        {roleY !== null && <T y={roleY} cx={W / 2} size={9.5} font={SANS} color={K.muted}>{role}</T>}
        <T y={declY} cx={W / 2} size={13.5} font={SERIF} color={K.graphite} italic weight={500}>{d.declaration}</T>
        <T y={orgY} cx={W / 2} size={16} font={SERIF} color={K.navy} weight={600}>{`${ORG} (BECCI)`}</T>
        <span style={{ position: "absolute", left: u(W / 2 - 320), width: u(640), top: u(H - recY - 10), fontFamily: SERIF, fontSize: u(12.5), lineHeight: 1.2, color: K.graphite, textAlign: "center", fontWeight: 500 }}>{d.recognition}</span>
        <div aria-hidden style={{ position: "absolute", left: u(bx), width: u(bw), bottom: u(bTop - 46), height: u(46), borderTop: `${u(0.5)} solid ${K.goldSoft}`, borderBottom: `${u(0.5)} solid ${K.goldSoft}` }} />
        {cols.map(([k, v], i) => (
          <div key={k}>
            {i > 0 && <div aria-hidden style={{ position: "absolute", left: u(bx + colW * i), bottom: u(bTop - 36), height: u(26), borderLeft: `${u(0.4)} solid ${K.goldSoft}` }} />}
            <T y={bTop - 17} cx={bx + colW * i + colW / 2} size={6.2} font={SANS} color={K.muted} track={1.1} weight={600}>{k.toUpperCase()}</T>
            <T y={bTop - 35} cx={bx + colW * i + colW / 2} size={v.length > 20 ? 10.5 : 13} font={SERIF} color={K.navy} weight={600}>{v}</T>
          </div>
        ))}
        <T y={134} cx={W / 2} size={11} font={SERIF} color={K.muted} italic weight={500}>{d.validityStatement}</T>
        <div aria-hidden style={{ position: "absolute", left: u(57), bottom: u(41), width: u(80), height: u(80), background: "#fff", border: `${u(0.5)} solid ${K.goldSoft}` }} />
        <div aria-label="Verification QR code" role="img" style={{ position: "absolute", left: u(62), bottom: u(46), width: u(70), height: u(70) }} dangerouslySetInnerHTML={{ __html: qr.replace("<svg", '<svg width="100%" height="100%"') }} />
        <T y={46 + 70 - 8} x={146} size={6.4} font={SANS} color={K.navy} track={1.1} weight={600}>VERIFY THIS CERTIFICATE</T>
        <T y={46 + 70 - 22} x={146} size={7.2} font={SANS} color={K.muted}>Scan the QR code or open the link to see its</T>
        <T y={46 + 70 - 32} x={146} size={7.2} font={SANS} color={K.muted}>current status in the BECCI membership register.</T>
        <a href={d.verifyUrl} style={{ position: "absolute", left: u(146), bottom: u(46), width: u(230), fontFamily: SANS, fontSize: u(7.2), lineHeight: 1.4, color: K.navy, wordBreak: "break-all" }}>{d.verifyUrl.replace(/^https?:\/\//, "")}</a>
        <div aria-hidden style={{ position: "absolute", left: u(sx), width: u(sw), bottom: u(sl), borderTop: `${u(0.6)} solid ${K.graphite}` }} />
        {d.signatoryName && <T y={sl - 15} cx={sx + sw / 2} size={13} font={SERIF} color={K.navy} weight={600}>{d.signatoryName}</T>}
        {d.signatoryTitle && <T y={sl - 15 - (d.signatoryName ? 12 : 0)} cx={sx + sw / 2} size={7.5} font={SANS} color={K.muted}>{d.signatoryTitle}</T>}
        <T y={sl - 15 - (d.signatoryName ? 12 : 0) - (d.signatoryTitle ? 11 : 0)} cx={sx + sw / 2} size={6.2} font={SANS} color={K.muted} track={1.1} weight={600}>AUTHORISED SIGNATORY</T>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/becci-seal.png" alt="BECCI seal" style={{ position: "absolute", left: u(scx - sd / 2), bottom: u(scy - sd / 2), width: u(sd), height: u(sd), opacity: 0.92 }} />
        {d.mark && <>
          <span aria-hidden style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%) rotate(-22deg)", fontFamily: TITLE, fontSize: u(110), color: d.mark.word === "SPECIMEN" ? K.gold : K.red, opacity: 0.16, whiteSpace: "nowrap" }}>{d.mark.word}</span>
          <T y={42} cx={W / 2} size={7.5} font={SANS} color={d.mark.word === "SPECIMEN" ? K.gold : K.red} weight={600}>{d.mark.note}</T>
        </>}
      </div>
    </figure>
  );
}
