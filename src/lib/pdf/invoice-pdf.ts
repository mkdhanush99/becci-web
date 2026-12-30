import "server-only";
// GST tax invoice PDF (A4 portrait), branded with the member's business name, logo and accent colour.
// Rule 46 fields: supplier name/address/GSTIN, number and date, recipient name/address/GSTIN, place of supply,
// HSN/SAC, description, quantity and unit, value, discount, taxable value, rate and amount of CGST/SGST/IGST,
// reverse charge, signature line. Drafts carry a DRAFT watermark and no number.
import { readFile } from "node:fs/promises";
import { safePng } from "../image-check";
import path from "node:path";
import { PDFDocument, degrees, rgb, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import { C, Writer, drawQr, loadAssets } from "./passport-pdf";
import { UPLOAD_DIR } from "../upload";
import { db } from "../db";
import { accentGold, accentHex, amountInWords, creditReasonLabel, fromMilli, rateLabel, rupees, stateLabel, stateName } from "../gst";
import type { InvoiceView } from "../invoices";

const W = 595.28, H = 841.89, M = 40;
const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const date = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const money = (p: number) => rupees(p).replace("₹", "");
const pct = (v: number) => `${(v / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`;

async function logo(doc: PDFDocument, memberId: string, docId: string): Promise<PDFImage | null> {
  if (!docId) return null;
  const d = await db.document.findFirst({ where: { id: docId, memberId, kind: "business_logo" } });
  if (!d || !/^[a-f0-9]{32}\.(jpg|png)$/.test(d.file)) return null;
  try {
    const bytes = await readFile(path.join(UPLOAD_DIR, d.file));
    if (d.file.endsWith(".png")) return safePng(bytes, 2048, 4_200_000) ? await doc.embedPng(bytes) : null; // logo only; never decode a huge PNG
    return await doc.embedJpg(bytes);
  } catch { return null; }
}

export async function renderInvoice(v: InvoiceView, memberId: string) {
  const doc = await PDFDocument.create();
  const cn = v.kind === "credit";
  const title = cn ? `Credit note ${v.number}` : v.number ? `Tax invoice ${v.number}` : "Draft invoice";
  doc.setTitle(`${title} · ${v.seller.name}`); doc.setAuthor(v.seller.name); doc.setCreator("BECCI member portal"); doc.setProducer("BECCI member portal");
  const a = await loadAssets(doc);
  const F = a.fonts;
  const w = new Writer(doc, a, F.serif);
  const accent = hex(accentHex(v.seller.accent));
  const goldHex = accentGold(v.seller.accent), gold = goldHex ? hex(goldHex) : null;
  const tint = rgb(0.965, 0.969, 0.976);
  const img = await logo(doc, memberId, v.seller.logoDoc);
  const inter = v.totals.interState;
  const qt = v.kind === "quote";
  const g = v.gst; // false: seller is not GST-registered, so this is a plain bill with no GST
  const pages: PDFPage[] = [];
  let p!: PDFPage, y = 0;

  const T = (t: string, x: number, yy: number, f = F.sans, size = 8.5, color = C.primary) => w.text(t, x, yy, f, size, color, p);
  const R = (t: string, xr: number, yy: number, f = F.sans, size = 8.5, color = C.primary) => w.text(t, xr - w.width(t, f, size), yy, f, size, color, p);
  const lines = (t: string, f: typeof F.sans, size: number, max: number) => w.wrap(t, f, size, max).filter((l, i, arr) => l || i < arr.length - 1);

  function page() {
    p = doc.addPage([W, H]); pages.push(p); w.page = p;
    p.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: accent });
    if (gold) p.drawRectangle({ x: 0, y: H - 8, width: W, height: 2, color: gold });
    if (v.status === "draft" || v.cancelled) {
      const t = v.cancelled ? "CANCELLED" : "DRAFT", size = v.cancelled ? 80 : 110;
      p.drawText(t, { x: W / 2 - (F.sansBold.widthOfTextAtSize(t, size) * Math.cos(Math.PI / 5)) / 2, y: H / 2 - 160, size, font: F.sansBold, color: rgb(0.86, 0.2, 0.2), opacity: 0.08, rotate: degrees(36) });
    }
    y = H - 34;
  }
  page();

  /* ---- header: seller (left) and document facts (right) ---- */
  let lx = M;
  if (img) {
    const s = Math.min(56 / img.height, 120 / img.width);
    p.drawImage(img, { x: M, y: y - img.height * s, width: img.width * s, height: img.height * s });
    lx = M + img.width * s + 12;
  }
  const leftMax = 300 - (lx - M);
  let ly = y - 14;
  for (const l of lines(v.seller.name || "Your business name", F.serifBold, 15, leftMax).slice(0, 2)) { T(l, lx, ly, F.serifBold, 15); ly -= 18; }
  const addr = [v.seller.address, [v.seller.city, stateName(v.seller.stateCode), v.seller.pincode].filter(Boolean).join(", ")].filter(Boolean).join(", ");
  for (const l of lines(addr, F.sans, 8.5, leftMax).slice(0, 3)) { T(l, lx, ly, F.sans, 8.5, C.secondary); ly -= 11.5; }
  if (v.seller.gstin) { T(`GSTIN ${v.seller.gstin}`, lx, ly, F.sansBold, 8.5); ly -= 11.5; }
  const contact = [v.seller.phone, v.seller.email].filter(Boolean).join("  ·  ");
  if (contact) { T(contact, lx, ly, F.sans, 8, C.secondary); ly -= 11.5; }

  const rx = W - M;
  R(qt ? (v.status === "draft" ? "DRAFT QUOTATION" : "QUOTATION") : cn ? "CREDIT NOTE" : v.status === "draft" ? (g ? "DRAFT INVOICE" : "DRAFT BILL") : g ? "TAX INVOICE" : "BILL", rx, y - 14, F.sansBold, 15, accent);
  R(qt ? `Price offer · not an invoice${g ? "" : " · no GST charged"}` : !g ? (v.status === "draft" ? "Not issued yet · no GST charged" : "Seller not registered under GST · no GST charged") : v.status === "draft" ? "Not a tax invoice until issued" : cn ? "Section 34, CGST Act · Original for recipient" : "Original for recipient", rx, y - 27, F.sans, 7.5, C.tertiary);
  const facts: [string, string][] = qt ? [
    ["Quotation no.", v.number ?? "Not sent yet"], ["Date", date(v.invoiceDate)], ["Valid until", date(v.dueDate)],
    ...(g && v.placeOfSupply ? [["Place of supply", stateLabel(v.placeOfSupply)] as [string, string]] : []),
  ] : cn ? [
    ["Credit note no.", v.number ?? ""], ["Date", date(v.invoiceDate)], ["Against invoice", v.original?.number ?? "—"], ["Invoice date", v.original ? date(v.original.date) : "—"],
    ...(g ? [["Place of supply", stateLabel(v.placeOfSupply) || "—"] as [string, string]] : []), ["Reason", creditReasonLabel(v.reason)],
  ] : !g ? [
    ["Bill no.", v.number ?? "Not issued yet"], ["Bill date", date(v.invoiceDate)], ["Due date", date(v.dueDate)],
  ] : [
    ["Invoice no.", v.number ?? "Not issued yet"], ["Invoice date", date(v.invoiceDate)], ["Due date", date(v.dueDate)],
    ["Place of supply", stateLabel(v.placeOfSupply) || "—"], ["Reverse charge", v.reverseCharge ? "Yes" : "No"],
  ];
  let fy = y - 46;
  for (const [k, val] of facts) { R(val, rx, fy, F.sansBold, 8.5); R(k, rx - Math.max(110, w.width(val, F.sansBold, 8.5) + 10), fy, F.sans, 8, C.tertiary); fy -= 12; }
  if (v.status === "paid") {
    const t = `PAID ${v.paidAt ? date(v.paidAt) : ""}`.trim(), tw = w.width(t, F.sansBold, 8) + 14;
    p.drawRectangle({ x: rx - tw, y: fy - 5, width: tw, height: 15, borderColor: rgb(0.13, 0.5, 0.3), borderWidth: 1 });
    T(t, rx - tw + 7, fy, F.sansBold, 8, rgb(0.13, 0.5, 0.3)); fy -= 18;
  }
  if (v.cancelled) {
    const t = `CANCELLED ${date(v.cancelled.at)}`, tw = w.width(t, F.sansBold, 8) + 14, red = rgb(0.7, 0.13, 0.13);
    p.drawRectangle({ x: rx - tw, y: fy - 5, width: tw, height: 15, borderColor: red, borderWidth: 1 });
    T(t, rx - tw + 7, fy, F.sansBold, 8, red); fy -= 14;
    for (const l of lines(`Reason: ${v.cancelled.reason}`, F.sans, 7.5, 220).slice(0, 3)) { R(l, rx, fy, F.sans, 7.5, red); fy -= 10; }
    fy -= 4;
  }
  y = Math.min(ly, fy) - 10;
  if (gold) { p.drawLine({ start: { x: M, y: y + 2 }, end: { x: W - M, y: y + 2 }, thickness: 0.8, color: gold }); y -= 8; }

  /* ---- bill to ---- */
  const b = v.buyer;
  const bLines = [
    ...lines([b.address, [b.city, stateName(b.stateCode), b.pincode].filter(Boolean).join(", ")].filter(Boolean).join(", "), F.sans, 8.5, 300).slice(0, 3),
  ];
  const boxH = 22 + 15 + bLines.length * 11.5 + (b.gstin ? 11.5 : 0) + (b.stateCode ? 11.5 : 0) + 8;
  p.drawRectangle({ x: M, y: y - boxH, width: W - 2 * M, height: boxH, color: tint });
  p.drawRectangle({ x: M, y: y - boxH, width: 3, height: boxH, color: gold ?? accent });
  w.overline(qt ? "Quotation for" : "Bill to", M + 14, y - 16, C.tertiary, 7, 1.2);
  let by = y - 32;
  T(b.name || "Customer", M + 14, by, F.sansBold, 10.5); by -= 14;
  for (const l of bLines) { T(l, M + 14, by, F.sans, 8.5, C.secondary); by -= 11.5; }
  if (b.gstin) { T(`GSTIN ${b.gstin}`, M + 14, by, F.sansBold, 8.5); by -= 11.5; }
  if (b.stateCode) { T(`State: ${stateLabel(b.stateCode)}`, M + 14, by, F.sans, 8.5, C.secondary); by -= 11.5; }
  y -= boxH + 16;

  /* ---- items table ---- */
  // # | Description + HSN/SAC | Qty | Rate | Discount | Taxable value | GST | Amount
  // Without GST: no Taxable value / GST columns; Description takes their width.
  const cols = g ? [
    { k: "#", w: 18, r: false }, { k: "Description", w: 172, r: false }, { k: cn ? "Returned" : "Qty", w: 46, r: true }, { k: "Rate", w: 56, r: true },
    { k: "Discount", w: 50, r: true }, { k: cn ? "Credited" : "Taxable value", w: 64, r: true }, { k: "GST", w: 50, r: true }, { k: "Amount", w: 59.28, r: true },
  ] : [
    { k: "#", w: 18, r: false }, { k: "Description", w: 286, r: false }, { k: cn ? "Returned" : "Qty", w: 46, r: true }, { k: "Rate", w: 56, r: true },
    { k: "Discount", w: 50, r: true }, { k: "Amount", w: 59.28, r: true },
  ];
  const ai = cols.length - 1;
  const xs: number[] = []; cols.reduce((x, c) => (xs.push(x), x + c.w), M);
  const head = () => {
    p.drawRectangle({ x: M, y: y - 18, width: W - 2 * M, height: 18, color: accent });
    cols.forEach((c, i) => (c.r ? R(c.k, xs[i] + c.w - 5, y - 12.5, F.sansBold, 7.5, C.white) : T(c.k, xs[i] + 5, y - 12.5, F.sansBold, 7.5, C.white)));
    y -= 18;
  };
  const need = (h: number) => { if (y - h < 70) { page(); T(`${v.seller.name} · ${v.number ?? "Draft"} (continued)`, M, y - 10, F.sans, 8, C.tertiary); y -= 24; head(); } };
  head();
  v.items.forEach((it, i) => {
    const desc = lines(it.description || "—", F.sans, 8.5, cols[1].w - 10);
    const code = `${it.kind === "service" ? "SAC" : "HSN"} ${it.hsn || "—"}`;
    const taxLine = inter ? `IGST ${money(it.igst)}` : `C+S ${money(it.cgst + it.sgst)}`;
    const h = Math.max(desc.length * 11 + (g ? 13 : 2), g ? 26 : 15) + 8;
    need(h);
    if (i % 2) p.drawRectangle({ x: M, y: y - h, width: W - 2 * M, height: h, color: rgb(0.985, 0.985, 0.99) });
    const ty = y - 13;
    T(String(i + 1), xs[0] + 5, ty, F.sans, 8.5, C.secondary);
    desc.forEach((l, j) => T(l, xs[1] + 5, ty - j * 11, F.sans, 8.5));
    if (g) T(code, xs[1] + 5, ty - desc.length * 11 - 1, F.sans, 7.5, C.tertiary);
    R(cn ? (it.creditQtyMilli ? `${fromMilli(it.creditQtyMilli)} ${it.unit}` : "—") : `${fromMilli(it.qtyMilli)} ${it.unit}`, xs[2] + cols[2].w - 5, ty, F.sans, 8.5);
    R(cn ? "—" : money(it.rate), xs[3] + cols[3].w - 5, ty, F.sans, 8.5);
    R(it.discount ? money(it.discount) : "—", xs[4] + cols[4].w - 5, ty, F.sans, 8.5);
    if (it.discount && it.discountType === "pct") R(pct(it.discountVal), xs[4] + cols[4].w - 5, ty - 11, F.sans, 7.5, C.tertiary);
    if (g) {
      R(money(it.taxable), xs[5] + cols[5].w - 5, ty, F.sans, 8.5);
      R(rateLabel(it.gstRate), xs[6] + cols[6].w - 5, ty, F.sans, 8.5);
      R(taxLine, xs[6] + cols[6].w - 5, ty - 11, F.sans, 6.5, C.tertiary);
    }
    R(money(it.amount), xs[ai] + cols[ai].w - 5, ty, F.sansBold, 8.5);
    y -= h;
    p.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.4, color: C.border });
  });
  if (!v.items.length) { need(24); T("No items yet.", M + 5, y - 15, F.sans, 8.5, C.tertiary); y -= 24; }
  y -= 14;

  /* ---- totals (right) and tax summary + words (left) ---- */
  const t = v.totals;
  const rows: [string, string, boolean?][] = [["Subtotal", money(t.subtotal)]];
  if (t.discount) rows.push(["Discount", `− ${money(t.discount)}`]);
  if (g) {
    rows.push(["Taxable value", money(t.taxable)]);
    if (inter) rows.push(["IGST", money(t.igst)]); else rows.push(["CGST", money(t.cgst)], ["SGST", money(t.sgst)]);
  }
  if (t.roundOff) rows.push(["Round off", `${t.roundOff > 0 ? "+" : "−"} ${money(Math.abs(t.roundOff))}`]);
  const sumRows = g ? t.byRate.filter((r) => r.taxable || r.rate) : [];
  need(Math.max(rows.length * 14 + 36, sumRows.length * 12 + 70));
  const tx = W - M - 200;
  let ty2 = y;
  for (const [k, val] of rows) { T(k, tx, ty2 - 10, F.sans, 8.5, C.secondary); R(val, W - M, ty2 - 10, F.sans, 8.5); ty2 -= 14; }
  p.drawRectangle({ x: tx - 8, y: ty2 - 24, width: 208, height: 24, color: accent });
  if (gold) p.drawRectangle({ x: tx - 8, y: ty2 - 24, width: 3, height: 24, color: gold });
  T(cn ? "Total credit" : "Total", tx, ty2 - 16, F.sansBold, 10.5, C.white); R(rupees(t.total), W - M - 6, ty2 - 16, F.sansBold, 11, C.white);
  ty2 -= 32;
  if (!cn && (v.credited > 0 || v.received > 0)) {
    if (v.credited > 0) { T("Less credit notes", tx, ty2 - 4, F.sans, 8.5, C.secondary); R(`− ${money(v.credited)}`, W - M, ty2 - 4, F.sans, 8.5); ty2 -= 14; }
    if (v.received > 0) { T("Received", tx, ty2 - 4, F.sans, 8.5, C.secondary); R(`− ${money(v.received)}`, W - M, ty2 - 4, F.sans, 8.5); ty2 -= 14; }
    T("Balance due", tx, ty2 - 4, F.sansBold, 9, C.primary); R(rupees(v.balance), W - M, ty2 - 4, F.sansBold, 9); ty2 -= 18;
  }

  // Tax summary by rate
  let sy = y;
  if (g) {
  w.overline("Tax summary", M, sy - 9, C.tertiary, 7, 1.2); sy -= 22;
  const sc = inter ? [["Rate", M], ["Taxable", M + 120], ["IGST", M + 200]] as const : [["Rate", M], ["Taxable", M + 100], ["CGST", M + 160], ["SGST", M + 220]] as const;
  sc.forEach(([k, x], i) => (i ? R(k, x, sy, F.sansBold, 7.5, C.secondary) : T(k, x, sy, F.sansBold, 7.5, C.secondary)));
  sy -= 12;
  for (const r of sumRows) {
    T(inter ? rateLabel(r.rate) : `${rateLabel(r.rate)} (${pct(r.rate / 2)} + ${pct(r.rate / 2)})`, M, sy, F.sans, 7.5);
    if (inter) { R(money(r.taxable), M + 120, sy, F.sans, 7.5); R(money(r.igst), M + 200, sy, F.sans, 7.5); }
    else { R(money(r.taxable), M + 100, sy, F.sans, 7.5); R(money(r.cgst), M + 160, sy, F.sans, 7.5); R(money(r.sgst), M + 220, sy, F.sans, 7.5); }
    sy -= 11;
  }
  sy -= 8;
  }
  w.overline("Amount in words", M, sy - 2, C.tertiary, 7, 1.2); sy -= 14;
  for (const l of lines(amountInWords(t.total), F.serifItalic, 9.5, tx - M - 24)) { T(l, M, sy, F.serifItalic, 9.5); sy -= 12.5; }
  y = Math.min(sy, ty2) - 14;

  /* ---- payment details, notes, terms, signature ---- */
  const s = v.seller;
  const bank: [string, string][] = ([["Bank", s.bankName], ["Account no.", s.bankAccount], ["IFSC", s.bankIfsc], ["UPI", s.upiId]] as [string, string][]).filter(([, val]) => val);
  const blocks: { title: string; text: string[] }[] = [];
  if (bank.length && v.kind === "invoice") blocks.push({ title: "Payment details", text: bank.map(([k, val]) => `${k}: ${val}`) });
  if (v.notes) blocks.push({ title: "Notes", text: [v.notes] });
  if (v.terms) blocks.push({ title: "Terms and conditions", text: [v.terms] });
  // Scan-to-pay: a UPI QR for the exact balance; the money goes straight to the business's UPI ID.
  if (v.upi && !cn) {
    const q = 92;
    need(q + 30);
    p.drawRectangle({ x: M, y: y - q - 16, width: W - 2 * M, height: q + 16, borderColor: C.border, borderWidth: 0.6 });
    drawQr(p, v.upi, M + 8, y - q - 8, q, C.primary);
    const qx = M + q + 24;
    w.overline("Scan to pay with any UPI app", qx, y - 18, C.tertiary, 7, 1.2);
    T(`${rupees(v.balance)} to ${s.upiId}`, qx, y - 36, F.sansBold, 11);
    T(`Paid directly to ${s.name}.`, qx, y - 52, F.sans, 8, C.secondary);
    if (v.payLink) { T("Or pay and tell us you have paid at:", qx, y - 68, F.sans, 8, C.secondary); T(v.payLink, qx, y - 80, F.sans, 7.5, accent); }
    y -= q + 30;
  }
  for (const bl of blocks) {
    const ls = bl.text.flatMap((tt) => lines(tt, F.sans, 8, 300));
    need(ls.length * 10.5 + 22);
    w.overline(bl.title, M, y - 9, C.tertiary, 7, 1.2); y -= 21;
    for (const l of ls) { T(l, M, y, F.sans, 8, C.secondary); y -= 10.5; }
    y -= 8;
  }
  // Signature (right-aligned block; placed beside the last block when there is room)
  need(60);
  const sigY = Math.max(y, 110);
  R(`For ${s.name}`, W - M, sigY - 6, F.sansBold, 8.5);
  p.drawLine({ start: { x: W - M - 150, y: sigY - 40 }, end: { x: W - M, y: sigY - 40 }, thickness: 0.5, color: C.border });
  R("Authorised signatory", W - M, sigY - 52, F.sans, 7.5, C.tertiary);

  /* ---- footer on every page ---- */
  pages.forEach((pg, i) => {
    w.page = pg;
    const left = qt ? (v.status === "draft" ? "Draft — not sent yet." : `Prices valid until ${date(v.dueDate)}. This quotation is not an invoice.`) : v.status === "draft" ? (g ? "Draft — not valid for GST until issued." : "Draft — not valid until issued.") : v.cancelled ? "This document has been cancelled." : `This is a computer-generated ${cn ? "credit note" : g ? "invoice" : "bill"}.`;
    w.text(left, M, 28, F.sans, 6.5, C.tertiary, pg);
    const right = `Created with the BECCI member portal · Page ${i + 1} of ${pages.length}`;
    w.text(right, W - M - w.width(right, F.sans, 6.5), 28, F.sans, 6.5, C.tertiary, pg);
  });
  return await doc.save();
}
