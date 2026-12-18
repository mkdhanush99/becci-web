# BECCI — Member Journey Map

| # | Stage | Member sees (home) | Record that moves it | Funnel event |
|---|---|---|---|---|
| 1 | Mobile OTP + basic registration | — (sign-up flow) | `Member` created; `tempNo` issued on OTP | registration_started / registration_completed |
| 2 | Profile, presence | **A** Continue registration | `data.bdp` roles and profiles | — |
| 3 | KYC / KYB / community (optional) | **C** Verify your identity | `data.reg.kyc.verified`, `VerificationRequest`, `CommunityVerification` | verification_started / verification_completed |
| 4 | Apply | **A** Apply for membership | `submittedAt`, `appRef`, status `SUBMITTED` | application_submitted |
| 5 | Review | **B** Under review | status `UNDER_VERIFICATION` / `RECOMMENDED` | — |
| 5a | More information | **D** with officer's note | `CLARIFICATION` / `DOCS_REQUIRED`, `statusNote` | — |
| 6 | Approved | **E** Payment due (fee, waiver, amount) | status `APPROVED`, `FeeWaiver` quote | approved |
| 7 | Payment | **E** Processing / failed | `MembershipOrder` `CREATED` → `PAID` / `FAILED` | payment_initiated |
| 8 | Paid | **F** Activating | `Payment` row, order `PAID` | payment_confirmed |
| 9 | Active | **G** Member number, Digital ID | status `ACTIVE`, `memberNo` (BECCI-<state>-000001) | activated |
| 10 | Certificate | **G** Certificate link | `MembershipCertificate` `ISSUED` | certificate_issued |
| 11 | Renewal | **G** Renew | `validUntil` ≤ 30 days / `EXPIRED` | — |

Returning members land on Home (G) and work from Activities, Discover and Business.
Tested journeys: registered, pending review, info required, payment due, payment processing, payment failed,
paid/activating, active, renewal, birthday, Activities, profile, notifications (`scripts/e2e-mobile-ux.cjs`), plus
the existing payment, membership, certificate and onboarding suites.
