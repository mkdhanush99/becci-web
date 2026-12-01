# Resend Pro configuration: BECCI

This document records only what was observed. Nothing here is invented.

## Observed (1 Dec 2026)

| Item | Observed state | Source |
|---|---|---|
| API key | Set on the Hostinger site `member.becci.in` as `RESEND_API_KEY` (value masked). A test email was accepted earlier today (id `01a2326b-…`) and the recipient confirmed receipt | Hostinger env, chat |
| Sending domain | `becci.in` showed **Verified** in Resend earlier today (the user confirmed) | User |
| DKIM | `resend._domainkey` TXT is present and matches the key Resend issued | Hostinger zone (read today) |
| SPF / return path | `send` CNAME `send.forge.rmta.net` is present. **`rsend` CNAME `rsend-apne1.forge.rmta.net` is missing** (it was present earlier today) | Hostinger zone |
| Root record ⚠️ | **`@` ALIAS now points to `send.forge.rmta.net`.** Earlier today it was `becci.in.cdn.hstgr.net` (the public website). This was not changed by Claude. If it is live, becci.in website traffic goes to the email provider instead of the website. **Needs your decision; see below** | Hostinger zone |
| Root SPF (Hostinger mail) | `v=spf1 include:_spf.mail.hostinger.com ~all`. Leave as is; Resend uses the `send` subdomain | Zone |
| DMARC | `_dmarc` TXT `v=DMARC1; p=none;` is present (monitoring only) | Zone |
| Webhook | **Not configured.** No `RESEND_WEBHOOK_SECRET` on the site | Env |
| Sender identity | Code default `BECCI <notifications@becci.in>`; security and OTP use `BECCI Security <security@becci.in>`. The site currently sets `EMAIL_FROM=BECCI <no-reply@becci.in>` | Env, code |
| Reply-to | Not set (`EMAIL_REPLY_TO`) | Env |
| Sending limits | Not visible from here; check Resend → Settings → Usage | – |

## Records restored (approved by the user, applied 1 Dec 2026)

| Action | Type | Name | Value | Why |
|---|---|---|---|---|
| Restore | ALIAS | `@` | `becci.in.cdn.hstgr.net.` | The public website record (as it was at 14:06 IST today) |
| Add back | CNAME | `rsend` | `rsend-apne1.forge.rmta.net` | Required by Resend for this domain |
| Optional, later | TXT | `_dmarc` | `v=DMARC1; p=quarantine; rua=mailto:dmarc@becci.in; pct=100` | Only after a few weeks of clean reports with `p=none` |

After any change:

1. Click **Verify** in Resend → Domains → becci.in.
2. Send one test email from `/admin/communications` (Setup tab shows the state).

## Webhook setup (needed for delivered, bounced and complained states)

1. In Resend → Webhooks → **Add endpoint**:
   - URL: `https://member.becci.in/api/webhooks/resend`
   - Events: `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`, `email.failed`
2. Copy the signing secret (`whsec_…`). In hPanel → `member.becci.in` → Node.js → Environment variables, add `RESEND_WEBHOOK_SECRET`. Then rebuild.
3. **What it does:**
   - Hard bounces and complaints add the address to the suppression list. It is never emailed again until cleared in `/admin/communications`.
   - Bounces and failures alert the `system` admin group.

## Environment variables (server only)

| Variable | Purpose | Example |
|---|---|---|
| `RESEND_API_KEY` | Resend API key | set in hPanel only |
| `RESEND_WEBHOOK_SECRET` | Webhook signature secret | `whsec_…` |
| `EMAIL_FROM` | Default sender | `BECCI <notifications@becci.in>` |
| `EMAIL_FROM_SECURITY` | OTP and security sender | `BECCI Security <security@becci.in>` |
| `EMAIL_REPLY_TO` | Reply-to (a monitored mailbox) | `support@becci.in` |
| `EMAIL_ASSET_BASE_URL` | Where the email logo is served (optional) | `https://member.becci.in` |
| `ADMIN_SITE_URL` | Base URL for admin-alert links | `https://admin.becci.in` |
| `ADMIN_ALERT_EMAILS` | Role-group recipients | `membership:officer@becci.in;support:help@becci.in;moderation:mod@becci.in;system:tech@becci.in` |
| `CRON_SECRET` | Protects the digest endpoint | long random string |

Never put these in Git, the frontend or logs.
