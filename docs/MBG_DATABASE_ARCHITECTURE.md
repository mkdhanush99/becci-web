# BECCI MBG — Database Architecture

**Single schema:** `prisma/schema.prisma` (Prisma 6; SQLite in local dev, PostgreSQL planned for production).  
**Rule:** Do not create duplicate member accounts or separate databases. All schema changes require Claude's coordination.

## Existing Models (26) Mapped to MBG
| Domain | Existing Models |
|---|---|
| Identity & Auth | `Member`, `Otp`, `Session`, `Document`, `Community`, `Counter`, `RecoveryRequest`, `DataRequest` |
| Digital Business Passport | `Passport`, `Business`, `CatalogueItem` |
| Networking & Referrals | `ContactRequest`, `Referral`, `Invitation` |
| Marketplace & Opportunities | `Listing`, `ListingReply`, `Scheme`, `Event`, `Post`, `Enquiry` |
| Support & Governance | `Ticket`, `TicketMessage`, `Category`, `Notification`, `AuditLog`, `ApiUsage` |

## Planned Schema Additions by Phase (Unapplied — Pending Approval)
- **Phase 1:** `AdminRole` / permission field on `Member` (for Figma U7 RBAC); optional `Enquiry` extension or `PassportEnquiry` for Q1–Q3.
- **Phase 2:** `Meeting` (1:1 & chapter meetings), `MeetingRsvp`, `ConnectionNote` (private notes & follow-up reminders), `ReferralHistory` (or JSON log on `Referral`).
- **Phase 3:** `Chapter` (National → State → District → City → Chapter), `ChapterMember` / `LeadershipRole`, `Attendance`, `DirectMessage` + `PushSubscription`.
- **Phase 4:** `Payment`, `Invoice`, `Refund` (linked to `Member` & `Category`, with idempotency key for Razorpay webhooks).
- **Phase 5:** `Course`, `CourseModule`, `CourseProgress`.
