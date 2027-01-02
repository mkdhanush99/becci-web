# BECCI — Security and privacy (membership platform)

All enforcement is server-side: server actions, route handlers and server components. The UI only reflects what the server allows.

## Sensitive data

| Data | Storage | Who can read |
|---|---|---|
| Disability status and its consent record | AES-256-GCM encrypted in `Member.data.sensitive`. Never kept in the browser draft. | Admins with the `members.reveal` capability, through "Reveal with reason". The reveal is audited before the data is shown. |
| Addresses, mobile, email | Member record | Admins with members access, within their jurisdiction. Reveal is audited. Never sent to public APIs. |
| Caste / community certificate | Uploaded document | Only through `/api/community-verify/[id]/doc`: needs operations access, jurisdiction, and the document must belong to the member. Every access is audited. Members, other roles and anonymous users get 403. |
| Community declaration vs verification | `communityDeclaration` (self-declared) and `CommunityVerification` (officer decision) | Separate records. A declaration is never shown as verified. |
| MSME / Udyam | `reg.msme`, marked `verified: false` | Admin record, labelled self-declared. No API verification is claimed. |
| Fee waivers | `FeeWaiver` table | Membership operations roles. The member sees only their own waiver. |

## Access control

- **Roles and capabilities.** Defined in `src/lib/admin-roles.ts` and enforced by `requireAdmin(cap, mode)`.
- **State and district administrators** (`src/lib/jurisdiction*.ts`):
  - Every query is filtered with `memberWhere(scope)`.
  - Record routes call `assertMemberInScope`, which returns 404 and audits the attempt as `jurisdiction:denied`.
  - Server actions recheck the target member with `scopeError`.
  - An admin with no assignment sees nobody.
  - Only areas on the allow-list are open to them. Everything else redirects to `/admin?denied=1`.
- **Fee waiver policy.** Only a Super admin can change it. The server action itself checks this, not only the page.

## Audit

Every decision, reveal, export, import, scope change, policy version and waiver writes an `AuditLog` row. The audit actions are:

- `community:*`
- `jurisdiction:*`
- `adminuser:scope_changed`
- `states:export`
- `fee_waiver_policy:vN`
- `fee_waiver:policy|manual|export`
- `status:*`

## Data integrity

- Database changes are additive (`prisma db push`): new tables and nullable or defaulted columns only. No member data was deleted.
- `scripts/backfill-member-location.mjs` is idempotent.
- Exported CSVs neutralise spreadsheet formulas (`= + - @`).

## Government data

- **No caste classification was invented.** The existing list is labelled "secondary, not re-verified against NCBC".
- **Official imports** are accepted only from `.gov.in` / `.nic.in` sources. Each import stores the title, URL, publication date, version and SHA-256 checksum, and a dry run comes first. Rows missing from a new version are reported but never deleted.
- **NCBC download is blocked.** `ncbc.nic.in` refused connections from this build environment, so the official list has not been imported. See `BECCI_COMMUNITY_DATA_SOURCE.md`.

## Temporary access (must be removed before production use)

- `QUICK_LOGIN` (password access without OTP) and `TEST_MOBILES`/`TEST_MOBILE_OTP` are switched off unless they are set in the environment.
- They are not set in production by this work. They must stay unset in production.
