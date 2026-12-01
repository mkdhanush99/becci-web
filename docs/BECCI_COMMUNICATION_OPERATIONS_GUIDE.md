# Communication operations guide

## Daily

- **Check delivery.** Open **Admin → Communications**. Use the 7-day counts at the top (`failed`, `bounced`, `complained`). Click a count to filter.
- **Failed messages.**
  - The Detail column shows the provider error name.
  - Transient failures were already retried 3 times.
  - To resend, repeat the original action (for example, re-save the status), or ask the member to use "Resend code" for OTP.
  - Messages are never re-sent automatically. This avoids duplicates.
- **Suppressed addresses.** These are addresses that hard-bounced or marked BECCI as spam. Use "Allow again" only after the member confirms a corrected, working address. The action is audited.

## Setup checklist (Setup tab)

1. `RESEND_API_KEY` is configured. (It already is.)
2. Configure the webhook (`RESEND_WEBHOOK_SECRET`); see `BECCI_RESEND_PRO_CONFIGURATION.md`. Without it, statuses stop at `sent`.
3. Set `ADMIN_ALERT_EMAILS` with one mailbox per role group. Groups:
   - `membership`: applications, recovery;
   - `support`: tickets;
   - `moderation`: reports;
   - `system`: delivery failures.

   Do not list every admin in every group.
4. **Digest:**
   1. Set `CRON_SECRET`.
   2. In hPanel → Advanced → Cron jobs, add a weekly job (Monday 09:15 IST):
      `curl -fsS -H "Authorization: Bearer <CRON_SECRET>" https://member.becci.in/api/cron/digest`
5. Optionally set `EMAIL_REPLY_TO` to a monitored mailbox.

## Templates

- Preview any template at **Communications → Templates**. Previews use synthetic **[Sample]** data and never send.
- **Changing copy:**
  1. Edit `src/lib/email/templates/index.ts`.
  2. Run `npm run test:email`. It checks every template for branding, footer, escaping, links and plain text.
  3. Deploy.

## Rules for staff

- Never paste OTPs, documents or member contact data into support replies or notes.
- Emails never contain message bodies or documents. Members read those in the portal.
- Bulk or marketing email is not built. Announcements need the member's recorded consent and an opted-in category. Get BECCI approval before building any bulk send.

## Incidents

- **Resend outage:**
  - Emails log as `failed`, and nothing else breaks: approvals, tickets and referrals still save.
  - OTP falls back to SMS.
  - After recovery, review `failed` rows for critical messages (approvals, rejections) and re-trigger them.
- **SMS outage:** members can use "Email me the code instead" if an email is saved on the account.
- **Key leak:**
  1. Rotate the key in Resend (or BlackSMS).
  2. Update the hPanel env var.
  3. Rebuild.

  The keys shared in chat on 1 Dec 2026 should be rotated.
