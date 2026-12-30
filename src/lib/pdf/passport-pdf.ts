import "server-only";
// S6 PDF Passport (Figma 19:1324 cover, 19:1555 / 19:1625 content pages, 19:1668 student cover).
// Generated on the server from an already-filtered PassportView: nothing outside the view can reach the PDF.
// Pure JS (pdf-lib + fontkit), so it runs on the Hostinger Node runtime without a browser.
// Fonts: Onest + Source Serif 4 (OFL, see fonts/OFL.txt). QR is drawn as vectors and encodes only view.url.
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import QRCode from "qrcode";
import type { PassportSectionKey, PassportView } from "../passport-types";

export const W = 595.28, H = 841.89, M = 56; // A4 in points, 56pt side margins
const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
export const C = {
  navy: hex("#081A30"), white: hex("#FFFFFF"), muted: hex("#AAB8C8"), gold: hex("#C6A15B"), primary: hex("#121826"),
  secondary: hex("#4A5568"), tertiary: hex("#5E6878"), border: hex("#D9E2EC"), soft: hex("#E6EDF5"), accent: hex("#174A78"), subtle: hex("#FBFAF6"),
};

export type Fonts = { sans: PDFFont; sansBold: PDFFont; serif: PDFFont; serifBold: PDFFont; serifItalic: PDFFont };
export type Assets = { fonts: Fonts; logoWhite: PDFImage; logoNavy: PDFImage };

const root = () => process.cwd();
export async function loadAssets(doc: PDFDocument): Promise<Assets> {
  doc.registerFontkit(fontkit);
  const f = (n: string) => readFile(path.join(root(), "src/lib/pdf/fonts", n));
  const [sans, sansBold, serif, serifBold, serifItalic, lw, ln] = await Promise.all([
    f("Onest-Regular.ttf"), f("Onest-SemiBold.ttf"), f("SourceSerif4-Regular.ttf"), f("SourceSerif4-SemiBold.ttf"), f("SourceSerif4-Italic.ttf"),
    readFile(path.join(root(), "public/brand/becci-logo-white.png")), readFile(path.join(root(), "public/brand/becci-logo-navy.png")),
  ]);
  return {
    fonts: {
      sans: await doc.embedFont(sans, { subset: true }), sansBold: await doc.embedFont(sansBold, { subset: true }),
      serif: await doc.embedFont(serif, { subset: true }), serifBold: await doc.embedFont(serifBold, { subset: true }), serifItalic: await doc.embedFont(serifItalic, { subset: true }),
    },
    logoWhite: await doc.embedPng(lw), logoNavy: await doc.embedPng(ln),
  };
}

/* ---------- text with per-glyph fallback (Onest has no ₹; Source Serif does) ---------- */
const charsets = new WeakMap<PDFFont, Set<number>>();
const has = (f: PDFFont, cp: number) => { let s = charsets.get(f); if (!s) { s = new Set(f.getCharacterSet()); charsets.set(f, s); } return s.has(cp); };
const clean = (t: string) => t.replace(/[\u0000-\u0008\u000B-\u001F​-‏﻿]/g, "").replace(/\t/g, " ");
function runs(t: string, f: PDFFont, fb: PDFFont) {
  const out: { t: string; f: PDFFont }[] = [];
  for (const ch of clean(t)) {
    const cp = ch.codePointAt(0)!;
    const use = has(f, cp) ? f : has(fb, cp) ? fb : null;
    const c = use ? ch : "?";
    const ff = use ?? f;
    const last = out[out.length - 1];
    if (last && last.f === ff) last.t += c; else out.push({ t: c, f: ff });
  }
  return out;
}

export class Writer {
  page!: PDFPage;
  y = 0;
  pages: PDFPage[] = [];
  constructor(readonly doc: PDFDocument, readonly a: Assets, private fb: PDFFont) {}
  get F() { return this.a.fonts; }

  width(t: string, f: PDFFont, size: number) { return runs(t, f, this.fb).reduce((w, r) => w + r.f.widthOfTextAtSize(r.t, size), 0); }
  text(t: string, x: number, y: number, f: PDFFont, size: number, color: RGB, page = this.page) {
    let cx = x;
    for (const r of runs(t, f, this.fb)) { page.drawText(r.t, { x: cx, y, size, font: r.f, color }); cx += r.f.widthOfTextAtSize(r.t, size); }
    return cx;
  }
  /** Word-wrap to `max` points (long words are split). */
  wrap(t: string, f: PDFFont, size: number, max: number) {
    const lines: string[] = [];
    for (const para of clean(t).split(/\n/)) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (this.width(next, f, size) <= max) { line = next; continue; }
        if (line) lines.push(line);
        let w = word;
        while (this.width(w, f, size) > max) {
          // Longest prefix that fits, by binary search: O(log n) measurements per line, not O(n).
          let lo = 1, hi = w.length - 1;
          while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.width(w.slice(0, mid), f, size) <= max) lo = mid; else hi = mid - 1; }
          lines.push(w.slice(0, lo)); w = w.slice(lo);
        }
        line = w;
      }
      lines.push(line);
    }
    return lines;
  }
  overline(t: string, x: number, y: number, color: RGB, size = 7.5, spacing = 1.6, page = this.page) {
    let cx = x;
    for (const ch of t.toUpperCase()) { this.text(ch, cx, y, this.F.sansBold, size, color, page); cx += this.width(ch, this.F.sansBold, size) + spacing; }
  }

  /* content pages */
  newPage() {
    this.page = this.doc.addPage([W, H]);
    this.pages.push(this.page);
    this.page.drawImage(this.a.logoNavy, { x: M, y: H - 48 - 16, width: 65, height: 16 });
    this.page.drawLine({ start: { x: M, y: H - 80 }, end: { x: W - M, y: H - 80 }, thickness: 0.5, color: C.border });
    this.y = H - 112;
  }
  need(h: number) { if (this.y - h < 72) this.newPage(); }
  para(t: string, f: PDFFont, size: number, color: RGB, lead: number, x = M, max = W - 2 * M) {
    for (const l of this.wrap(t, f, size, max)) { this.need(lead); this.text(l, x, this.y - size, f, size, color); this.y -= lead; }
  }
  heading(over: string, title: string) {
    this.need(70);
    this.overline(over, M, this.y - 8, C.tertiary);
    this.y -= 20;
    for (const l of this.wrap(title, this.F.serifBold, 18, W - 2 * M)) { this.text(l, M, this.y - 18, this.F.serifBold, 18, C.primary); this.y -= 24; }
    this.y -= 8;
  }
  rule() { this.page.drawLine({ start: { x: M, y: this.y }, end: { x: W - M, y: this.y }, thickness: 0.5, color: C.border }); }
  pill(label: string, xRight: number, yBase: number) {
    const w = this.width(label, this.F.sans, 7.5) + 18;
    this.page.drawRectangle({ x: xRight - w, y: yBase - 4, width: w, height: 14, borderColor: C.border, borderWidth: 0.75, color: C.white });
    this.page.drawCircle({ x: xRight - w + 6, y: yBase + 3, size: 1.6, color: C.tertiary });
    this.text(label, xRight - w + 11, yBase, this.F.sans, 7.5, C.secondary);
  }
}

export function drawQr(page: PDFPage, url: string, x: number, y: number, size: number, color = C.navy) {
  const q = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = q.modules.size, cell = size / n;
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!q.modules.get(r, c)) { c++; continue; }
      let e = c; while (e < n && q.modules.get(r, e)) e++;
      page.drawRectangle({ x: x + c * cell, y: y + size - (r + 1) * cell, width: (e - c) * cell + 0.05, height: cell + 0.05, color });
      c = e;
    }
  }
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
const ist = (d: Date) => `${d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })} IST`;

function cover(w: Writer, v: PassportView) {
  const p = w.page = w.doc.addPage([W, H]);
  w.pages.push(p);
  const F = w.F;
  p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.navy });
  p.drawImage(w.a.logoWhite, { x: 48, y: H - 64 - 18, width: 73, height: 18 });
  w.overline("BECCI Digital Passport", 48, H - 190, C.muted, 7.5, 2.4, p);
  p.drawCircle({ x: 48 + 48, y: H - 254, size: 48, color: C.soft });
  const ini = initials(v.person.name);
  w.text(ini, 96 - w.width(ini, F.serifBold, 26) / 2, H - 263, F.serifBold, 26, C.accent, p);
  let y = H - 350;
  for (const l of w.wrap(v.person.name, F.serifBold, 32, W - 96)) { w.text(l, 48, y, F.serifBold, 32, C.white, p); y -= 38; }
  y -= 4;
  for (const l of w.wrap(v.person.headline, F.sans, 10.5, W - 96)) { w.text(l, 48, y, F.sans, 10.5, C.muted, p); y -= 15; }
  y -= 10;
  p.drawLine({ start: { x: 48, y }, end: { x: 96, y }, thickness: 1, color: C.gold });
  y -= 26;
  const excerpt = v.about?.body ?? (v.education ? [v.education.course, v.education.institution].filter(Boolean).join(", ") : "");
  if (excerpt) {
    const lines = w.wrap(excerpt, F.serifItalic, 11.5, 430).slice(0, 4);
    if (lines.length === 4 && w.wrap(excerpt, F.serifItalic, 11.5, 430).length > 4) lines[3] = `${lines[3].replace(/\s+\S*$/, "")}…`;
    for (const l of lines) { w.text(l, 48, y, F.serifItalic, 11.5, C.muted, p); y -= 17; }
  }
  // Facts block (bottom-left) and QR card (bottom-right)
  const facts: [string, string][] = [["Passport ID", v.passportId || "—"]];
  if (v.person.roles.length) facts.push(["Roles", v.person.roles.join(" · ")]);
  if (v.person.place) facts.push(["Location", v.person.place]);
  facts.push(["Status", `Registered with BECCI · ${v.person.verified ? "KYC verified" : "Mobile confirmed"} · ${v.person.registeredSince}`]);
  let fy = 92 + facts.length * 36;
  for (const [k, val] of facts) {
    w.overline(k, 48, fy, C.muted, 6.5, 1.2, p);
    w.text(w.wrap(val, F.sansBold, 9.5, 340)[0] ?? "", 48, fy - 14, F.sansBold, 9.5, C.white, p);
    fy -= 36;
  }
  p.drawRectangle({ x: W - 48 - 116, y: 92, width: 116, height: 132, color: C.white });
  drawQr(p, v.url, W - 48 - 106, 124, 96);
  const sc = "Scan for live profile";
  w.text(sc, W - 48 - 58 - w.width(sc, F.sans, 6.5) / 2, 104, F.sans, 6.5, C.secondary, p);
}

function section(w: Writer, k: PassportSectionKey, v: PassportView) {
  const F = w.F, full = W - 2 * M;
  switch (k) {
    case "about": if (!v.about) return;
      w.heading("About", v.about.title ?? "About");
      w.para(v.about.body, F.sans, 10.5, C.secondary, 16); break;
    case "enterprise": { const e = v.enterprise; if (!e) return;
      w.heading("Enterprise", e.name);
      const cells = ([["Category", e.category], ["Constitution", e.constitution], ["Established", e.established], ["Serves", e.serves]] as [string, string | null][]).filter(([, x]) => x);
      if (cells.length) {
        const cw = full / cells.length;
        const wrapped = cells.map(([, x]) => w.wrap(x!, F.sans, 9.5, cw - 20));
        const h = 34 + Math.max(...wrapped.map((l) => l.length)) * 13;
        w.need(h + 8);
        w.page.drawRectangle({ x: M, y: w.y - h, width: full, height: h, borderColor: C.border, borderWidth: 0.75, color: C.white });
        cells.forEach(([label], i) => {
          const x = M + i * cw + 12;
          if (i) w.page.drawLine({ start: { x: M + i * cw, y: w.y - 8 }, end: { x: M + i * cw, y: w.y - h + 8 }, thickness: 0.5, color: C.border });
          w.text(label, x, w.y - 18, F.sans, 7.5, C.tertiary);
          wrapped[i].forEach((l, j) => w.text(l, x, w.y - 32 - j * 13, F.sans, 9.5, C.primary));
        });
        w.y -= h + 14;
      }
      for (const r of e.registrations) { w.need(18); w.text(`${r.label} ${r.maskedValue}`, M, w.y - 9, F.sans, 9.5, C.secondary); w.pill(r.badge.label, M + w.width(`${r.label} ${r.maskedValue}`, F.sans, 9.5) + 12 + w.width(r.badge.label, F.sans, 7.5) + 18, w.y - 9); w.y -= 20; }
      break; }
    case "catalogue": { const c = v.catalogue; if (!c) return;
      w.heading("Catalogue", "Featured products");
      for (const it of c.items) {
        w.need(40);
        w.text(it.name, M, w.y - 11, F.sansBold, 10.5, C.primary);
        const price = it.price ?? it.priceNote ?? "";
        if (price) w.text(price, W - M - w.width(price, F.sans, 9.5), w.y - 11, F.sans, 9.5, it.price ? C.primary : C.tertiary);
        if (it.variant) w.text(it.variant, M, w.y - 25, F.sans, 8.5, C.tertiary);
        w.y -= it.variant ? 34 : 22; w.rule(); w.y -= 8;
      }
      if (c.totalPublic > c.items.length) { w.need(16); w.text(`${c.totalPublic} products in total — see the live Passport for all of them.`, M, w.y - 9, F.sans, 8.5, C.tertiary); w.y -= 18; }
      break; }
    case "services": if (!v.services) return;
      w.heading("Services", "Services");
      for (const s of v.services.items) { w.need(30); w.text(s.name, M, w.y - 11, F.sansBold, 10.5, C.primary); w.y -= 16; if (s.detail) w.para(s.detail, F.sans, 9, C.tertiary, 13); w.y -= 6; }
      break;
    case "hours": if (!v.hours) return;
      w.heading("Hours", "Hours and service area");
      for (const l of v.hours.lines) w.para(l, F.sans, 10, C.secondary, 15);
      if (v.hours.serviceArea) w.para(`Service area: ${v.hours.serviceArea}`, F.sans, 10, C.secondary, 15);
      break;
    case "locations": if (!v.locations) return;
      w.heading("Locations", "Locations");
      for (const l of v.locations.lines) w.para(l, F.sans, 10, C.secondary, 15);
      break;
    case "networking": { const n = v.networking; if (!n) return;
      w.heading("Networking", "Open to");
      const cols = ([["I offer", n.offer], ["I seek", n.seek]] as [string, string[]][]).filter(([, l]) => l.length);
      if (cols.length) {
        const cw = (full - 16 * (cols.length - 1)) / cols.length;
        const rows = cols.map(([, l]) => l.flatMap((x) => w.wrap(x, F.sans, 9.5, cw - 40)));
        const h = 38 + Math.max(...rows.map((r) => r.length)) * 16;
        w.need(h + 8);
        cols.forEach(([title, items], i) => {
          const x = M + i * (cw + 16);
          w.page.drawRectangle({ x, y: w.y - h, width: cw, height: h, borderColor: C.border, borderWidth: 0.75, color: C.white });
          w.text(title, x + 14, w.y - 20, F.sansBold, 10.5, C.primary);
          let yy = w.y - 38;
          for (const it of items) for (const [j, l] of w.wrap(it, F.sans, 9.5, cw - 40).entries()) {
            if (j === 0) w.page.drawSvgPath("M1 5 L4 8 L10 1", { x: x + 14, y: yy + 9, borderColor: C.accent, borderWidth: 1.3 });
            w.text(l, x + 30, yy, F.sans, 9.5, C.primary); yy -= 16;
          }
        });
        w.y -= h + 12;
      }
      if (n.availability) w.para(`Currently: ${n.availability}`, F.sans, 9.5, C.secondary, 14);
      break; }
    case "credentials": if (!v.credentials) return;
      w.heading("Credentials", "Recognition");
      for (const c of v.credentials.items) {
        const sub = [c.issuer, c.year].filter(Boolean).join(" · ");
        const lines = w.wrap(c.title, F.sansBold, 10.5, full - 110);
        w.need(lines.length * 15 + (sub ? 14 : 0) + 14);
        const top = w.y;
        lines.forEach((l, i) => w.text(l, M, top - 11 - i * 15, F.sansBold, 10.5, C.primary));
        w.pill(c.badge.label, W - M, top - 11);
        w.y = top - lines.length * 15;
        if (sub) { w.text(sub, M, w.y - 9, F.sans, 8.5, C.tertiary); w.y -= 14; }
        w.y -= 8; w.rule(); w.y -= 8;
      }
      break;
    case "presence": if (!v.presence) return;
      w.heading("Find us", "Online");
      for (const l of v.presence.links) w.para(`${l.label} · ${l.display}`, F.sans, 10, C.secondary, 16);
      break;
    case "education": { const e = v.education; if (!e) return;
      w.heading("Education", e.institution);
      for (const l of [e.course, e.completion].filter(Boolean) as string[]) w.para(l, F.sans, 10, C.secondary, 15);
      break; }
    case "membersOnly": if (!v.membersOnly) return;
      w.heading("For BECCI members", "Member details");
      for (const f of v.membersOnly.fields) { w.need(16); w.text(`${f.label}:`, M, w.y - 10, F.sans, 9.5, C.tertiary); w.text(f.value, M + 110, w.y - 10, F.sans, 10, C.primary); w.y -= 18; }
      break;
  }
  w.y -= 22;
}

export type PdfResult = { bytes: Uint8Array; pages: number };

/** Render an already-filtered PassportView. `version` is the snapshot number shown in the footer. */
export async function renderPassportPdf(view: PassportView, opts: { version: number; at?: Date; joinUrl?: string }): Promise<PdfResult> {
  const doc = await PDFDocument.create();
  const at = opts.at ?? new Date();
  doc.setTitle(`${view.person.name} — BECCI Digital Passport`);
  doc.setAuthor("BECCI Digital Passport");
  doc.setSubject(`${view.audience === "member" ? "BECCI-members" : "Public"} view snapshot v${opts.version}`);
  doc.setCreator("BECCI"); doc.setProducer("BECCI Digital Passport");
  doc.setCreationDate(at); doc.setModificationDate(at);
  const a = await loadAssets(doc);
  const w = new Writer(doc, a, a.fonts.serif);
  cover(w, view);
  const body = view.sections.filter((k) => view[k as keyof PassportView] !== undefined);
  if (body.length) { w.newPage(); for (const k of body) section(w, k, view); }

  // Footer on every page: generated time, snapshot version, view, link, page x of n.
  const n = w.pages.length;
  const left = `Generated ${ist(at)} · Snapshot v${opts.version} · ${view.audience === "member" ? "BECCI-members view" : "Public view"} · ${view.url.replace(/^https?:\/\//, "")}`;
  const notice = "A PDF is a snapshot: changes after this date are not reflected. The live link always shows current settings.";
  w.pages.forEach((p, i) => {
    const dark = i === 0;
    const col = dark ? C.muted : C.tertiary;
    w.text(left.length > 120 ? `${left.slice(0, 117)}…` : left, 48, 40, a.fonts.sans, 6.5, col, p);
    const pg = `Page ${i + 1} of ${n}`;
    w.text(pg, W - 48 - w.width(pg, a.fonts.sans, 6.5), 40, a.fonts.sans, 6.5, col, p);
    w.text(notice, 48, 28, a.fonts.sans, 6, col, p);
    // For readers who are not members yet: where to register (the owner's invite link, so the join is credited).
    if (opts.joinUrl) w.text(`Not a BECCI member yet? Register free: ${opts.joinUrl.replace(/^https?:\/\//, "")}`, 48, 16, a.fonts.sans, 6.5, dark ? C.gold : C.accent, p);
  });
  return { bytes: await doc.save(), pages: n };
}
