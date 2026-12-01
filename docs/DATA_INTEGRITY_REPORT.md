# BECCI — Database & Data Integrity Report

**Schema:** `prisma/schema.prisma` (`provider = "sqlite"` currently, `26` models)  
**Inspection Date:** 2026-12-01

---

## 1. Live Database Audit (`prisma/dev.db`)

| Check | Observed Value | Status |
|---|---:|---|
| Duplicate `Member.mobile` | `0` | ✅ Clean (`@unique` enforced) |
| Duplicate `Member.memberNo` / `tempNo` / `appRef` | `0` | ✅ Clean (`@unique` enforced) |
| Total `Member` rows | `4` | Inspected |
| `ACTIVE` Members with `categoryId: null` | `4` | ⚠️ **Integrity Gap (H5)** |
| `ACTIVE` Members with `memberNo: null` | `1` (Admin row) | ⚠️ **Integrity Gap (H5)** |
| Orphan `Referral` rows (`fromId`/`toId` missing) | `0` | ✅ Clean |
| Self-referrals (`fromId === toId`) | `0` | ✅ Clean |
| Orphan `Business` rows | `0` | ✅ Clean |
| Unlinked `Document` rows (`memberId: null`) | `0` | ✅ Clean (orphans possible on abandoned Phase 1 flows) |
| Unrevoked `Session` rows | `87` | ⚠️ Legacy test sessions lack expiry cleanup job |

---

## 2. Schema & Transaction Findings

### [H5] High — Missing Database Foreign Key Relations on `Member`-Owned Models
- **Affected File:** `prisma/schema.prisma`
- **Description:** Only `Session`, `Member->Community`, and `Member->Category` define `@relation` foreign keys. `Document`, `Passport`, `Business`, `CatalogueItem`, `Notification`, `ContactRequest`, `Invitation`, `Ticket`, `Listing`, `Referral`, and `DataRequest` store string IDs without foreign key constraints or cascading behavior.
- **Recommended Correction:** Add explicit `@relation` constraints and indexes during PostgreSQL/Supabase migration planning so orphan records cannot be written by future code paths.

### [M2] Medium — Concurrent Read-Modify-Write Risk in JSON Text Columns
- **Affected Files:** `src/app/(member)/referrals/actions.ts`, `src/app/(member)/visitors/actions.ts`, `src/app/(member)/connections/actions.ts`, `src/app/(member)/meetings/actions.ts`
- **Description:** Private notes (`Member.data.bdp.*`) and event RSVPs/QR attendance (`Post.body`) perform non-transactional JSON read-modify-write updates, risking last-writer-wins lost updates under simultaneous check-ins or edits.
- **Recommended Correction:** Wrap critical state updates (`checkInEventQr`, `setEventRsvp`) in `db.$transaction` or normalize `EventAttendance` into dedicated rows when schema changes are approved by Claude.
