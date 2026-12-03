# BECCI email template catalogue

**Source:** `src/lib/email/templates/index.ts`.

**Preview:** `/admin/communications?tab=templates` (sample data marked **[Sample]**; desktop, phone and plain-text views).

**Every template includes:**

- a subject and preview text;
- responsive HTML with the official logo (PNG rasterised from the official SVG kit);
- a plain-text alternative;
- the institutional footer (registered office, grievance address, website, privacy link and preferences link);
- a CTA where one applies;
- a category, which decides whether the member can turn it off.

**Trigger column:**

- ✅ wired to a real event;
- ⏸ ready but intentionally not sent (reason given);
- ⛔ feature does not exist yet.

| # (brief) | Key | Title | Category | Trigger |
|---|---|---|---|---|
| 1 | `otp` | OTP verification | otp (mandatory) | ✅ "Email me the code instead" on `/verify-otp` |
| 2 | `welcome` | Welcome letter | account | ✅ Status changes to ACTIVE (once per member; never on restore) |
| 3 | `registration` | Registration confirmation | account | ✅ Legacy Phase-1 TEMPORARY status |
| 4 | `recovery` | Password recovery → account recovery request | security | ✅ `/account-recovery` (if an email is given) |
| 5 | `mobileChanged` | Password changed → sign-in mobile changed | security | ✅ Mobile change confirmed in settings |
| 6 | `applicationReceived` | Membership application received | account | ✅ Registration completed (SUBMITTED) |
| – | `actionNeeded` | Clarification / documents needed | account | ✅ CLARIFICATION, DOCS_REQUIRED, document rejected or re-upload |
| – | `statusUpdate` | Application status update | account | ✅ UNDER_VERIFICATION, RECOMMENDED, CANCELLED, EXPIRED |
| 7 | `approved` | Membership approved | account | ✅ APPROVED |
| 8 | `rejected` | Membership rejected (with reason) | account | ✅ REJECTED |
| – | `suspended` | Suspended / restored | account | ✅ Suspension (HOLD) and restore |
| 9 | `renewal` | Membership renewal | account | ✅ Daily membership job, 30 and 7 days before the term ends |
| 10 | `certificate` | Certificate issued | account | ✅ First activation (certificate PDF in the member portal) |
| 11 | `passportLive` | Passport published | passport | ✅ Once, when a registered member's Passport is first created (`passport-live:<id>`) |
| 12 | `passportQr` | Passport QR regenerated | security | ✅ Link regenerated in S4 (`passport-link:<id>:v<n>`) |
| – | `passportEnquiry` | Passport enquiry received | enquiries | ✅ New enquiry from the Passport (sender details stay in the portal) |
| – | `enquiryReply` | Reply to a Passport enquiry | enquiries | ✅ Member replies; sent to the visitor from BECCI, never from the member’s address |
| 13 | `passportUpdate` | Passport update | passport | ✅ Passport shown or hidden |
| 14 | `referralReceived` | Referral received | referrals | ✅ Referrals and Community referrals |
| 15 | `referralStatus` | Referral status update | referrals | ✅ Every status change except closing |
| 16 | `referralClosed` | Referral closed | referrals | ✅ WON / LOST / CLOSED |
| 17 | `connection` | Connection request / accepted | networking | ✅ Community connect and accept |
| 18 | `partnership` | Partnership request / response | partnerships | ✅ Partnership request and decision; first response per responder to a requirement |
| 19 | `marketEnquiry` | Marketplace enquiry / RFQ | marketplace | ✅ Catalogue enquiry (max 1 per buyer per item per hour); targeted RFQ |
| 20 | `rfqResponse` | RFQ response / quotation | marketplace | ✅ Seller quote or reply (once per seller per request) |
| 21 | `eventRegistration` | Event registration | events | ✅ RSVP "Going" |
| 22 | `eventTicket` | Event QR ticket | meetings | ⏸ Check-in works by scanning the organiser's live QR while signed in; there is no per-person ticket model |
| 23 | `eventReminder` | Event reminder | events | ⛔ Needs a scheduler (cron); not wired |
| 24 | `meeting` | Meeting invitation / confirmed / cancelled | meetings | ✅ 1:1 request, confirmation and cancellation |
| 25 | `visitorInvite` | Visitor invitation | meetings | ⏸ Visitor invitations collect a mobile only (no email address) |
| 26 | `paymentReceipt` | Payment receipt (manual record) | account | ✅ Payment recorded by the Secretariat (receipt PDF in the portal) |
| 27 | `ticketReceived` | Support ticket confirmation | support (mandatory) | ✅ Ticket created |
| 28 | `ticketUpdate` | Support reply / status | support (mandatory) | ✅ Staff reply or status change (body never included) |
| 29 | `securityAlert` | Account security alert | security | ✅ Email address changed (sent to the old and new address) |
| – | `moderationNotice` | Moderation notice | account | ✅ Admin hides or removes a listing or catalogue item |
| – | `digest` | Weekly activity digest | digest (opt-in) | ✅ `/api/cron/digest` (needs a Hostinger cron job) |
| 30 | `adminAlert` | Admin action notification | admin | ✅ New application, recovery request, new ticket, reported listing / requirement / partnership, delivery failure |

**Design notes:**

- **Colours:**
  - Header: Midnight Institutional Blue `#081A30`, with the white logo, the organisation name and the headline in Champagne Gold italic serif.
  - Rule: a 3 px Champagne Gold line under the header.
  - Canvas and card: Warm Ivory canvas with a white letter card.
  - Text: eyebrow in Muted Gold, title in a serif face.
  - Footer: Dark Surface `#10243B`, with Secondary Text `#AAB8C8` and links in Silver Blue.
- **Buttons:** Midnight background with a Champagne Gold border and Ivory text.
- **Dark mode:** colour scheme is declared light-only, so clients don't invert the brand. Contrast is AA or better throughout.
- **Images:** they have dimensions and alt text, and the logo's alt text is styled, so the message still reads with images blocked.
