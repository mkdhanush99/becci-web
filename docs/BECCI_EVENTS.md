# Chapter events

## Members (`/meetings?tab=calendar`)
- **Register / Maybe / Not going.** Registering emails a personal entry pass (template `eventTicket`) and adds a notification.
- **Entry pass** (`/meetings/pass/<event>`): QR code plus the reference `EVT-<event>-<6 characters>`. The QR holds a signed check-in reference only (`<event>-<member id>-<signature>`, HMAC with `OTP_SECRET`); no name, phone or other personal details.
- **Cancel registration** (with confirmation): the pass stops working. Not possible after check-in.
- Cancelled events show the Secretariat's reason; ended and cancelled events have no actions.

## Secretariat (`/admin/meetings`, Membership operations permission)
- Schedule an event (time is Indian time). Upcoming / Past and cancelled lists, registrations and attendance.
- Event page (`/admin/meetings/<id>`): register of responses; check in by **scanned pass** (scanning opens the page with the pass filled in, the organiser confirms), by **typed reference**, or from the register (**Check in** button). Check-in opens on the day of the event.
- The shared venue QR (members scan it while signed in) still works.
- **Cancel event** with a reason: everyone who registered or said maybe gets an email (`meeting`, cancelled) and a notification.
- Every action is audited (Audit log → events).

## Reminders (no always-on worker)
Daily cron, once a day (for example 18:00 IST):
```
curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/events
```
Sends `eventReminder` to members registered for tomorrow's events (Indian dates), once per event and member.

## Tests
`node scripts/e2e-events.cjs <outdir>` against a production build started with `ALLOW_TEST_OTP=true EMAIL_TRANSPORT=capture CRON_SECRET=test-cron-secret`.
