# BECCI — Payment Conversion UX

## Rules (implemented)
- **One primary action** on Home when payment is due: *Complete membership payment* → `/upgrade` (existing Cashfree flow).
- **Amounts are explicit**: per plan, fee, waived amount and "You pay", with the waiver's reason. No hidden fees.
- **Never ask a paid member to pay**: state F (order PAID or a joining Payment) shows "nothing more to pay".
- **Full waiver**: the button reads *Activate membership*; no payment wording; nothing is charged.
- **Duplicate-payment guard**: a joining order created in the last 30 minutes and not settled shows
  "being confirmed — please don't pay again". After 30 minutes the member may try again (Cashfree orders expire).
  The server also limits attempts (10 per hour) and settlement is idempotent.
- **Failure is explained**: "did not go through and nothing was charged".
- **Success only from the server**: activation happens after Cashfree's Get Order API says PAID.
- No pay prompt before approval: registered and in-review members see "you pay only after approval".

## Ethics review
No timers, countdowns, scarcity, preselected upgrades, confirm-shaming or guilt copy. The lifetime upgrade for
active annual members stays a single quiet row below the hero, never above it.
