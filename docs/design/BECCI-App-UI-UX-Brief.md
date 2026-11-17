# BECCI Membership App — UI/UX Design Brief

**For:** UI/UX designer or AI design tool (Figma, v0, Galileo, Uizard, Stitch, etc.)
**Scope:** The **application** only: membership registration, member portal and admin console. The public marketing website is out of scope.
**Status:** Backend and all flows are **built and working** (Next.js 15 + Tailwind v4). We need a premium visual and interaction layer that can be applied directly onto the existing screens. Do **not** invent new flows or fields. Design what exists, listed below.

---

## 1. Paste-ready prompt

> Design a premium, institutional-grade web application UI for **BECCI (Bahujan Entrepreneurs Chamber for Commerce & Industry)**, a Section 8 non-profit chamber of commerce for OBC/BC entrepreneurs in India (launching in Telangana and Andhra Pradesh). Tagline: *"Building Businesses • Building Bharat."*
>
> The product has three surfaces:
> 1. **A membership application wizard.** One continuous, multi-step form. Applicants range from first-time smartphone users to established company directors.
> 2. **A member portal:** dashboard, application tracking, documents, notifications, directory, marketplace, networking, support, schemes.
> 3. **An admin console:** review queue, application review, verification tools, analytics, moderation.
>
> **Feel:** trustworthy like a bank, warm like a community, modern like a top fintech. Think the clarity of Stripe Dashboard, the calm of Linear, the trust of Razorpay, with Indian institutional dignity. **Mobile-first** (most applicants use Android phones on slow networks). On desktop, use comfortable two-column form layouts; never shrink desktop down to mobile.
>
> **Motion and 3D:** use rich motion and one signature 3D element only in *hero moments*: the registration welcome, the submission success, the dashboard header and empty states. Inside forms and admin tables, motion must be **fast, subtle and functional**: step transitions, field reveal and collapse, verification states, toasts. Never decorative. Respect `prefers-reduced-motion`.
>
> **Avoid:** generic "AI SaaS" look, purple gradients, glassmorphism, heavy card-on-card nesting, oversized headings, decorative blobs, stock-photo heroes, emoji as icons.
>
> Use the brand tokens, screen inventory, states and deliverables below exactly.

---

## 2. Brand system (must use)

**Logo:** BECCI wordmark. The two facing C's form an infinity (the "symbol"). Navy only on light, white only on dark. Never recolour, stretch, add shadow or gradient. Assets are in `/public` (`logo.svg`, `logo-white.svg`, `logo-symbol.svg`).

| Token | Hex | Use |
|---|---|---|
| Continuum Navy | `#0A2352` | Primary, headings, primary buttons |
| Midnight | `#061638` | Dark bands, admin sidebar |
| Horizon Blue | `#3D6FB6` | Focus rings and small accents only (never large fields) |
| Blue Text | `#2B5CA3` | Links / small blue text on light |
| Lift Blue | `#8FB5E8` | Accent on navy/midnight only |
| Deep Teal | `#0E7C7B` | Success, verified, growth, secondary CTA |
| Navy Tint | `#DCE7F5` | Panels, table header rows, selected states |
| Ink | `#0B1220` | Body text |
| Slate | `#44506A` | Secondary text |
| Stone | `#98A2B3` | Disabled / decorative only, never body text |
| Mist | `#E8EBF1` | Borders, hairlines |
| Bone | `#F6F3EE` | App background (warm paper) |
| White | `#FFFFFF` | Forms, tables, cards |
| Danger | `#991B1B` on `#FEF2F2` | Errors, rejected, required marks |

**Type (fixed decision):** Plus Jakarta Sans (headings, buttons, labels, 600–800) · Inter (body, forms, tables, 400–600, **min 16px body**) · Playfair Display Italic only for the quote *"Bahujana Hitāya, Bahujana Sukhāya"*. Telugu later: Mandali.

**Shape and spacing:** radius 8 (inputs, buttons), 12 (cards), 999 (pills). **Tap targets ≥ 44px.** 4/8-point spacing. WCAG AA contrast everywhere.

**Icons:** 24px grid, 1.75px stroke, outline only (e.g. Lucide), navy.

**Graphic language:** the infinity symbol as a pattern (20% scale, ~8–14% opacity) and at most **one** large cropped symbol per screen.

---

## 3. Signature motion and 3D

**Signature 3D object:** the **BECCI infinity symbol as a slowly rotating 3D form** (navy satin material with a soft teal rim light, subtle depth, no chrome). Built in Spline or Three.js (React Three Fiber).
- **Welcome / method screen:** the symbol assembles from two C's meeting ("two communities connecting"), then idles with a slow rotation (≤ 0.1 rad/s) and parallax on cursor or gyroscope.
- **Submission success ("Thank You for Registering!"):** the two C's lock into the infinity, a single teal light sweep, then the temporary ID counts up (`BECCI-TMP-000001`). No confetti.
- **Dashboard header:** a small idle symbol beside the status; it glows teal once the member is **Active**.
- **Fallbacks:** a static SVG or Lottie on low-end devices, slow networks, `prefers-reduced-motion`, or no WebGL. The 3D must **lazy-load** and never block the form (target < 150 KB).

**Functional motion (Motion / Framer Motion; spring stiffness ~400, damping ~35):**

| Moment | Behaviour |
|---|---|
| Step change | Content slides 16px plus fade (180ms); progress bar fills with a spring |
| Conditional fields (e.g. GST question appears) | Height auto-expand plus fade (160ms); focus moves to the first new field |
| Verify button | Idle → spinner inside button → **Verified** (teal check draws in) or **Failed** (gentle 6px shake, red text); fetched data rows stagger in (30ms each) |
| Auto-filled fields | Brief teal highlight pulse with a "Filled from GST/CIN/Udyam" chip |
| File upload | Determinate progress ring, then thumbnail or PDF chip with a "Replace" action |
| Save & exit / autosave | Small "Saved · just now" indicator; never a modal |
| Errors | Inline under the field and a summary at the top; scroll to the first error |
| Admin status change | Row status pill morphs colour; toast with **Undo** for 5s where safe |
| Dashboard numbers | Count-up once on first view only |

---

## 4. Screen inventory (design every screen; fields are fixed)

### A. Registration (public, no login until the final OTP)
1. **Start / method:** title "Welcome to BECCI Membership Registration", subtitle, then two large choices: **Fill the form manually** · **Verify with Aadhaar (DigiLocker)** (consent checkbox, "BECCI never sees your Aadhaar OTP"). Link: "Already applied? Log in". Banner states: draft saved, Aadhaar unavailable, consent missing. *Hero 3D moment.*
2. **Application wizard (one continuous form).** Step header ("Step 6 of 18 · 33%"), section title, one-line intro, required marker legend, fields, error summary, footer with **← Previous · Save & exit · Next →** (sticky on mobile). Steps, shown conditionally:
   - **Register as:** 2 large cards, *Individual* / *Business / Company*.
   - **Personal:** first, middle, last name; father's/spouse's name; date of birth (date picker) with **auto age (read-only)**; gender (Male / Female / Transgender / Prefer not to disclose); mobile; alternate mobile; email; photo upload; *if under 18:* guardian name, mobile, consent.
   - **Address:** PIN first (auto-fills post office, district, state, mandal), house, building, street, landmark, city, mandal, state (dropdown), district (searchable list for TG/AP), country.
   - **Community:** state (Telangana / Andhra Pradesh) → **searchable combobox (starts after 3 letters)** with a classification badge (*Central OBC* / *State BC/OBC* / *Central OBC + State BC/OBC*); "Others — not listed" → free text marked *Pending verification*; certificate available? (Yes / No / Applied) → number, authority, optional upload.
   - **Profession:** 6 large cards (Student, Homemaker, Self-employed, Salaried, Business Owner / Entrepreneur, Other) plus optional secondary occupations (chips).
   - **Profession steps** (only the selected one shows): Student (education, assistance chips, entrepreneurship interest) · Homemaker (activity, home-business details if any, assistance, intent timeline) · Self-employed (trade from 18 categories, experience, registrations, assistance, formalise?) · Salaried (employer, type, experience, skills, assistance, interest) · Other.
   - **Business type & verification** (Business / Company or Business Owner). **The most important screen to get right.**
     - Business type dropdown (Proprietorship … Society / Trust, plus *Unregistered business*).
     - Company types → **CIN** field with a **"Verify and fetch details"** button.
     - Others → "GST registered?" → **GSTIN** with Verify.
     - Unregistered / no GST → "Udyam?" → **Udyam number** with Verify.
     - Result panel: status (*Verified* / *Verified — Cancelled suo-moto* / *Verification failed — continue, we'll verify manually*) plus fetched key-value list (company / legal name, status, incorporation date, address, directors…).
   - **Business steps** (pre-filled from verification; repeat per business): E1 Basic info · E2 Legal details (constitution-specific; partners / directors repeater) · E5 Turnover (FY, range, previous years) · E6 Other registrations (chips reveal number fields) · E7 Addresses ("same as registered office", extra locations repeater) · E8 Promoters (repeater, women-owned) · E9 Financial and operations · E10–11 Needs (38 chips) and funding (range, purpose, timeframe).
   - **Your businesses:** list of business cards (name, type, Udyam / GST status chips) with Edit and **+ Add another business**.
   - **Skills, interests and contribution:** chip groups, language, channels, LinkedIn, referral.
   - **Documents:** a dynamic checklist showing only what applies (e.g. Certificate of incorporation \*, Authorisation letter \*, PAN, Udyam, GST, FSSAI…), each row an upload slot with states *Not uploaded / Uploading % / Uploaded (preview, replace) / Error*.
   - **Declaration and consent:** 6 declaration checkboxes; 3 required consents (Terms, Privacy, Communication); optional consents **visually separated** (directory listing, opportunity messages, Aadhaar).
   - **Review and submit:** read-only summary grouped by section with "Edit" per section; note about the OTP; primary **Submit & verify mobile**.
3. **OTP verify:** 6-digit input (auto-advance, paste support, autofill one-time code), masked number, resend timer (60s), states: wrong code, expired, too many attempts.
4. **Success:** "Thank You for Registering!", temporary ID, name, masked mobile, date, status *Application submitted*, buttons **Track application** and **Download acknowledgement**. *Hero 3D moment.*
5. **Login:** mobile, then OTP (same component). Copy: "Log in once and stay signed in on this device."

### B. Member portal (after login)
Layout: left sidebar on desktop / bottom tab bar plus "More" sheet on mobile; notification and contact-request **count badges**.
1. **Dashboard:** status hero card (temporary ID or membership no., application ref, status label and message, admin note callout, **5-stage tracker**: Phase 1 → Submitted → Verification → Approved → Active), **profile completion %** ring, actions (*Update & resubmit*, *Download acknowledgement*, *Edit profile*), **Documents** card (status pills: Not uploaded / Uploaded / Under review / Verified / Re-upload required / Rejected), **Business profiles** card. When **Approved**: choose a membership category (cards with fee and features list).
2. **Update application** (same wizard, when admin asks for clarification or documents).
3. **Notifications:** list with unread rail, "Mark all read".
4. **Profile and privacy:** editable fields; **contact privacy** per channel (Always visible / After my approval / Always masked); public-name consent.
5. **Members directory:** search, member cards (no.; name; business; sector · city; offers; **masked contacts**; verified badge; "Request contact"); contact requests inbox (Approve / Reject / Block / Revoke).
6. **Scheme recommendations:** profile summary; big count; benefit-type chips; scheme cards labelled *Strong match / Possible — needs info / Not eligible* with reasons; print / PDF report; mandatory disclaimer.
7. **Marketplace:** search; type filter (Buy / Sell / RFQ / Partnership); listing cards; listing detail with private enquiry thread; post form; "My listings" with moderation status.
8. **Business networking** (Networking Membership only): KPI tiles (given, received, acknowledged, positive, converted, verified ₹, claimed ₹, orders, ★ rating), referral inbox with stage-by-stage update, "Give a referral" form, leaderboard.
9. **Invitations:** funnel KPIs (Invitations → Applications → Approved → Activated, conversion %), create invite, WhatsApp share, per-invite stage pill.
10. **Support:** ticket list, new ticket, chat-style thread (member vs. BECCI Support bubbles).
11. **Identity (DigiLocker), Devices** (active sessions, "Log out other devices"), **Acknowledgement** (printable A4).

### C. Admin console
Layout: dark Midnight sidebar, dense but airy tables, sticky filters.
1. **Dashboard:** 8 KPI tiles (Registered, Phase 1 only, Submitted, Under verification, Recommended, Approved / fee pending, Active, Women applicants), 5 secondary tiles (Businesses, Udyam verified, GST verified, Open tickets, Moderation / referrals), breakdowns (by profession, district, business type) as **small charts**, filter bar (search, status, profession, type), **CSV export**, applications table (applicant, temp ID / app ref, type · profession, district, status pill, date) that **turns into cards on mobile**.
2. **Application review:** two-pane layout. Left: header (IDs, status, completion %, Aadhaar badge), **Community verification** (Central and State results set separately), answers grouped by section, one panel per business with **live verify panels** (CIN / GST / Udyam result and a director name-match check), **Documents** (open, Verify / Re-upload / Reject with note, history). Right, sticky: **Decision** panel (note box and actions: Start verification, Ask for clarification, Request documents, Recommend, Approve, Reject, Suspend, Reactivate, Cancel) and **History** timeline.
3. **Verify business:** three verification blocks (CIN, GST, Udyam) and a recent-calls log.
4. **Categories and access:** category × feature permission matrix (checkbox grid), fee.
5. **Communities:** state tabs, search, add / update form, table with classification and Activate / Deactivate. *(Coming: Excel import with preview / diff.)*
6. **Schemes:** list (draft / published, "re-check" flag after 6 months) and an editor (public info plus matching rules).
7. **Support** (queue and thread with status / priority), **Marketplace moderation**, **Networking verification**, **Content** (news / events), **Audit log**.

---

## 5. States to design for every component
Default · hover · focus (2px Horizon ring) · active · disabled · loading (skeletons, not spinners, for lists) · empty (illustration with the symbol and one helpful action) · error · success · read-only · **offline / slow network** (retry banner) · long Indian names and addresses (wrap gracefully) · 360px width.

---

## 6. Deliverables (so it can be applied directly to the code)
1. **Figma file** with: tokens as Variables (colours, type scale, radius, spacing, shadows); light theme (dark theme optional for admin); **component library** named to match our code: `Wizard`, `FieldInput` (text, select, radio-cards, multi-chip, date, age, pincode, community-combobox, file, verify, repeater), `VerifyCheck`, `StatusPill`, `KpiTile`, `DataTable` / mobile card, `Sidebar`, `Toast`, `EmptyState`, `OtpInput`, `Stepper`.
2. **Every screen in §4** at **360, 768 and 1440 px**, including key states (verification success / fail, upload states, validation errors, empty lists).
3. **Prototype** of: start → wizard (business path with GST verify) → review → OTP → success; and admin: queue → review → approve.
4. **Motion spec:** durations, easings / springs, and a Lottie / Rive / Spline file for the 3D symbol plus a static fallback.
5. **Export:** SVG icons; the 3D scene as Spline export or GLB (< 150 KB); the Lottie fallback JSON.

**Hard constraints:** keep every field, label and status exactly as listed (they are wired to the backend). No phone numbers on public profiles. Caste and community never appear outside the applicant's own form and the admin review. Required vs. optional must stay visually clear. All text English now, with room for Telugu strings (~30% longer).
