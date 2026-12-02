# BECCI notification matrix

**Common rules:**

- **Channels:** In-app (the Notifications page, existing `notify()`), Email (`src/lib/email`), SMS (OTP only).
- **Retry, all emails:** up to 3 attempts for transient errors (rate limit, provider 5xx, network). Permanent errors fail at once. Failures are recorded and can be reviewed in `/admin/communications`. Suppressed addresses are never retried.
- **Duplicate rule:** each email has a unique key `template:recipient:entity`. The same key is never sent twice, and the provider also receives it as its idempotency key.
- **Priority:** High = sent at once, mandatory. Normal = sent at once, optional (preferences and quiet hours apply). Low = digest only.

| Trigger | Recipient | Channel | Template | Priority | Mandatory | Duplicate key (entity) |
|---|---|---|---|---|---|---|
| Sign-in / registration code | Member | SMS (default), Email on request | `otp` | High | Yes | `otp:<otp row id>` |
| Registration completed (SUBMITTED) | Member | In-app + Email | `applicationReceived` | High | Yes | `status:SUBMITTED:<minute>` |
| Registration completed | Membership officers | Email | `adminAlert` | High | – | `membership:application:<member>` |
| Phase-1 TEMPORARY (legacy) | Member | Email | `registration` | High | Yes | `registration` |
| Clarification / documents requested | Member | In-app + Email | `actionNeeded` | High | Yes | `status:<status>:<minute>` |
| Document rejected / re-upload | Member | In-app + Email | `actionNeeded` | High | Yes | `doc:<doc>:<status>` |
| Under verification / recommended / cancelled / expired | Member | In-app + Email | `statusUpdate` | High | Yes | `status:<status>:<minute>` |
| Approved | Member | In-app + Email | `approved` | High | Yes | `status:APPROVED:<minute>` |
| Rejected | Member | In-app + Email | `rejected` | High | Yes | `status:REJECTED:<minute>` |
| Activated (ACTIVE, first time) | Member | In-app + Email | `welcome` | High | Yes | `welcome` (once ever) |
| Suspended / restored | Member | In-app + Email | `suspended` | High | Yes | `status:<status>:<minute>` |
| Account recovery request | Requester (if email given) | Email | `recovery` | High | Yes | `recovery:<request>` |
| Account recovery request | Membership officers | Email | `adminAlert` | High | – | `membership:recovery:<request>` |
| Sign-in mobile changed | Member | In-app + Email | `mobileChanged` | High | Yes | `mobile:<new number>` |
| Email address changed | Old and new address | Email | `securityAlert` | High | Yes | `email-changed:<member>:<address>:<new>` |
| Support ticket created | Member | Email | `ticketReceived` | High | Yes | `ticket:<id>:new` |
| Support ticket created | Support group | Email | `adminAlert` | High | – | `support:ticket:<id>` |
| Staff reply / status change | Member | In-app + Email | `ticketUpdate` | High | Yes | `ticket:<id>:reply:<ts>` or `ticket:<id>:<status>` |
| Listing / item hidden or removed by moderation | Owner | In-app + Email | `moderationNotice` | High | Yes | `mod:<kind>:<ref>:<action>` |
| Listing / requirement / partnership reported | Moderation group | Email | `adminAlert` | High | – | `moderation:report:<kind>:<ref>` |
| Delivery bounce / failure (webhook) | System group | Email | `adminAlert` | High | – | `system:delivery:<provider id>` |
| Connection request / accepted | Recipient / requester | In-app + Email | `connection` | Normal | No (networking) | `connect:<from>` / `connected:<by>` |
| Referral received | Receiver | In-app + Email | `referralReceived` | Normal | No (referrals) | `ref-new:<from>:<prospect>` |
| Referral status change | Giver | In-app + Email | `referralStatus` | Normal | No | `ref:<id>:<status>` |
| Referral closed (won / lost / closed) | Giver | In-app + Email | `referralClosed` | Normal | No | `ref:<id>:<status>` |
| Partnership request / decision | Owner / requester | In-app + Email | `partnership` | Normal | No (partnerships) | `preq:<id>[:<decision>]` |
| Requirement response | Owner | In-app always; Email first response per responder | `partnership` | Normal | No | `req-resp:<listing>:<responder>` |
| Community discussion reply | Owner | In-app only | – | Low | – | – (no email for every reply) |
| Marketplace enquiry | Seller | In-app + Email | `marketEnquiry` | Normal | No (marketplace) | `enq:<item>:<buyer>:<hour>` |
| Targeted RFQ | Seller | In-app + Email | `marketEnquiry` | Normal | No | `rfq:<buyer>:<title>` |
| Quote / reply on RFQ | Buyer | In-app + Email | `rfqResponse` | Normal | No | `quote:<listing>:<seller>` |
| 1:1 meeting requested / confirmed / cancelled | Other party | In-app + Email | `meeting` | Normal | No (meetings) | `mtg:<…>:<status>` |
| Event RSVP "Going" | Member | Email | `eventRegistration` | Normal | No (events) | `rsvp:<event>` |
| Passport shown / hidden | Member | Email | `passportUpdate` | Normal | No (passport) | `passport-status:<status>:<minute>` |
| Passport first created (registered member) | Member | Email | `passportLive` | Normal | No (passport) | `passport-live:<passportId>` |
| Passport link regenerated (old QR stops working) | Member | Email | `passportQr` | Security | Yes | `passport-link:<passportId>:v<n>` |
| Weekly digest of unread in-app items | Opted-in members | Email | `digest` | Low | No (off by default) | `digest:<member>:<date>` |
| Announcements | Consenting, opted-in members | Email | – | Low | No (needs consent) | – (no sender built; no bulk mail) |

**Not wired yet (feature missing or blocked):**

- renewal and expiry reminders;
- certificate issued;
- payment receipt;
- event reminder (needs a scheduler);
- per-person event QR ticket;
- visitor invitation (no email collected);

See the catalogue for reasons.
