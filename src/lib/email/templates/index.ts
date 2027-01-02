// BECCI email template library (docs/BECCI_EMAIL_TEMPLATE_CATALOGUE.md). Pure: data in → {subject, preview, html, text} out.
// Each template declares its category; send.ts applies preferences, suppression and duplicate protection.
import type { Category, Rendered } from "../types";
import { portal } from "../brand";
import { button, card, code, facts, greet, image, layout, lead, list, note, para, signature, type Block } from "../layout";

type T<D> = { category: Category; title: string; sample: D; render: (d: D) => Rendered };
const OPTIONAL: Category[] = ["enquiries", "membership", "passport", "referrals", "networking", "marketplace", "partnerships", "events", "meetings", "digest", "announcements"];
export const isOptional = (c: Category) => OPTIONAL.includes(c);
const u = (path: string) => `${portal()}${path}`;
const mk = (category: Category, subject: string, preview: string, eyebrow: string, title: string, blocks: Block[]) =>
  layout({ subject, preview, eyebrow, title, blocks, category, optional: isOptional(category) });
const def = <D,>(t: T<D>) => t;

type Named = { name: string };
export const TEMPLATES = {
  // 1 — OTP verification (email channel)
  otp: def<Named & { code: string; minutes: number; purpose: string }>({
    category: "otp", title: "OTP verification", sample: { name: "Lakshmi Murthy", code: "482913", minutes: 10, purpose: "sign in to the BECCI member portal" },
    render: (d) => mk("otp", `${d.code} is your BECCI verification code`, `Valid for ${d.minutes} minutes. Never share it with anyone.`, "Verification", "Your verification code", [
      greet(d.name), para(`Use this code to ${d.purpose}.`), code(d.code, "Verification code"),
      facts([["Valid for", `${d.minutes} minutes`], ["Requested", new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST"]]),
      note("Never share this code with anyone — BECCI staff will never ask for it. If you did not request it, you can safely ignore this email; your account stays protected.", "warn"),
      para("Didn't receive the SMS? You can request a new code from the sign-in screen after one minute. Each new code replaces the previous one."),
      signature("BECCI Security"),
    ]),
  }),
  // 2 — Welcome letter (only sent when membership status is ACTIVE)
  welcome: def<Named & { memberNo?: string; category?: string }>({
    category: "account", title: "Welcome letter", sample: { name: "Lakshmi Murthy", memberNo: "BECCI-TS-000184", category: "Networking Membership" },
    render: (d) => mk("account", "Welcome to BECCI — your membership is active", "Your membership is now active. Here is how to make the most of it.", "Letter of welcome", `Welcome to BECCI, ${d.name.split(" ")[0]}`, [
      greet(d.name),
      lead("On behalf of the Bahujan Entrepreneurs Chamber for Commerce & Industry, it is our privilege to welcome you as a member."),
      facts([["Member", d.name], ["Membership number", d.memberNo], ["Membership category", d.category], ["Status", "Active"]]),
      para("BECCI exists to build an economic community where Bahujan entrepreneurs, professionals and aspiring founders grow together — through trusted networks, market access, mentoring and guidance on schemes and finance."),
      para("As a member you can:"),
      list(["Build your Digital Business Passport and share it with customers and partners", "Find members, connect, and exchange referrals", "Post and respond to requirements, partnerships and marketplace enquiries", "Discover government schemes and opportunities relevant to you", "Reach the Secretariat through the support centre"]),
      button("Open the member portal", u("/dashboard")),
      para("If you need help at any time, write to us through the support centre in the portal."),
      signature("National Secretariat"),
    ]),
  }),
  // 3 — Registration confirmation (mobile verified, temporary registration ID issued)
  registration: def<Named & { regId: string }>({
    category: "account", title: "Registration confirmation", sample: { name: "Lakshmi Murthy", regId: "BDP-TS-2026-000184" },
    render: (d) => mk("account", `Registration received · ${d.regId}`, "Your mobile is verified and your registration is saved.", "Registration", "Your registration is received", [
      greet(d.name), para("Thank you for registering with BECCI. Your mobile number is verified and your registration is saved."),
      facts([["Registration ID", d.regId], ["Next step", "Complete your profile in the member portal"]]),
      note("Registration is not membership. Membership is confirmed only after BECCI reviews your application."),
      button("Continue in the member portal", u("/dashboard")), signature(),
    ]),
  }),
  // 4 — Password recovery: BECCI accounts have no passwords. This is the account-recovery (lost mobile) acknowledgement.
  recovery: def<Named & { reference: string }>({
    category: "security", title: "Account recovery request", sample: { name: "Lakshmi Murthy", reference: "REC-000012" },
    render: (d) => mk("security", "We received your account recovery request", "A BECCI officer will verify your request. We will never ask for your OTP.", "Account recovery", "Your recovery request is received", [
      greet(d.name), para("We received a request to move your BECCI account to a new mobile number. BECCI accounts do not use passwords — access is by a code sent to your registered mobile."),
      facts([["Reference", d.reference], ["What happens next", "A BECCI officer verifies your identity before any change is made"]]),
      note("If you did not make this request, reply to grievance@becci.in immediately. Nothing changes until an officer approves it.", "warn"),
      signature("BECCI Security"),
    ]),
  }),
  // 5 — "Password changed" equivalent: sign-in method changed (mobile number changed)
  mobileChanged: def<Named & { masked: string }>({
    category: "security", title: "Sign-in mobile changed", sample: { name: "Lakshmi Murthy", masked: "+91 98480 •••45" },
    render: (d) => mk("security", "Your BECCI sign-in mobile number was changed", "If this wasn't you, contact BECCI immediately.", "Security", "Your sign-in mobile was changed", [
      greet(d.name), para("The mobile number used to sign in to your BECCI account was changed. Sign-in codes now go to the new number."),
      facts([["New number", d.masked], ["Changed", new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST"]]),
      note("If you did not make this change, write to grievance@becci.in immediately.", "warn"), signature("BECCI Security"),
    ]),
  }),
  // 6 — Membership application received
  applicationReceived: def<Named & { regId: string }>({
    category: "account", title: "Membership application received", sample: { name: "Lakshmi Murthy", regId: "BDP-TS-2026-000184" },
    render: (d) => mk("account", `Membership application received · ${d.regId}`, "Your application is with the Membership Secretariat for review.", "Membership", "Your application is in review", [
      greet(d.name), para("Your membership application has been submitted and is now with the Membership Secretariat."),
      facts([["Registration ID", d.regId], ["Status", "Submitted — awaiting review"]]),
      para("We will email you at each step. If we need anything else, the email will say exactly what."),
      button("Track your application", u("/dashboard")), signature(),
    ]),
  }),
  // Status updates that need the member to act (clarification / documents)
  actionNeeded: def<Named & { what: string; note?: string }>({
    category: "account", title: "Action needed on application", sample: { name: "Lakshmi Murthy", what: "Additional documents are needed", note: "Please upload a clearer copy of your community certificate." },
    render: (d) => mk("account", `Action needed: ${d.what}`, d.note ?? "Please update your application.", "Membership", d.what, [
      greet(d.name), para("We reviewed your application and need something from you before we can continue."), ...(d.note ? [note(d.note)] : []),
      button("Update your application", u("/dashboard")), signature(),
    ]),
  }),
  statusUpdate: def<Named & { label: string; message: string; note?: string }>({
    category: "account", title: "Application status update", sample: { name: "Lakshmi Murthy", label: "Under verification", message: "Our team is reviewing your details and documents." },
    render: (d) => mk("account", `Membership update: ${d.label}`, d.message, "Membership", d.label, [
      greet(d.name), para(d.message), ...(d.note ? [note(d.note)] : []), button("View in the member portal", u("/dashboard")), signature(),
    ]),
  }),
  // Verification centre: request received / outcome. States only what BECCI checked.
  verificationUpdate: def<Named & { reg: string; business: string; ref: string; outcome: "received" | "approved" | "reupload" | "rejected" | "revoked"; note?: string }>({
    category: "account", title: "Verification update", sample: { name: "Lakshmi Murthy", reg: "Udyam", business: "Murthy Pickles", ref: "VER-2026-000012", outcome: "approved" },
    render: (d) => {
      const head = { received: `We received your ${d.reg} verification request`, approved: `${d.reg} verified`, reupload: `${d.reg} verification: new document needed`, rejected: `${d.reg} verification not approved`, revoked: `${d.reg} verification withdrawn` }[d.outcome];
      const body = {
        received: `A BECCI officer will compare your document with the ${d.reg} number on ${d.business}. We will email you the outcome.`,
        approved: `A BECCI officer checked your document against the ${d.reg} number on ${d.business}. Your Passport now shows "${d.reg} verified". The badge stays while the number is unchanged.`,
        reupload: `We could not complete the check of the ${d.reg} number on ${d.business} with the document you sent. Please upload a new document.`,
        rejected: `We could not verify the ${d.reg} number on ${d.business}. Your Passport continues to show it as self-declared.`,
        revoked: `BECCI withdrew the "${d.reg} verified" badge on ${d.business}. The number is shown as self-declared.`,
      }[d.outcome];
      return mk("account", `${head} · ${d.ref}`, body, "Verification", head, [
        greet(d.name), para(body), ...(d.note ? [note(d.note)] : []), facts([["Reference", d.ref]]), button("Open Verification", u("/verification")), signature("Verification Desk"),
      ]);
    },
  }),
  // 7 — Membership approved
  approved: def<Named>({
    category: "account", title: "Membership approved", sample: { name: "Lakshmi Murthy" },
    render: (d) => mk("account", "Your BECCI membership application is approved", "Choose your plan and pay online to activate your membership.", "Membership", "Your application is approved", [
      greet(d.name), lead("We are pleased to inform you that your membership application has been approved."),
      para("To activate your membership, choose your plan in the portal and pay online. Your membership number is issued as soon as the payment is confirmed."),
      button("Choose your plan", u("/upgrade")), signature(),
    ]),
  }),
  // 8 — Membership rejected
  rejected: def<Named & { reason: string }>({
    category: "account", title: "Membership rejected", sample: { name: "Lakshmi Murthy", reason: "The community declared could not be matched to the notified lists." },
    render: (d) => mk("account", "Update on your BECCI membership application", "We could not approve your application at this time.", "Membership", "We could not approve your application", [
      greet(d.name), para("Thank you for your interest in BECCI. After careful review, we are unable to approve your application at this time."),
      note(`Reason: ${d.reason}`), para("If you believe this is a mistake or your circumstances change, you may write to grievance@becci.in. Your registration remains on record."),
      signature(),
    ]),
  }),
  // Suspension / reactivation
  suspended: def<Named & { reason: string; restored: boolean }>({
    category: "account", title: "Membership suspended / restored", sample: { name: "Lakshmi Murthy", reason: "Duplicate registration under review.", restored: false },
    render: (d) => mk("account", d.restored ? "Your BECCI account is restored" : "Your BECCI account is suspended pending review", d.reason, "Membership", d.restored ? "Your account is restored" : "Your account is suspended", [
      greet(d.name), para(d.restored ? "The suspension on your account has been lifted." : "Your membership is suspended while BECCI reviews a concern. You will be given time to respond."),
      note(d.reason, d.restored ? "info" : "warn"), button("Open the member portal", u("/dashboard")), signature(),
    ]),
  }),
  // 9 — Membership renewal reminder (daily membership job: 30 and 7 days before the term ends)
  renewal: def<Named & { expires: string }>({
    category: "account", title: "Membership renewal reminder", sample: { name: "Lakshmi Murthy", expires: "31 Mar 2027" },
    render: (d) => mk("account", `Your BECCI membership expires on ${d.expires}`, "Renew to keep your membership benefits.", "Membership", "Time to renew your membership", [
      greet(d.name), para(`Your membership is valid until ${d.expires}. Renew online before then to keep your benefits and Passport active — or go lifetime and never renew again.`), button("Renew online", u("/upgrade")), signature(),
    ]),
  }),
  // 10 — Certificate issued (first activation)
  // Official membership certificate: sent once, with the PDF attached, after approval, payment confirmation and issue.
  certificate: def<Named & { certNo: string; memberNo: string; category: string; verifyUrl: string }>({
    category: "account", title: "Official membership certificate", sample: { name: "Lakshmi Murthy", certNo: "BECCI-CERT-2026-000184", memberNo: "BECCI-TS-000184", category: "Associate Membership", verifyUrl: "https://member.becci.in/verify/certificate/sample-token" },
    render: (d) => mk("account", "Your Official BECCI Membership Certificate", "Your official BECCI Membership Certificate is attached.", "Membership certificate", "Your Official BECCI Membership Certificate", [
      greet(d.name), lead("Welcome to BECCI."),
      para("We are pleased to share your official Membership Certificate confirming your membership with Bahujan Entrepreneurs Chamber for Commerce & Industry."),
      para("Your certificate is attached to this email. You can also verify its authenticity through the QR code or verification link provided on the certificate."),
      facts([["Certificate number", d.certNo], ["Membership ID", d.memberNo], ["Membership category", d.category]]),
      button("Verify your certificate", d.verifyUrl),
      para(`You can download your certificate again at any time from the member portal: ${u("/certificate")}`),
      para("We look forward to your participation and contribution to the BECCI community."),
      signature("BECCI Membership Team"),
    ]),
  }),
  // 11 — Passport published / link generated
  passportLive: def<Named & { url: string; qrUrl: string; vcardUrl?: string; audience: string }>({
    category: "passport", title: "Passport published", sample: { name: "Lakshmi Murthy", url: "https://member.becci.in/p/lakshmi-murthy-x7", qrUrl: "https://member.becci.in/api/passport/qr", audience: "Anyone with the link" },
    render: (d) => mk("passport", "Your BECCI Digital Business Passport link", "Share your Passport with customers and partners.", "Digital Passport", "Your Passport link is ready", [
      greet(d.name), para("Your Digital Business Passport has a shareable link. What it shows follows your privacy settings — sensitive identifiers are never shown."),
      facts([["Passport link", d.url], ["Who can open it", d.audience]]),
      button("Open your Passport", d.url),
      para("Share it on WhatsApp, print the QR code on visiting cards, or add it to your email signature."),
      list([`QR code and PDF (sign in): ${u("/passport")}`, ...(d.vcardUrl ? [`Contact card (vCard): ${d.vcardUrl}`] : []), `Privacy and publication controls: ${u("/settings/privacy")}`]),
      signature(),
    ]),
  }),
  // 12 — Passport QR (re)generated — sent when the link is reset (old QR stops working)
  passportQr: def<Named & { url: string }>({
    category: "security", title: "Passport link and QR regenerated", sample: { name: "Lakshmi Murthy", url: "https://member.becci.in/p/lakshmi-murthy-k2" },
    render: (d) => mk("security", "Your Passport link and QR code were reset", "Old links and printed QR codes no longer work.", "Digital Passport", "New Passport link and QR code", [
      greet(d.name), para("Your Passport link was reset. Old links and previously printed QR codes no longer open your Passport."),
      facts([["New link", d.url]]), button("Download the new QR code", u("/passport")),
      note("If you did not reset your link, contact BECCI at grievance@becci.in.", "warn"), signature("BECCI Security"),
    ]),
  }),
  // 13 — Passport update (publication paused/resumed)
  passportUpdate: def<Named & { change: string }>({
    category: "passport", title: "Passport update", sample: { name: "Lakshmi Murthy", change: "Your Passport is now hidden. The link shows a 'not available' page." },
    render: (d) => mk("passport", "Your Passport publication changed", d.change, "Digital Passport", "Your Passport was updated", [
      greet(d.name), para(d.change), button("Open your Passport", u("/passport")), signature(),
    ]),
  }),
  // 14 — Referral received
  referralReceived: def<Named & { from: string }>({
    category: "referrals", title: "Referral received", sample: { name: "Lakshmi Murthy", from: "Suresh Murthy" },
    render: (d) => mk("referrals", `New referral from ${d.from}`, "A member has referred a business opportunity to you.", "Referrals", "You have a new referral", [
      greet(d.name), para(`${d.from} has referred a business opportunity to you. Open it in the portal to see the details and acknowledge it.`),
      button("View the referral", u("/referrals")), signature("Business Growth Desk"),
    ]),
  }),
  // 15 — Referral status update
  referralStatus: def<Named & { status: string; other: string }>({
    category: "referrals", title: "Referral status update", sample: { name: "Lakshmi Murthy", status: "In progress", other: "Suresh Murthy" },
    render: (d) => mk("referrals", `Referral update: ${d.status}`, `${d.other} updated a referral.`, "Referrals", `Referral: ${d.status}`, [
      greet(d.name), para(`${d.other} updated the status of a referral to “${d.status}”.`), button("View in Growth Tracker", u("/referrals")), signature("Business Growth Desk"),
    ]),
  }),
  // 16 — Referral closed
  referralClosed: def<Named & { outcome: string; other: string }>({
    category: "referrals", title: "Referral closed", sample: { name: "Lakshmi Murthy", outcome: "Won", other: "Suresh Murthy" },
    render: (d) => mk("referrals", `Referral closed — ${d.outcome}`, "A referral you are part of is closed.", "Referrals", `Referral closed: ${d.outcome}`, [
      greet(d.name), para(`The referral between you and ${d.other} is closed with the outcome “${d.outcome}”. Thank you for growing the community's business together.`),
      button("See your Growth Tracker", u("/referrals")), signature("Business Growth Desk"),
    ]),
  }),
  // 17 — Connection request
  connection: def<Named & { from: string; accepted?: boolean }>({
    category: "networking", title: "Connection request", sample: { name: "Lakshmi Murthy", from: "Suresh Murthy" },
    render: (d) => mk("networking", d.accepted ? `${d.from} accepted your connection request` : `${d.from} wants to connect`, "Open BECCI to respond.", "Networking", d.accepted ? "Connection accepted" : "New connection request", [
      greet(d.name), para(d.accepted ? `${d.from} accepted your connection request. You can now see what they share with connections.` : `${d.from} would like to connect with you on BECCI. Your contact details stay private unless you choose to share them.`),
      button(d.accepted ? "View connections" : "Respond to the request", u("/community")), signature(),
    ]),
  }),
  // 18 — Partnership request / response
  partnership: def<Named & { title: string; from: string; kind: "response" | "accepted" | "declined" }>({
    category: "partnerships", title: "Partnership request", sample: { name: "Lakshmi Murthy", title: "Joint spice packaging unit", from: "Suresh Murthy", kind: "response" },
    render: (d) => mk("partnerships", d.kind === "response" ? `New response to “${d.title}”` : `Your partnership interest was ${d.kind}`, `${d.from} · ${d.title}`, "Partnerships", d.kind === "response" ? "A member responded to your post" : `Partnership ${d.kind}`, [
      greet(d.name), para(d.kind === "response" ? `${d.from} responded to “${d.title}”.` : `${d.from} ${d.kind} your interest in “${d.title}”.`),
      button("Open partnerships", u("/partnerships")), signature(),
    ]),
  }),
  // 19a — Passport enquiry received (member). Sender details stay in the portal.
  passportEnquiry: def<Named & { from: string; subject: string; type: string; ref: string }>({
    category: "enquiries", title: "Passport enquiry received", sample: { name: "Lakshmi Murthy", from: "Ravi Kumar", subject: "Bulk order — Gongura pickle, 40 kg", type: "Product enquiry", ref: "ENQ-2026-000128" },
    render: (d) => mk("enquiries", `New enquiry: ${d.subject}`, `${d.from} wrote to you through your Passport.`, "Enquiries", "You have a new enquiry", [
      greet(d.name), para(`${d.from} sent you an enquiry through your BECCI Digital Passport. Read it and reply in the portal; your phone and email stay hidden unless you choose to share them.`),
      facts([["Subject", d.subject], ["Type", d.type], ["Reference", d.ref]]), button("Read and reply", u("/enquiries")), signature(),
    ]),
  }),
  // 19b — Reply to a Passport enquiry (to the sender, who may not be a member)
  enquiryReply: def<Named & { member: string; subject: string; reply: string; phone?: string; ref: string; passportUrl: string }>({
    category: "enquiries", title: "Reply to a Passport enquiry", sample: { name: "Ravi Kumar", member: "Lakshmi Murthy · Sri Lakshmi Home Foods", subject: "Bulk order — Gongura pickle, 40 kg", reply: "Thank you, Ravi. Our bulk price is ₹420 per kg for 1 kg packs.", ref: "ENQ-2026-000128", passportUrl: "https://member.becci.in/p/lakshmi-murthy-x7" },
    render: (d) => mk("enquiries", `Reply from ${d.member}: ${d.subject}`, d.reply.slice(0, 90), "Enquiry reply", "You have a reply", [
      greet(d.name), para(`${d.member} replied to your enquiry “${d.subject}” (${d.ref}):`), note(d.reply, "info"),
      ...(d.phone ? [facts([["Business phone shared with you", d.phone]])] : []),
      para("To write again, send a new enquiry from their Passport. This email address does not receive replies."),
      button("Open their Passport", d.passportUrl), signature(),
    ]),
  }),
  // 19 — Marketplace enquiry received (seller)
  marketEnquiry: def<Named & { item: string }>({
    category: "marketplace", title: "Marketplace enquiry", sample: { name: "Lakshmi Murthy", item: "Cold-pressed groundnut oil (5 L)" },
    render: (d) => mk("marketplace", `New enquiry: ${d.item}`, "A member has sent you an enquiry.", "Marketplace", "You have a new enquiry", [
      greet(d.name), para(`A member has sent an enquiry about “${d.item}”. The buyer's details are visible to you in the portal only.`),
      button("Reply to the enquiry", u("/marketplace?tab=enquiries")), signature(),
    ]),
  }),
  // 20 — RFQ response / quotation received (buyer)
  rfqResponse: def<Named & { title: string }>({
    category: "marketplace", title: "RFQ response", sample: { name: "Lakshmi Murthy", title: "5000 food-grade glass jars" },
    render: (d) => mk("marketplace", `New quotation for “${d.title}”`, "A seller replied to your request.", "Marketplace", "You received a quotation", [
      greet(d.name), para(`A seller has replied to your request “${d.title}”. Compare quotations in the portal.`), button("View quotations", u("/marketplace?tab=enquiries")), signature(),
    ]),
  }),
  // 21 — Event registration (template ready; event registration is not built yet — no trigger)
  eventRegistration: def<Named & { event: string; when: string; venue: string; regNo: string }>({
    category: "events", title: "Event registration", sample: { name: "Lakshmi Murthy", event: "BECCI Telangana Business Meet", when: "15 Jan 2027, 10:00 IST", venue: "Begumpet, Hyderabad", regNo: "EVT-2027-0042" },
    render: (d) => mk("events", `Registration confirmed: ${d.event}`, `${d.when} · ${d.venue}`, "Events", "You're registered", [
      greet(d.name), facts([["Event", d.event], ["When", d.when], ["Venue", d.venue], ["Registration number", d.regNo]]), button("View event details", u("/meetings")), signature("Events Desk"),
    ]),
  }),
  // 22 — Event QR ticket (meetings/visitors check-in token; QR encodes only an opaque server-validated token)
  eventTicket: def<Named & { event: string; when: string; venue: string; regNo: string; qrSrc: string }>({
    category: "meetings", title: "Event QR ticket", sample: { name: "Lakshmi Murthy", event: "Chapter meeting — Hyderabad Central", when: "15 Jan 2027, 07:30 IST", venue: "AltF Green Tower, Begumpet", regNo: "MTG-42", qrSrc: "https://member.becci.in/api/passport/qr" },
    render: (d) => mk("meetings", `Your entry pass: ${d.event}`, `${d.when} · ${d.venue}`, "Entry pass", d.event, [
      greet(d.name), facts([["When", d.when], ["Venue", d.venue], ["Reference", d.regNo]]),
      image(d.qrSrc, "Check-in QR code"), para("Show this QR code at the registration desk. It contains only a check-in reference — no personal details."),
      signature("Events Desk"),
    ]),
  }),
  // 23 — Event / meeting reminder
  eventReminder: def<Named & { event: string; when: string; venue: string }>({
    category: "events", title: "Event reminder", sample: { name: "Lakshmi Murthy", event: "Chapter meeting — Hyderabad Central", when: "Tomorrow, 07:30 IST", venue: "AltF Green Tower, Begumpet" },
    render: (d) => mk("events", `Reminder: ${d.event} — ${d.when}`, d.venue, "Reminder", d.event, [greet(d.name), facts([["When", d.when], ["Venue", d.venue]]), button("View details", u("/meetings")), signature("Events Desk")]),
  }),
  // 24 — Meeting invitation / change
  meeting: def<Named & { title: string; when: string; venue: string; change: "invited" | "confirmed" | "rescheduled" | "cancelled" | "declined" | "reminder" }>({
    category: "meetings", title: "Meeting invitation", sample: { name: "Lakshmi Murthy", title: "One-to-one: packaging partnership", when: "18 Jan 2027, 16:00 IST", venue: "Online", change: "invited" },
    render: (d) => mk("meetings",
      d.change === "invited" ? `Meeting invitation: ${d.title}` : d.change === "reminder" ? `Reminder: ${d.title} tomorrow` : d.change === "rescheduled" ? `New time proposed: ${d.title}` : `Meeting ${d.change}: ${d.title}`,
      `${d.when} · ${d.venue}`, "Meetings",
      d.change === "invited" ? "You're invited to a meeting" : d.change === "reminder" ? "Your meeting is tomorrow" : d.change === "rescheduled" ? "A new time was proposed" : `Meeting ${d.change}`, [
      greet(d.name), facts([["Meeting", d.title], ["When", d.when], ["Where", d.venue]]),
      button(["invited", "rescheduled"].includes(d.change) ? "Respond in the portal" : "View meetings", u("/meetings")), signature(),
    ]),
  }),
  // 25 — Visitor invitation (to a non-member; contains only what the inviter entered)
  visitorInvite: def<Named & { inviter: string; link: string; event?: string; optOut?: string }>({
    category: "meetings", title: "Visitor invitation", sample: { name: "Ravi Kumar", inviter: "Lakshmi Murthy", link: "https://member.becci.in/invite/abc", event: "Hyderabad chapter meeting · 15 Jan 2027, 07:30 IST", optOut: "https://member.becci.in/invite/abc/stop" },
    render: (d) => mk("meetings", `${d.inviter} invited you to BECCI`, d.event ? `Join us at ${d.event}.` : "You're invited to visit a BECCI chapter.", "Invitation", "You're invited to BECCI", [
      greet(d.name), para(`${d.inviter}, a BECCI member, has invited you to visit and learn about the Bahujan Entrepreneurs Chamber for Commerce & Industry.`),
      ...(d.event ? [facts([["Chapter meeting", d.event]])] : []),
      button("See the invitation", d.link),
      para(`${d.inviter} sent this through BECCI after telling us you agreed to hear from us. We will not contact you again unless you register.`),
      ...(d.optOut ? [para(`Don't want invitations from BECCI? Stop them here: ${d.optOut}`)] : []),
      signature(),
    ]),
  }),
  // 26 — Payment receipt (manual record by the Secretariat)
  paymentReceipt: def<Named & { amount: string; reference: string; method: string; date: string }>({
    category: "account", title: "Payment receipt (manual record)", sample: { name: "Lakshmi Murthy", amount: "₹1,000", reference: "PAY-2027-0007", method: "Bank transfer (recorded by Secretariat)", date: "02 Jan 2027" },
    render: (d) => mk("account", `Payment record ${d.reference}`, `${d.amount} recorded by the Secretariat.`, "Payment record", "Payment recorded", [
      greet(d.name), para("The Secretariat has recorded the following payment against your membership. This is a record of a payment received offline, not an online gateway confirmation."),
      facts([["Amount", d.amount], ["Reference", d.reference], ["Method", d.method], ["Date", d.date]]), button("Download the receipt", u("/profile")), signature("Accounts, National Secretariat"),
    ]),
  }),
  // 27 — Support ticket confirmation
  ticketReceived: def<Named & { ref: string; subject: string }>({
    category: "support", title: "Support ticket confirmation", sample: { name: "Lakshmi Murthy", ref: "T-000128", subject: "Unable to upload catalogue photo" },
    render: (d) => mk("support", `[${d.ref}] We received your request`, d.subject, "Support centre", "We received your request", [
      greet(d.name), para("Thank you for contacting BECCI. Our support team will respond in the portal."), facts([["Ticket", d.ref], ["Subject", d.subject]]),
      button("View your ticket", u("/support")), signature("Support Centre"),
    ]),
  }),
  // 28 — Support ticket reply / status
  ticketUpdate: def<Named & { ref: string; subject: string; status?: string }>({
    category: "support", title: "Support ticket reply", sample: { name: "Lakshmi Murthy", ref: "T-000128", subject: "Unable to upload catalogue photo" },
    render: (d) => mk("support", d.status ? `[${d.ref}] Ticket ${d.status}` : `[${d.ref}] New reply from BECCI support`, d.subject, "Support centre", d.status ? `Your ticket is ${d.status}` : "Support replied to your ticket", [
      greet(d.name), para(d.status ? `Your ticket “${d.subject}” is now ${d.status}.` : `Our support team replied to “${d.subject}”. For your privacy the reply is shown in the portal.`),
      facts([["Ticket", d.ref]]), button("Open the ticket", u("/support")), signature("Support Centre"),
    ]),
  }),
  // 29 — Account security alert (admin access changes, email change, recovery completed)
  securityAlert: def<Named & { event: string; detail: string }>({
    category: "security", title: "Account security alert", sample: { name: "Lakshmi Murthy", event: "Your email address was changed", detail: "Emails now go to l•••••@example.in." },
    render: (d) => mk("security", `Security alert: ${d.event}`, d.detail, "Security", d.event, [
      greet(d.name), para(d.detail), facts([["Time", new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST"]]),
      note("If this wasn't you, write to grievance@becci.in immediately.", "warn"), signature("BECCI Security"),
    ]),
  }),
  // Confirm that an email address belongs to the member (registration, Settings › Email)
  confirmEmail: def<Named & { path: string }>({
    category: "security", title: "Confirm email address", sample: { name: "Lakshmi Murthy", path: "/settings/email/confirm?t=sample" },
    render: (d) => mk("security", "Confirm your email address", "Confirm this address to get your BECCI sign-in codes by email.", "Security", "Confirm your email address", [
      greet(d.name), para("Please confirm that this email address is yours. After that, your BECCI sign-in codes come here as well as by SMS."),
      button("Confirm my email", u(d.path)), para("The link works for 48 hours. Sign in to your BECCI account to use it."),
      note("If you do not have a BECCI account, ignore this email. Nothing will be changed.", "warn"), signature("BECCI Security"),
    ]),
  }),
  // Correction request after moderation (member)
  moderationNotice: def<Named & { item: string; message: string; removed: boolean }>({
    category: "account", title: "Moderation notice", sample: { name: "Lakshmi Murthy", item: "Herbal remedy powder", message: "Please remove the unsupported health claim.", removed: false },
    render: (d) => mk("account", d.removed ? `Removed: ${d.item}` : `Please correct: ${d.item}`, d.message, "Moderation", d.removed ? "An item was removed" : "A correction is requested", [
      greet(d.name), para(d.removed ? `“${d.item}” was removed by BECCI moderation.` : `“${d.item}” is temporarily hidden until it is corrected.`), note(d.message),
      para("Moderation is not an endorsement or verification. If you disagree, reply through the support centre."), button("Open the portal", u("/dashboard")), signature("Moderation Desk"),
    ]),
  }),
  // Weekly digest (routine activity grouped)
  digest: def<Named & { items: string[] }>({
    category: "digest", title: "Weekly activity digest", sample: { name: "Lakshmi Murthy", items: ["2 new connection requests", "1 reply to your requirement", "3 new opportunities match your profile"] },
    render: (d) => mk("digest", `Your BECCI week: ${d.items.length} update${d.items.length === 1 ? "" : "s"}`, d.items.slice(0, 2).join(" · "), "Weekly digest", "Your week on BECCI", [
      greet(d.name), para("Here is what happened on BECCI this week:"), list(d.items), button("Open the portal", u("/notifications")), signature(),
    ]),
  }),
  // 30 — Admin action notification (role-appropriate recipients; never contains member contact data)
  // Invoice from a member business to its customer (PDF attached). Transactional; sent only when the member asks.
  invoiceToCustomer: def<{ name: string; business: string; number: string; date: string; due: string; amount: string; message?: string; doc?: "invoice" | "credit" | "quote"; against?: string; payUrl?: string; balance?: string }>({
    category: "invoices", title: "Invoice or credit note to a member's customer", sample: { name: "Anand Traders", business: "Murthy Textiles", number: "INV/26-27/0001", date: "6 Dec 2026", due: "21 Dec 2026", amount: "₹1,06,200.00", message: "Thank you for your order." },
    render: (d) => {
      const cn = d.doc === "credit";
      if (d.doc === "quote") return mk("invoices", `Quotation ${d.number} from ${d.business}`, `${d.amount} · prices valid until ${d.due}`, "Quotation", `Quotation ${d.number}`, [
        greet(d.name), para(`${d.business} has sent you a price quotation. The PDF is attached to this email.`),
        ...(d.message ? [para(d.message)] : []),
        facts([["From", d.business], ["Quotation number", d.number], ["Date", d.date], ["Valid until", d.due], ["Total", d.amount]]),
        para(`This is a price offer, not a bill. To accept it or ask a question, reply to this email to reach ${d.business}.`),
        para(`With regards, ${d.business}`),
      ]);
      const label = cn ? "Credit note" : "Invoice";
      return mk("invoices", `${label} ${d.number} from ${d.business}`, cn ? `${d.amount} credited${d.against ? ` against invoice ${d.against}` : ""}` : `${d.amount} due by ${d.due}`, cn ? "Credit note" : "Tax invoice", `${label} ${d.number}`, [
        greet(d.name), para(cn ? `${d.business} has issued a credit note to you. The PDF is attached to this email.` : `${d.business} has sent you a tax invoice. The PDF is attached to this email.`),
        ...(d.message ? [para(d.message)] : []),
        ...(!cn && d.payUrl ? [button(`Pay ${d.balance || d.amount}`, d.payUrl)] : []),
        facts(cn
          ? [["From", d.business], ["Credit note number", d.number], ["Date", d.date], ["Against invoice", d.against], ["Amount credited", d.amount]]
          : [["From", d.business], ["Invoice number", d.number], ["Invoice date", d.date], ["Due date", d.due], ["Amount", d.amount]]),
        para(`For questions about this ${cn ? "credit note" : "invoice or payment"}, reply to this email to reach ${d.business}.`),
        note(!cn && d.payUrl
          ? `The payment page shows ${d.business}'s own UPI ID and bank details. Your money goes directly to ${d.business}. BECCI does not collect or hold it.`
          : "BECCI does not collect payment for this invoice. Pay only using the details printed on the invoice, and check them with the business if they look different from before."),
        para(`With regards, ${d.business}`),
      ]);
    },
  }),
  // Birthday greeting (once a year, on the member's birthday, India time). Sent under "announcements" so a member who
  // turned those off is not emailed; the in-app greeting still shows. No age, date of birth or other details are printed.
  birthday: def<Named & { line: string; active: boolean }>({
    category: "announcements", title: "Birthday greeting", sample: { name: "Lakshmi Murthy", line: "Another year of building — may this one bring the best deals, the best people and the best cake.", active: true },
    render: (d) => mk("announcements", `Happy birthday, ${d.name.split(" ")[0]}!`, "Warm wishes from all of us at BECCI.", "With warm wishes", `Happy birthday, ${d.name.split(" ")[0]}`, [
      card("Happy Birthday", d.line, "From the BECCI family"),
      greet(d.name),
      lead("Everyone at the Bahujan Entrepreneurs Chamber for Commerce & Industry wishes you a joyful birthday and a year of good health, growth and success."),
      para("BECCI exists to build an economic community where Bahujan entrepreneurs, professionals and aspiring founders grow together — Building Businesses, Building Bharat. You are part of that story, and we are glad to have you with us."),
      para(d.active ? "A few things your membership opens for you this year:" : "When you are ready, BECCI membership opens:"),
      list(["Your Digital Business Passport — one link, a QR code and a PDF to share with customers", "Referrals, requirements and partnerships with fellow members", "Tenders, procurement opportunities and government schemes curated for your business", "Chapter meetings, events and 1:1 introductions", "GST invoicing with UPI payment links, and help from the Secretariat"]),
      button(d.active ? "Open your member portal" : "See where your membership stands", u("/dashboard")),
      para("Have a wonderful day."),
      signature("National Secretariat"),
    ]),
  }),
  adminAlert: def<{ name?: string; what: string; detail: string; path: string }>({
    category: "admin", title: "Admin action notification", sample: { what: "New membership application", detail: "BDP-TS-2026-000184 · submitted 1 Dec 2026", path: "/admin/applications" },
    render: (d) => mk("admin", `[BECCI Admin] ${d.what}`, d.detail, "Administration", d.what, [
      para(d.detail), button("Open in the admin console", `${(process.env.ADMIN_SITE_URL || portal()).replace(/\/$/, "")}${d.path}`),
      para("This alert contains no member contact details. Sign in to the admin console (MFA required) to act."), signature("BECCI platform"),
    ]),
  }),
} as const;

export type TemplateKey = keyof typeof TEMPLATES;
export type TemplateData<K extends TemplateKey> = Parameters<(typeof TEMPLATES)[K]["render"]>[0];
export function render<K extends TemplateKey>(key: K, data: TemplateData<K>): Rendered {
  return (TEMPLATES[key].render as (d: TemplateData<K>) => Rendered)(data);
}
