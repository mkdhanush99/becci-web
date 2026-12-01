# BECCI — Antigravity Integration Notes for Claude

## 1. Schema & Auth Guarantees
- **`prisma/schema.prisma`:** Untouched across all Antigravity branches. All new features reuse `Member`, `Category`, `Document`, `Referral`, `Event`, `Invitation`, `Listing`, `ListingReply`, `Post`, `Ticket`, `TicketMessage`, `RecoveryRequest`, `DataRequest`, `Notification`, `AuditLog`, and `Counter`.
- **`src/lib/auth.ts`:** Untouched across all Antigravity branches. All member routes call `requireMember()`; all admin routes call `requireAdmin()`.
- **Public `becci.in` routes (`/`, `/events`, `/membership`, etc.):** Untouched.

## 2. Shared Files Requiring Sequential Merge Resolution
When integrating into `claude/sleepy-sagan-ns1ovd` (or updating `integration/becci-unified`):
1. **`src/design/shell.tsx`:** Navigation entries added per branch (`Referrals`, `Meetings`, `Visitors`, `Connections`, `My profile`, `Biz Connect`, `Growth Tracker`, `Support`, `Requirements`, `Partnerships`, `My Membership`, `Events`).
2. **`src/app/admin/layout.tsx`:** Admin `LINKS` array entries added per branch (`Referrals`, `Meetings`, `Visitors`, `Requests`, `Reports`, `Exchange & Partners`, `Membership`, `Events`).
3. **`src/design/ShareButton.tsx`:** Present on both `antigravity/mobile-pwa` and `antigravity/biz-connect-meetings`; keep the unified version.
4. **`src/app/(member)/dashboard/page.tsx`:** Updated in `antigravity/mobile-pwa` and `antigravity/biz-connect-partnerships` (Biz Connect Exchange summary card).

## 3. Recommended Final Merge Order
1. `integration/becci-unified` (`5400795` — already combines `hours-locations`, `mobile-pwa`, `biz-connect-signature`, `biz-connect-meetings`, `biz-connect-ops`, `biz-connect-hub`)
2. `antigravity/biz-connect-partnerships` (`6ed290c`)
3. `antigravity/membership-management` (`f5c90cd`)
4. `antigravity/events-management` (`8b38ba4`)
5. Earlier Phase 2–3 modules (`networking-community`, `opportunity-engine`, `innovation-hub`, `marketplace`) if retained over `/app/*` legacy routes.
