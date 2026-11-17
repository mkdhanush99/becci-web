import "server-only";
import { ORG, STATUS } from "./org";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const site = () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

// Transactional email via Resend's REST API (no SDK needed). Failures are logged, never thrown —
// a mail outage must not block an approval or login.
export async function sendEmail(to: string, subject: string, body: string) {
  if (!to) return;
  const key = process.env.RESEND_API_KEY;
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#0B1220">
    <div style="background:#0A2352;padding:16px 24px"><img src="${site()}/logo-white.svg" alt="BECCI" height="28"></div>
    <div style="padding:24px;font-size:16px;line-height:1.5">${body}</div>
    <div style="padding:16px 24px;font-size:12px;color:#44506A;border-top:1px solid #E8EBF1">${esc(ORG.name)} · ${esc(ORG.entity)}<br>${esc(ORG.address)} · CIN ${ORG.cin}</div></div>`;
  if (!key) {
    if (process.env.NODE_ENV !== "production") console.log(`[DEV EMAIL → ${to}] ${subject}`);
    return;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || "BECCI <no-reply@becci.in>", to, subject, html }),
    });
    if (!res.ok) console.error(`Email failed: HTTP ${res.status}`);
  } catch (e) { console.error("Email failed:", (e as Error).message); }
}

export function statusEmail(m: { name: string; email: string }, status: string, note = "") {
  const s = STATUS[status];
  if (!s) return Promise.resolve();
  return sendEmail(m.email, `BECCI membership: ${s.label}`,
    `<p>Dear ${esc(m.name)},</p><p>${esc(s.msg)}</p>${note ? `<p style="background:#DCE7F5;padding:12px;border-radius:6px"><b>Note:</b> ${esc(note)}</p>` : ""}
     <p><a href="${site()}/app" style="display:inline-block;background:#0A2352;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">View your application</a></p>`);
}
