# BECCI membership certificate — issuance workflow

Code: `src/lib/certificate-server.ts` (rules), `src/app/admin/(console)/certificates/` (admin actions, queue, settings),
`src/app/admin/(console)/members/[id]/CertificatePanel.tsx` (member record), `src/app/(member)/certificate/page.tsx`.

## Lifecycle

```
Registration → Application review → Approval → Payment initiated → Payment received (Cashfree verified)
  → Admin confirms payment → Certificate generated → Certificate emailed → QR verification
```

A certificate exists only when **all** of these hold:

1. The member record is a member (`role = member`) with status **ACTIVE** and a membership number.
2. There is a **basis**:
   - a payment for joining / upgrade / renewal, amount > 0, not voided, and **confirmed**; or
   - an approved **full fee waiver** (`FeeWaiver.payable = 0`) when the policy “Issue on an approved full fee waiver” is on.

A payment is confirmed when:

| Payment | Confirmed when |
|---|---|
| Recorded by the Secretariat (cash, UPI, bank, cheque) | on recording — the recording admin is the confirmer (`confirmedBy`) |
| Online via Cashfree (webhook or return page, server-verified with Cashfree) | an admin clicks **Confirm payment**, or the policy “Issue automatically on a Cashfree-verified payment” is on (off by default) |
| Voided | never |

Never a basis: registration, an application under review, an approved but unpaid application, a started checkout,
a failed or cancelled payment, a Cashfree Payment Form submission (it is an external page; the Secretariat records the
payment once it is seen in Cashfree), an unconfirmed online payment.

### Waivers

A waiver is created only through the existing authorised workflows (activation by a membership officer with a recorded
reason, or an approved versioned fee-waiver policy). It is stored as `FeeWaiver`, never as a `Payment` or receipt. The
certificate records `basis = "waiver"` and `waiverId`; the admin panel shows “Fee waived (approved waiver) — not a
payment”. Whether a waiver leads to a certificate is a Super-admin policy switch.

## Statuses

| Status shown | Meaning | Source |
|---|---|---|
| Pending issuance | ACTIVE member, no current certificate (the reason is shown) | eligibility check |
| Issued | `MembershipCertificate.status = ISSUED`, `current = memberId` | record |
| Delivery failed | issued; the email failed (`deliveryStatus = failed`) — the certificate stays valid | record |
| Active | issued and the membership is ACTIVE and in term | live check |
| Expired | issued but the membership has expired | live check |
| Membership not active | issued but the membership is suspended or cancelled | live check |
| Revoked | `status = REVOKED` | record |
| Reissued | `status = SUPERSEDED`: replaced by a newer certificate | record |

The server record is authoritative. Certificates are never deleted.

## Triggers (automatic)

`maybeIssueCertificate(memberId)` runs after: activation, recording a payment, confirming a payment. It issues only when
eligible and never throws (a failure is logged and the admin can issue from the panel).

## Duplicate protection

- One current certificate per member: unique column `MembershipCertificate.current`. Concurrent attempts (repeated
  webhooks, return-page reloads, double clicks, racing jobs) resolve to the one certificate; a unique-key race returns
  the winner. Tested with 5 simultaneous submissions.
- `issueCertificate` is idempotent: a second call returns the existing certificate.
- Certificate numbers come from the transactional counter `certificate-<year>`: `BECCI-CERT-2026-000001`.
- The verification token is 24 random bytes (base64url, 32 characters) — never a database id or a sequence.
- Emails: a per-attempt idempotency key `certificate:<id>:<attempt>`; automatic delivery runs only once (send count 0).

## Admin controls

Member record → Membership → **Membership certificate**:

| Action | Who | Confirmation |
|---|---|---|
| Preview (specimen) | operations admins in scope | — (marked SPECIMEN, not issued) |
| Confirm payment | operations admins in scope | dialog |
| Generate certificate | operations admins in scope | dialog |
| Download PDF / Open to print / Verification page | operations admins in scope | — |
| Resend email | operations admins in scope | dialog |
| Reissue (with reason; optional email) | Super admin, Membership officer | dialog + reason |
| Revoke (with reason) | Super admin, Membership officer | dialog + reason |
| Issuance history | operations admins in scope | — |

Admin → **Certificates**: Pending issuance (with the reason for each member), Issued, Delivery failed, Revoked, Settings.
State and district admins see only their jurisdiction. Settings (wording, signatory, policy switches) are edited by a
Super admin only; others see them read-only.

## Audit log

| Action | Logged as |
|---|---|
| Payment confirmed | `membership:payment_confirm` |
| Certificate issued / reissued | `certificate:issue` / `certificate:reissue` (number, basis, replaced number, reason) |
| Email sent / resent | `certificate:email` / `certificate:resend` (outcome) |
| Revoked | `certificate:revoke` (number, reason) |
| Refused revoke/reissue (role) | `certificate:denied` |
| Settings changed | `certificate:config` (fields changed) |

## Change from the previous behaviour

Previously activation stamped `certificateAt` and emailed a certificate immediately, even for an online payment no one
had confirmed. Now activation emails the welcome letter only; the certificate follows the confirmed basis.

## After deployment (existing members)

Members who were ACTIVE before this release have no `MembershipCertificate` row yet, so their certificate download shows
“being prepared” until one is issued. They appear in Admin → Certificates → **Pending issuance**:

- with a Secretariat-recorded payment: “Ready to issue” → **Generate** (one click each, confirmed in a dialog);
- with a Cashfree online payment: open the record → **Confirm payment** (issues and emails);
- with a manual fee waiver: issued when the waiver policy switch is on.

Nothing is issued or emailed to existing members automatically at deployment.
