import "server-only";
// Membership certificate (A4 landscape) and payment receipt (A5) PDFs, generated on request from the membership
// register. Nothing is stored; the same record always renders the same document. Shares fonts, logos and text
// helpers with the Passport PDF.
import { PDFDocument, degrees, rgb } from "pdf-lib";
import { C, Writer, loadAssets } from "./passport-pdf";

const ORG = "Bahujan Entrepreneurs Chamber for Commerce & Industry";
const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export type CertificateData = { name: string; memberNo: string; category: string | null; memberSince: Date; validFrom: Date | null; validUntil: Date | null; issuedOn: Date };

export async function renderCertificate(d: CertificateData) {
  const doc = await PDFDocument.create();
  doc.setTitle(`BECCI membership certificate · ${d.memberNo}`); doc.setAuthor("BECCI"); doc.setCreator("BECCI member portal"); doc.setProducer("BECCI member portal");
  const a = await loadAssets(doc);
  const W = 841.89, H = 595.28;
  const w = new Writer(doc, a, a.fonts.serif);
  const p = (w.page = doc.addPage([W, H]));
  const F = a.fonts;
  p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(0.969, 0.961, 0.937) }); // warm ivory
  p.drawRectangle({ x: 22, y: 22, width: W - 44, height: H - 44, borderColor: C.navy, borderWidth: 2 });
  p.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderColor: C.gold, borderWidth: 0.75 });
  const centre = (t: string, y: number, f: typeof F.sans, size: number, color = C.primary) => w.text(t, (W - w.width(t, f, size)) / 2, y, f, size, color, p);
  p.drawImage(a.logoNavy, { x: (W - 130) / 2, y: H - 108, width: 130, height: 32 });
  centre(ORG.toUpperCase(), H - 132, F.sansBold, 8.5, C.tertiary);
  centre("Certificate of Membership", H - 196, F.serifBold, 34, C.navy);
  p.drawLine({ start: { x: W / 2 - 40, y: H - 214 }, end: { x: W / 2 + 40, y: H - 214 }, thickness: 1.2, color: C.gold });
  centre("This is to certify that", H - 252, F.serifItalic, 14, C.secondary);
  const nameSize = w.width(d.name, F.serifBold, 30) > W - 200 ? 24 : 30;
  centre(d.name, H - 296, F.serifBold, nameSize, C.primary);
  centre(`is a ${d.category ? `${d.category.replace(/\s*membership$/i, "")} ` : ""}member of the ${ORG}.`, H - 330, F.sans, 12, C.secondary);
  // Facts row
  const facts: [string, string][] = [["Membership no.", d.memberNo], ["Member since", fmt(d.memberSince)]];
  if (d.validUntil) facts.push(["Valid until", fmt(d.validUntil)]);
  const colW = 180, startX = (W - colW * facts.length) / 2;
  facts.forEach(([k, v], i) => {
    const x = startX + i * colW;
    w.text(k.toUpperCase(), x + (colW - w.width(k.toUpperCase(), F.sansBold, 7.5)) / 2, 168, F.sansBold, 7.5, C.tertiary, p);
    w.text(v, x + (colW - w.width(v, F.sansBold, 12)) / 2, 150, F.sansBold, 12, C.primary, p);
  });
  centre("Building Businesses • Building Bharat.", 104, F.serifItalic, 11, C.accent);
  centre(`Issued ${fmt(d.issuedOn)} from the BECCI membership register through the member portal. To confirm a membership, contact the BECCI Secretariat.`, 62, F.sans, 7.5, C.tertiary);
  return { bytes: await doc.save() };
}

export type ReceiptData = {
  receiptNo: string; name: string; memberRef: string; amount: number; method: string; reference: string; purpose: string;
  paidOn: Date; periodFrom: Date | null; periodTo: Date | null; note: string; recordedOn: Date; voided: { on: Date; reason: string } | null;
};

export async function renderReceipt(d: ReceiptData) {
  const doc = await PDFDocument.create();
  doc.setTitle(`BECCI payment record · ${d.receiptNo}`); doc.setAuthor("BECCI"); doc.setCreator("BECCI member portal"); doc.setProducer("BECCI member portal");
  const a = await loadAssets(doc);
  const W = 419.53, H = 595.28; // A5 portrait
  const w = new Writer(doc, a, a.fonts.serif);
  const p = (w.page = doc.addPage([W, H]));
  const F = a.fonts, X = 36;
  p.drawRectangle({ x: 0, y: H - 88, width: W, height: 88, color: C.navy });
  p.drawImage(a.logoWhite, { x: X, y: H - 56, width: 81, height: 20 });
  w.text("PAYMENT RECORD", W - X - w.width("PAYMENT RECORD", F.sansBold, 8), H - 46, F.sansBold, 8, C.gold, p);
  w.text(d.receiptNo, W - X - w.width(d.receiptNo, F.sans, 9), H - 62, F.sans, 9, C.white, p);
  let y = H - 128;
  w.text(`₹${d.amount.toLocaleString("en-IN")}`, X, y, F.serifBold, 28, C.primary, p); y -= 20;
  w.text(`${d.purpose} · ${d.method}`, X, y, F.sans, 10, C.secondary, p); y -= 30;
  const rows: [string, string][] = [
    ["Received from", d.name], ["Member", d.memberRef], ["Date received", fmt(d.paidOn)], ["Method", d.method],
    ...(d.reference ? [["Reference", d.reference] as [string, string]] : []),
    ...(d.periodFrom && d.periodTo ? [["Membership period", `${fmt(d.periodFrom)} to ${fmt(d.periodTo)}`] as [string, string]] : []),
    ...(d.note ? [["Note", d.note] as [string, string]] : []),
    ["Recorded", `${fmt(d.recordedOn)} by the BECCI Secretariat`],
  ];
  for (const [k, v] of rows) {
    p.drawLine({ start: { x: X, y: y + 14 }, end: { x: W - X, y: y + 14 }, thickness: 0.5, color: C.border });
    w.text(k, X, y, F.sans, 8.5, C.tertiary, p);
    for (const [i, l] of w.wrap(v, F.sans, 9.5, W - X - 150).entries()) w.text(l, 150, y - i * 13, F.sans, 9.5, C.primary, p);
    y -= Math.max(1, w.wrap(v, F.sans, 9.5, W - X - 150).length) * 13 + 12;
  }
  y -= 8;
  for (const l of w.wrap("This is the Secretariat's record of a payment received offline. It is not a tax invoice and not an online payment confirmation.", F.sans, 8, W - 2 * X)) { w.text(l, X, y, F.sans, 8, C.tertiary, p); y -= 12; }
  w.text(ORG, X, 36, F.sans, 7, C.tertiary, p);
  if (d.voided) {
    p.drawText("VOID", { x: W / 2 - 110, y: H / 2 - 60, size: 96, font: F.sansBold, color: rgb(0.635, 0.231, 0.165), opacity: 0.22, rotate: degrees(30) });
    w.text(`Voided ${fmt(d.voided.on)}: ${d.voided.reason}`.slice(0, 110), X, 52, F.sansBold, 8, rgb(0.635, 0.231, 0.165), p);
  }
  return { bytes: await doc.save() };
}
