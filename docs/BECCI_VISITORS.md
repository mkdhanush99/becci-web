# Visitor invitations

## Members (`/visitors`)
- **Invite visitor**: name, mobile, optional email, optional upcoming chapter meeting, and how to send:
  - **SMS**: BECCI texts the invitation link. Needs the visitor's agreement (tick box).
  - **Email**: BECCI emails the invitation (`visitorInvite`, with an opt-out link). Needs the visitor's agreement.
  - **Share the link myself**: nothing is sent by BECCI.
- Each card shows the real outcome: sent (date, count), not set up, failed, opted out, opened, registered.
- Send again: up to 3 times per invitation, at least 24 hours apart. 20 new invitations a day per member.
- Never sent to someone already registered or who stopped invitations.

## Visitor
- `/invite/<token>`: who invited them, the chapter meeting if any, Start registration. Old links `/register?invite=…` redirect here.
- Start registration stores the invitation in an httpOnly cookie (30 days). When the mobile is confirmed, the new registration is linked to the invitation and the inviter is notified.
- `/invite/<token>/stop`: stops all BECCI invitations to that mobile and email (stored as a keyed hash, not the plain value).

## Admin (`/admin/visitors`)
Figures (invitations, sent, opened, registered, active, opt-outs) and the list by stage. Mobile masked; visitor emails not shown.

## Go-live settings
- SMS: `SMS_PROVIDER` = `msg91` or `fast2sms`, `SMS_API_KEY`, `SMS_SENDER_ID` (Fast2SMS), and a DLT-approved invitation template `SMS_DLT_TEMPLATE_ID_INVITE` with two variables: inviter's first name, invitation link (MSG91 variable names `inviter`, `link`). BlackSMS is OTP-only. Until set, the SMS option shows "not available yet".
- Email: `RESEND_API_KEY` (already needed for all email). Until set, the email option shows "not available yet".

## Tests
`node scripts/e2e-visitors.cjs <outdir>` against a production build started with `ALLOW_TEST_OTP=true EMAIL_TRANSPORT=capture SMS_TRANSPORT=capture SMS_CAPTURE_DIR=<dir>`.
