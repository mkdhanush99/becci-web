# External design packages — where they help, and where they would conflict
The approved Figma file already designs most of the product. Packages must **implement** those frames or fill gaps where Figma has no frame. They must never re-style screens that already exist in code or in Figma. Full specs are issued per module in `docs/modules/`, and status is tracked in `docs/modules/MODULE_QUEUE.md`.

| Priority | Module | Exists in code? | Figma? | Isolated package OK? | Delivery format |
|---|---|---|---|---|---|
| 1 | **Digital Passport presentation** (S0–S6, public/member views, PDF pages) | No | Yes (page 11) | **Yes**, as presentation-only components rendering the `PassportView` contract. Brief: `modules/PASSPORT_BRIEF.md` | React/TSX components + pages + fixtures + screenshots |
| 2 | Transactional email templates (Resend): registration, application status, correction request, approval, receipt, security alerts | No | No | Yes. Pure templates with typed props; Claude Code wires the Resend adapter | React Email-free plain TSX→HTML strings or MJML-compiled HTML + plaintext; inline CSS using token hex values (emails can't use CSS variables) |
| 3 | Illustration and asset set: empty states, Passport cover ornament/guilloche, success marks, QR frame | No | Partial (empty-state component only) | Yes | Optimised SVG (≤ 20 KB, `currentColor` or token hex only), no raster text |
| 4 | Admin verification centre queues (Aadhaar KYC, community, KYB, Udyam, GST) | Legacy `/admin/verify` (pre-Figma) | No dedicated frame — must extend U3/U5 patterns | Yes, after admin U0–U7 are implemented in code | TSX components against an issued contract |
| 5 | Integration Centre (admin → system settings → integrations) | No | No | Yes, presentation only; credentials never touch the UI | TSX components + fixtures |

**Do not commission** (already designed in Figma, or already built — a package would compete with the approved design): member dashboard (built, T1), registration/onboarding (built), Business builder G0–G6, Catalogue H–M, Privacy P1–P3, Enquiries Q1–Q3, Admin U0–U7. These will be implemented directly from Figma in this repository.
