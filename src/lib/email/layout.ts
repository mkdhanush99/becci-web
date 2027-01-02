// Shared, table-based responsive layout (Gmail, Outlook, Apple Mail; dark-mode safe). Pure module.
import { C, ORG_EMAIL, assetBase, portal } from "./brand";

export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** Only http(s) links into the BECCI portal or becci.in are emitted; anything else falls back to the portal. */
export function safeUrl(u: string) {
  try { const x = new URL(u, portal()); return /^https?:$/.test(x.protocol) ? x.toString() : portal(); } catch { return portal(); }
}

const FONT = "'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

// ——— building blocks (each returns [html, text]) ———
export type Block = [string, string];
export const para = (t: string): Block => [`<p style="margin:0 0 16px;font:16px/26px ${FONT};color:${C.body}">${esc(t)}</p>`, t];
export const lead = (t: string): Block => [`<p style="margin:0 0 20px;font:17px/28px ${FONT};color:${C.ink}">${esc(t)}</p>`, t];
export const greet = (name?: string): Block => para(`Dear ${name?.trim() || "Member"},`);
export function facts(rows: [string, string | null | undefined][]): Block {
  const r = rows.filter(([, v]) => v);
  return [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;border:1px solid ${C.silver};border-radius:8px;border-collapse:separate">${r.map(([k, v], i) =>
      `<tr><td style="padding:12px 16px;${i ? `border-top:1px solid ${C.silver};` : ""}font:13px/20px ${FONT};color:#5E6878;width:38%;vertical-align:top">${esc(k)}</td><td style="padding:12px 16px;${i ? `border-top:1px solid ${C.silver};` : ""}font:600 15px/22px ${FONT};color:${C.ink};word-break:break-word">${esc(v)}</td></tr>`).join("")}</table>`,
    r.map(([k, v]) => `${k}: ${v}`).join("\n"),
  ];
}
export const note = (t: string, tone: "info" | "warn" = "info"): Block => [
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td style="border-left:3px solid ${tone === "warn" ? C.mutedGold : C.sapphire};background:${tone === "warn" ? "#F6EEDB" : "#EEF3F8"};padding:12px 16px;font:14px/22px ${FONT};color:${C.ink}">${esc(t)}</td></tr></table>`,
  `Note: ${t}`,
];
export function code(value: string, caption: string): Block {
  return [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td align="center" style="background:${C.ivory};border:1px solid ${C.gold};border-radius:10px;padding:22px 12px">
      <div style="font:12px/16px ${FONT};letter-spacing:2px;text-transform:uppercase;color:${C.mutedGold}">${esc(caption)}</div>
      <div style="font:700 36px/44px 'Courier New', Courier, monospace;letter-spacing:10px;color:${C.midnight};padding-top:6px">${esc(value)}</div></td></tr></table>`,
    `${caption}: ${value}`,
  ];
}
export function button(label: string, href: string): Block {
  const u = safeUrl(href);
  return [
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="border-radius:8px;background:${C.midnight};border:1px solid ${C.gold}">
      <a href="${esc(u)}" style="display:inline-block;padding:14px 28px;font:600 15px/20px ${FONT};color:${C.ivory};text-decoration:none;border-radius:8px">${esc(label)} &rarr;</a></td></tr></table>`,
    `${label}: ${u}`,
  ];
}
/** A greeting card panel: midnight ground, gold rule, a large serif headline and one line beneath. */
export function card(headline: string, line: string, eyebrow = ""): Block {
  return [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 24px"><tr><td align="center" style="background:${C.midnight};border:1px solid ${C.gold};border-radius:12px;padding:36px 24px">
      ${eyebrow ? `<div style="font:12px/16px ${FONT};letter-spacing:3px;text-transform:uppercase;color:${C.gold}">${esc(eyebrow)}</div>` : ""}
      <div style="font:400 38px/46px ${SERIF};color:${C.ivory};padding-top:10px">${esc(headline)}</div>
      <div style="width:56px;height:2px;background:${C.gold};margin:18px auto"></div>
      <div style="font:16px/26px ${FONT};color:${C.secondary};max-width:420px">${esc(line)}</div></td></tr></table>`,
    `${eyebrow ? `${eyebrow} — ` : ""}${headline}\n${line}`,
  ];
}
export const image = (src: string, alt: string, size = 180): Block => [`<p style="margin:0 0 20px"><img src="${esc(src)}" alt="${esc(alt)}" width="${size}" height="${size}" style="display:block;border:1px solid ${C.silver};border-radius:8px;background:#fff"></p>`, `${alt}: ${src}`];
export const list = (items: string[]): Block => [`<ul style="margin:0 0 20px;padding-left:20px;font:15px/24px ${FONT};color:${C.body}">${items.map((i) => `<li style="margin:0 0 6px">${esc(i)}</li>`).join("")}</ul>`, items.map((i) => `• ${i}`).join("\n")];
export const signature = (from = "Membership Secretariat"): Block => [
  `<p style="margin:24px 0 0;font:15px/24px ${FONT};color:${C.body}">With regards,<br><span style="font:600 15px/24px ${FONT};color:${C.ink}">${esc(from)}</span><br><span style="font:13px/20px ${FONT};color:#5E6878">Bahujan Entrepreneurs Chamber for Commerce &amp; Industry</span></p>`,
  `With regards,\n${from}\nBahujan Entrepreneurs Chamber for Commerce & Industry`,
];

export type LayoutInput = { subject: string; preview: string; eyebrow: string; title: string; blocks: Block[]; category: string; optional: boolean };

/** Full message: hidden preheader, dark institutional header, ivory canvas, white letter card, gold rule, dark footer. */
export function layout(i: LayoutInput) {
  const ext = i.category === "invoices"; // sent by a member business to its own customer (not a BECCI member)
  const base = portal(), assets = assetBase();
  const prefs = `${base}/settings/communication`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(i.subject)}</title>
<style>@media (max-width:620px){.card{padding:28px 20px!important}.wrap{padding:0!important}h1{font-size:24px!important;line-height:32px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.ivory};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.ivory}">${esc(i.preview)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.ivory}"><tr><td align="center" class="wrap" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">
<tr><td style="background:${C.midnight};border-radius:12px 12px 0 0;padding:28px 36px 22px">
  <img src="${esc(assets)}/brand/becci-logo-white.png" alt="BECCI" width="120" height="30" style="display:block;border:0;height:30px;width:120px;color:${C.white};font:700 22px ${FONT}">
  <div style="padding-top:14px;font:11px/16px ${FONT};letter-spacing:1.6px;text-transform:uppercase;color:${C.secondary}">Bahujan Entrepreneurs Chamber for Commerce &amp; Industry</div>
  <div style="padding-top:4px;font:italic 15px/22px ${SERIF};color:${C.gold}">${esc(ORG_EMAIL.headline)}</div>
</td></tr>
<tr><td style="height:3px;line-height:3px;font-size:0;background:${C.gold}">&nbsp;</td></tr>
<tr><td class="card" style="background:${C.white};padding:36px 36px 32px">
  <div style="font:600 11px/16px ${FONT};letter-spacing:1.8px;text-transform:uppercase;color:${C.mutedGold};padding-bottom:10px">${esc(i.eyebrow)}</div>
  <h1 style="margin:0 0 20px;font:600 28px/36px ${SERIF};color:${C.midnight}">${esc(i.title)}</h1>
  ${i.blocks.map((b) => b[0]).join("\n  ")}
</td></tr>
<tr><td style="background:${C.surface};border-radius:0 0 12px 12px;padding:28px 36px">
  <div style="font:600 12px/18px ${FONT};letter-spacing:0.6px;color:${C.white}">${esc(ORG_EMAIL.name)}</div>
  <div style="padding-top:4px;font:italic 13px/20px ${SERIF};color:${C.gold}">${esc(ORG_EMAIL.promise)}</div>
  <div style="padding-top:14px;font:12px/19px ${FONT};color:${C.secondary}">Registered Office: ${esc(ORG_EMAIL.office)}<br>
  Grievance: <a href="mailto:${ORG_EMAIL.grievance}" style="color:${C.silver}">${ORG_EMAIL.grievance}</a> &nbsp;·&nbsp; Website: <a href="${ORG_EMAIL.website}" style="color:${C.silver}">becci.in</a></div>
  <div style="padding-top:14px;font:11px/17px ${FONT};color:${C.secondary}">BECCI will never ask for your OTP, passwords or bank details by email.
  <a href="${esc(base)}/privacy" style="color:${C.silver}">Privacy</a>${ext ? "" : ` &nbsp;·&nbsp; <a href="${esc(prefs)}" style="color:${C.silver}">${i.optional ? "Manage or turn off these emails" : "Communication preferences"}</a>`}</div>
  <div style="padding-top:8px;font:11px/17px ${FONT};color:#7D8A9C">${ext ? "You received this because a BECCI member business sent you an invoice. Reply to this email to contact that business." : i.optional ? "You receive this because you opted in to these updates." : "This is a required service message about your BECCI account."}</div>
</td></tr></table></td></tr></table></body></html>`;
  const text = [
    "BECCI — Bahujan Entrepreneurs Chamber for Commerce & Industry", ORG_EMAIL.headline, "",
    i.title.toUpperCase(), "", ...i.blocks.map((b) => b[1]).filter(Boolean).flatMap((t) => [t, ""]),
    "—", ORG_EMAIL.name, ORG_EMAIL.promise, `Registered Office: ${ORG_EMAIL.office}`, `Grievance: ${ORG_EMAIL.grievance}`, `Website: ${ORG_EMAIL.website}`,
    "BECCI will never ask for your OTP, passwords or bank details by email.", ext ? "You received this because a BECCI member business sent you an invoice. Reply to this email to contact that business." : `Communication preferences: ${prefs}`,
  ].join("\n");
  return { subject: i.subject, preview: i.preview, html, text };
}
