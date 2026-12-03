# BECCI membership management

Status: built and tested on 3 Dec 2026 (`scripts/e2e-membership.cjs`). Payments are **manual records** entered by the Secretariat. There is no online payment gateway: the gateway choice and keys are still pending.

## What it does

| Area | Where | Who |
|---|---|---|
| Activate an approved applicant: choose the category and issue the membership number, the first term and the certificate | Admin → Members → member → **Membership** tab | Super admin, Membership officer (`operations` permission) |
| Record a payment received (cash, UPI, bank transfer, cheque, other) and issue a numbered receipt `BECCI-RCPT-YYYY-NNNNNN`; optionally renew with it | Membership tab | same |
| Renew without a payment (free category; for a fee-paying category only with a reason on record) | Membership tab | same |
| Correct a term (members migrated from paper records, or a wrong date) with a reason | Membership tab | same |
| Void a payment record with a reason (records are never deleted) | Membership tab | same |
| Renewals due (30 days) and expired memberships | Admin dashboard → Needs attention; Members filter "renewal due" / "expired"; Reports | Admin roles that can see members |
| Membership status, category, member since, valid until, days left, renewal notice, payments with receipts, certificate | Member → My Profile & Membership | The member |
| "Valid until" on the membership card | Member → Membership card | The member |
| Daily job: expires ended terms and sends reminders 30 and 7 days before the end | `GET /api/cron/membership` with `Authorization: Bearer $CRON_SECRET` | Hostinger cron, once a day |

## Business rules (PROPOSED: for BECCI to confirm)

1. **A term is 12 months.** It starts on the activation day and ends the day before the same date next year. To change the length, set `MEMBERSHIP_TERM_MONTHS`.
2. **Renewal** starts the day after the current term ends. If the term has already lapsed, it starts on the day of renewal.
3. **A fee-paying category** needs a joining payment before activation, and a payment to renew. Either can go ahead without a payment only with a reason on record, for example a committee waiver.
4. **Reminders** go out 30 and 7 days before the term ends. On the day after the term ends, the status becomes **Expired**, the member is emailed and notified, and the Passport stops showing.
5. **A voided payment** does not change a term it renewed. The officer corrects the term separately, with a reason.
6. **Members activated before this release** have no recorded term ("Not recorded yet"). An officer sets their term with **Correct the term**. Until then they never expire automatically.

## Documents

- **Certificate:** an A4 landscape PDF generated on request from the register. It shows the name, category, membership number, member since and valid until. It carries no signature: no signatory or seal was specified. Only active members with a membership number can download it.
- **Receipt:** an A5 PDF, "Payment record". It states that it is the Secretariat's record of an offline payment, not a tax invoice. A voided record carries a VOID mark and the reason.
- **Access:** the member can download their own documents, and so can admins with the `operations` permission. Anyone else gets a 404. Nothing is stored or emailed as an attachment.

## Emails (existing templates, now triggered)

| Event | Template | Idempotency |
|---|---|---|
| First activation | `certificate` (plus the welcome letter via the status email) | `certificate:<memberId>` |
| Payment recorded | `paymentReceipt` | `receipt:<paymentId>` |
| 30 and 7 days before the term ends | `renewal` | `renewal:<memberId>:<validUntil>:<days>` |
| Term ended | status email `EXPIRED` | per status change |

## Audit

Each action is written to the audit log with the actor and the reason. Filter the audit log by "membership and payments" to see them. The actions are:
- `membership:activate`
- `membership:renew`
- `membership:correct_term`
- `membership:payment`
- `membership:payment_void`
- `membership:expire` (actor: system)
- the `status:APPROVED→ACTIVE` change itself

## Setup still needed on the server

- Add a daily Hostinger cron job:

  ```bash
  curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/membership
  ```

  `CRON_SECRET` must be set (the same secret as the weekly digest).
- Optionally set `MEMBERSHIP_TERM_MONTHS` (default 12).
- Set category fees in Admin → Categories & access. All categories are currently ₹0.
