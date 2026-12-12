# BECCI — Home Screen States

Source: `src/lib/home-state.ts` (pure, unit-tested by `scripts/test-home-state.ts`), data from
`src/lib/home-state-server.ts`, UI `src/design/HomeHero.tsx`. Every input is a saved record.

| State | Backend condition | Title | Primary action |
|---|---|---|---|
| **A** Registration | `TEMPORARY`, next onboarding step not KYC | Finish your registration / Apply for BECCI membership | Continue registration → next step, or Apply → `/apply` |
| **C** KYC pending | `TEMPORARY` and the next step is KYC | Verify your identity | Verify with DigiLocker (secondary: Apply — KYC is optional for applying) |
| **B** Under review | `SUBMITTED`, `UNDER_VERIFICATION`, `RECOMMENDED` | BECCI is reviewing your application (+ ref, date) | View application status |
| **D** Info required | `CLARIFICATION`, `DOCS_REQUIRED` | BECCI needs more information + **the officer's note** | Update application → `/app` |
| **E** Payment due | `APPROVED`, no paid order or payment | Approved — complete your membership payment; fee / waived / you pay per plan | Complete membership payment → `/upgrade` |
| **E** Fee waived | `APPROVED`, every offer amount 0 | Approved — your fee is waived | **Activate membership** (no pay wording) |
| **E** Processing | `APPROVED`, latest joining order `CREATED` < 30 min ago | Your payment is being confirmed — "please don't pay again" | Check payment status |
| **E** Failed attempt | latest order `FAILED/USER_DROPPED/EXPIRED` | "did not go through and nothing was charged" | Complete membership payment |
| **F** Activating | `APPROVED` and (order `PAID` or non-voided joining `Payment`) | Payment received — activating; "nothing more to pay" | View membership status |
| **G** Active | `ACTIVE` | Member BECCI-XX-000001; validity; certificate status | Show my Digital ID (secondary: Certificate, else Discover) |
| **G** Renew | `ACTIVE` ≤ 30 days left, or `EXPIRED` | Renewal due / membership ended | Renew membership |
| Closed | `REJECTED`, `HOLD`, `CANCELLED` | Not approved / not active + note | Contact support |

Success is only shown once the server says so: activation happens in `settleOrder` after Cashfree's Get Order API
reports PAID (webhook or return page). The browser never marks a payment as paid.

## Stepper
Registration → Profile → Identity (KYC) → Application → BECCI review → Payment → Active member.
Done = green check · current = navy, highlighted · future = neutral · blocked = dashed with lock and reason
("Starts when you apply", "Opens after BECCI approves", "After payment is confirmed"). KYC never blocks and shows
"Optional" once applied. Registration/Profile count as done once the member has applied.

## Birthday
On the member's birthday (India time) a greeting card sits above the hero. It is informational; the hero's single
action is unchanged.
