# Product

<!-- impeccable:product-schema 1 -->

> Written by `/impeccable init` without interview answers (the question round went unanswered).
> Facts marked *(inferred)* come from the repository and the owner's standing instructions in this project, not from a confirmed answer. Confirm or correct them.

## Platform

web

## Users

- **Members** *(inferred)*: people from Telangana and Andhra Pradesh backward-class (BC) communities who register with BECCI. Most are business owners, entrepreneurs and self-employed professionals. Students, salaried people, homemakers, artisans and retirees also register under their own roles.
  - **Their job:** get registered and verified, be found, exchange referrals and requirements, meet at chapters, and use schemes meant for their communities.
  - **Device:** much of the use is on a phone.
- **Staff** *(inferred)*: chapter officers and the BECCI Secretariat. They review applications, verify documents and businesses, run events, and record renewals and payments in the admin console.
- **Visitors**: customers and contacts who open a member's Digital Business Passport through a link, QR code or PDF.

## Product Purpose

BECCI's member portal (member.becci.in, with an admin console at admin.becci.in) is the digital home of the chamber:

- registration and membership application, with review by BECCI;
- a Digital Business Passport that replaces the visiting card;
- Biz Connect: referrals, requirements, partnerships, 1:1 meetings and visitors;
- messages and enquiries, invoices, events and chapters;
- opportunities and schemes.

Success means members get real business through the chamber, and that business is measurable as BECCI-verified value.

## Positioning

*(inferred)* An official chamber for BC communities. Membership, business registrations and closed referral value are verified by BECCI officers, not self-declared. The Passport shows only what the member chose to make public. A general business network cannot offer community-specific verification, chapters or scheme access.

## Operating Context

- The membership application is reviewed by BECCI, which issues a temporary number, then on approval a membership number and category.
- Renewals and payments are recorded by the Secretariat; online payment is not available yet.
- Chapters run meetings and events.
- Business verification uses CIN, GSTIN or Udyam lookups (IDSPay); identity uses DigiLocker, which is optional.
- Communication goes by email (Resend), SMS OTP and push.
- The public website becci.in is separate and out of scope.

## Capabilities and Constraints

- **Stack:** one Next.js app with Prisma and one auth (an httpOnly session cookie). The design system lives in `src/design/*`, with tokens in `src/app/globals.css`.
- **What OTP means:** OTP confirms a mobile number only. A "Verified" badge needs a real verification of that type.
- **Never shown on a Passport or returned by public APIs:** caste or community certificates, Aadhaar, date of birth, private contacts and residential address.
- **No fabrication:** no invented membership numbers, verification badges, validity dates, QR data, statistics or recommendations.
- **No fake features:** no fake Passport, payment or QR functionality. Sample data must stay labelled.
- **Marketing** needs the required consent.
- **Out of scope:** never modify becci.in. Deploying, and DNS or routing changes, need the owner's approval.
- **Undecided:** Telugu or bilingual interface; online payment; Aadhaar OTP is excluded.

## Brand Commitments

- **Name:** BECCI. The official logo is unchanged.
- **Palette** (owner-specified):
  - Midnight navy `#081A30`
  - Sapphire `#174A78`
  - Deep royal `#10365C`
  - Champagne gold `#C6A15B`
  - White `#FFFFFF`
- **No cream ground** in the portal.
- **Visual truth:** the Figma file "BECCI Digital Passport" (`y1VDrC77dlWtHoWtphn4qO`) and the approved Tines-inspired v3 member-portal system (`docs/BECCI_DESIGN_V3_TINES_AUDIT.md`).

## Evidence on Hand

- **Product records:** `docs/BECCI_MASTER_STATUS.md`, `docs/BECCI_MEMBER_PORTAL_UX_AUDIT.md` (with screenshots in `docs/screenshots/`), `DECISIONS.md` and `docs/BECCI_DESIGN_SYSTEM.md`.
- **Test data:** test members and businesses created by the e2e scripts are test data only. There are no real testimonials, customer stories, member counts or press assets in the repository, and none should be invented.

## Product Principles

*(inferred)*

1. **Verified, not claimed.** A number, badge or business value appears only when BECCI actually recorded or verified it.
2. **The member decides what is public.** Privacy is filtered on the server, and the Passport shows only chosen fields.
3. **One next step.** Every screen leads with the single action that moves the member forward.
4. **Preserve what exists.** Routes, workflows, permissions and data models are kept. There are no parallel modules.
5. **Phone first.** Members are mostly on a phone.

## Accessibility & Inclusion

*(inferred)* Users are mainly on a phone, some with limited bandwidth. Copy uses plain language, touch targets are at least 44px, and status is never shown by colour alone. Leave room for Telugu translation later (undecided).
