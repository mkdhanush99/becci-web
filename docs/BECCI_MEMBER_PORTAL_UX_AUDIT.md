# BECCI Member Portal UX audit (8 Dec 2026)

**Method:**
- Every member page was captured at 1440 and 390 with a real local test member, an active member with no business yet, using the new shell. The screenshots are in `docs/screenshots/ux-audit/` (contact sheets `desktop-sheet-*.png`, `mobile-sheet-*.png`, plus single pages).
- Each finding was checked against the code where a number or label looked wrong.
- uxpeak+ lenses used:
  - "What should people notice first?"
  - "Make the hierarchy visible"
  - "Empty states as first impressions"
  - "Make components feel designed" (nav and tabs)
  - "Designing the filter bar"

**Scope rule:** no new modules, no scope expansion, no backend changes unless a number is wrong.

Priority: **P1** confuses or misleads members, or blocks a task. **P2** adds steps or hides something. **P3** polish and consistency.

---

## 1. Prioritised recommendations (whole portal)

| # | P | Finding (evidence) | Recommendation |
|---|---|---|---|
| 1 | P1 | **Three different "completion" numbers.** The Dashboard ring (weighted profile completion), the Passport hub ("30% complete · 3 of 7 steps") and Profile → completion each use their own model. The same next step ("Tell us what you do") appears three times on the Dashboard: hero button, attention row and ring link. | Use one completion model and one label ("Profile completion") everywhere. Keep the 7-step journey only as the *list of steps* inside it. Show the next step once per screen. |
| 2 | P1 | **Verified business disagrees between pages.** The Dashboard shows "Business won (verified) ₹82,000": given **and** received referrals, `dashboard/page.tsx:63`. The Referrals page shows "Verified business ₹0": given only, `ReferralsClient.tsx:88`. The same member sees two numbers for the same words. | Give both pages the same definition and label. Either "Verified business you referred" or "Verified business (given and received)". This is a label/filter fix with no schema change. |
| 3 | P1 | **Member discovery is hard to find.** "Networking" in the sidebar opens *Networking preferences*, which says "Directory and matching come later". The member directory actually lives at **Explore › Community** ("Connect with BECCI members"). | Rename the nav items to what they do: "Find members" → `/community` (move it into Grow your business) and "Networking preferences" → `/networking`. Remove the "directory comes later" note, because the directory already exists. |
| 4 | P1 | **Membership facts contradict the status.** An *Active* member sees "Membership no. Issued on approval" (Dashboard) and "Category: Assigned after approval" (Profile). | For active members with no number or category recorded, say "Not issued yet — the Secretariat will add it" and add a Support link. Keep "after approval" wording for applicants only. |
| 5 | P1 | **"Passport is live" but shows nothing.** The hub says *Your Passport is live*, while the preview says "No sections shared with this audience yet" and "0 shared". Configure lists 10 toggles that are all Off with "Nothing to show yet — hidden automatically". | When live with 0 shared sections, use the title "Live, but empty". Make the one next action "Add what visitors see". In Configure, hide toggles for empty sections behind "Add …" links and leave only real toggles. |
| 6 | P2 | **Page titles don't match the nav.** "Referrals & measurable outcomes", "Business Requirements Exchange", "Business Partnerships & Collaboration", "1:1 Meetings & Chapter Calendar", "Visitor invitations & follow-up", "Support Centre", "Startup, Innovation & Manufacturing Hub". On phones these wrap to 2–3 lines and push content down. | Make the title equal the nav label (Referrals, Requirements, Partnerships, Meetings, Visitors, Support, Innovation hub). Keep the longer phrase as the description. |
| 7 | P2 | **Filters push results below the fold on phones.** Opportunities: search, 3 full-width selects and sort come before the first result (≈560px down). Community and Marketplace work the same way. | On phones, show the search field plus one "Filters (n)" button that opens a sheet. Show applied filters as removable chips. Desktop keeps the inline bar. |
| 8 | P2 | **Misleading empty state.** Marketplace "Discover (0)" says "No listings match your filters" and offers "Clear filters" when no filter is set. Enquiries shows "Choose an enquiry to read it" in a large empty pane when there are none. | Tell apart "nothing exists yet" (explain and give one action) from "filters hide everything" (offer Clear filters). Hide the reading pane until the member has at least one enquiry. |
| 9 | P2 | **No loading states.** No member route has a `loading.tsx`, and every page is server-rendered on demand. On slow mobile networks a tap shows no feedback until the next page arrives. | Add one shared skeleton (`loading.tsx`) per route group: header placeholder plus content blocks. No backend change. |
| 10 | P2 | **Support is one long page.** Every ticket renders with an open reply box (the page is 4,800px tall with 20 tickets). | Show the list of tickets with status and last reply. The reply box opens inside the selected ticket only. |
| 11 | P2 | **Mobile tab bar misses Messages.** The tabs are Home, Biz Connect, Passport, Enquiries and More. Messages, the most frequent conversation tool, is two taps away, and its unread count shows only as a dot on More. | Make the 4th tab "Inbox" (Messages + Enquiries + Notifications, with one combined unread badge). It opens the existing pages. |
| 12 | P2 | **Save far from the changes.** Privacy and Networking preferences put "Save" top-right, off-screen once the member scrolls a long form. Passport configure uses a fixed bottom bar on mobile, and the others don't. | Use the same sticky save bar on every long settings form ("Discard · Save changes"), shown only when something changed. |
| 13 | P3 | **Four different filter patterns.** Pills with a tick (Enquiries), outline pills (Notifications), a segmented row (Invoices), native `<select>`s with browser styling (Partnerships) next to custom selects (Requirements). | Use one filter bar component: tabs for the one main switch and the same select style for the rest. |
| 14 | P3 | **Notifications need more scanning help.** Every item uses the same bell icon, and identical items repeat ("Membership renewal due in 30 days" twice). Payment notices are 3 lines long. Filter pills wrap to 2 lines on phones. | Choose the icon by type (the header menu already does this), collapse identical items ("×2"), clamp bodies to 2 lines and scroll the filter row horizontally. |
| 15 | P3 | **Mobile tabs are cut off without a cue** ("My activity (1…", "Account & priv…"). | Add an edge fade to scrolling tab rows. Shorter labels follow from #6. |
| 16 | P3 | **The onboarding flow is still on the cream ground** (`.bdp-flow`). | Apply the white tokens to the flow scope too. This is visual only. |
| 17 | P3 | **"[Sample]" showcase cards** are shown to members in Innovation hub next to real ones. | Keep them labelled, but group them after real entries under "Examples". |
| 18 | P3 | Referrals KPI grid on mobile has an empty grey cell (5 items in a 2-column grid). | Use the odd-last-cell span rule already used on the Dashboard. |

---

## 2. Page by page

The fields for each page are: **Confuses**, **Extra steps**, **Hard to find**, **Missing or poorly shown**, **Hard to do**, **Simplify**.

### 2.1 Dashboard
- **Confuses:**
  - The same next step appears three times (#1).
  - The "Membership no." wording for active members (#4).
  - Eight activity numbers, two of which are not the member's activity ("Opportunities 56" is a catalogue count).
- **Extra steps:** To see what's missing, the member goes ring → "See what is missing" → completion page → section.
- **Hard to find:** Messages and enquiries waiting for a reply aren't on the Dashboard at all; "Needs your attention" only lists profile steps.
- **Missing:** No unread messages or new enquiries count in "Needs your attention".
- **Simplify:**
  - One next-step slot.
  - Attention list = profile steps + unread messages + new enquiries + 1:1 requests + referrals to acknowledge. These are existing counts.
  - Remove "Opportunities" from the activity grid.

### 2.2 Onboarding (`/onboarding/*`)
- **Confuses:**
  - The stepper shows 7 steps, including Register, OTP and Passport, which are already done before the member can see it.
  - "Save and finish later" sits next to "Save".
- **Extra steps:**
  - Each role adds its own multi-step wizard. A member choosing 3 roles faces 3 wizards before Presence and Verify.
  - "Continue" is disabled until a role is picked, but nothing says so.
- **Hard to find:** How to come back later, and where the remaining steps live after leaving (the Passport hub, the Dashboard ring or Profile).
- **Simplify:** Covered in the proposals in §3.2.

### 2.3 Digital Passport (hub, configure, PDF)
- **Confuses:**
  - "Live" with nothing shown (#5).
  - Three places control what's visible: Configure (sections), Privacy (fields) and Who can see it (audience).
- **Extra steps:**
  - Making one section visible: Configure → toggle → Save, then discover the field is Private in Privacy → change → Save.
- **Hard to find:** Why a toggle has no effect ("hidden automatically" is the only hint).
- **Simplify:** Covered in the proposals in §3.3.

### 2.4 Member discovery and networking (Community, Networking, Connections, Chapters)
- **Confuses:**
  - The naming (#3).
  - "Connections" exists in two places: a tab in Community and a separate page with notes.
  - The Connections page lists people the member hasn't connected with ("Save & add note" on everyone).
- **Extra steps:** Connect → wait → Message lives in another page. The Community card offers only Connect / View Passport.
- **Simplify:**
  - On a connected member's card, show "Message" in place of "Connect".
  - The Connections page title should say "Saved members & notes", which is what it is.

### 2.5 Biz Connect (hub, Referrals, Requirements, Partnerships, Meetings, Visitors)
- **Confuses:**
  - The verified-business numbers (#2).
  - "Converted 100%" from a single received referral reads as a performance score.
- **Extra steps:**
  - On mobile, the six-tool list comes before "Waiting on you".
  - Referral stage changes use a separate "Update stage" dialog per card.
- **Hard to find:** Requirement responses ("1 response" is plain text; the action is "View responses").
- **Simplify:**
  - On phones, show "Waiting on you" before the tool list.
  - Give titles the nav labels (#6).
  - Show conversion only from 3 referrals up, or as "1 of 1".

### 2.6 Messages, Enquiries, Notifications
- **Confuses:**
  - Three inboxes with different layouts:
    - Messages: list plus a conversation pane.
    - Enquiries: list plus a reading pane, with filters as pills.
    - Notifications: one long list.
  - Notifications are marked read as soon as the page opens.
- **Missing:**
  - Enquiries has no count in the nav.
  - The unread messages count appears only on desktop.
- **Simplify:**
  - Use the same two-pane pattern for Messages and Enquiries.
  - Notifications follow #14.
  - Add the Inbox tab (#11).

### 2.7 Opportunities and schemes
- **Confuses:** "Check eligibility" vs "Strong potential match" badges sit side by side with no legend.
- **Extra steps:**
  - Filters push results down on phones (#7).
  - 56 results come in one unpaged list (the page is 7,900px tall).
- **Simplify:**
  - Use the "Filters" sheet on mobile.
  - Show "Matched to you" first as a tab, with all others after.
  - Add "Show 20 more" paging on the client (the data is already loaded).

### 2.8 Mobile usability
The new shell works:
- no horizontal scroll at 390, 375 or 360;
- 44px targets in the header;
- tabs scroll.

Remaining: #6 (long titles), #7 (filters), #11 (Inbox tab), #15 (tab cut-off) and #12 (save placement).

### 2.9 Empty, loading, error and success states
- **Empty:** most pages have good empty states. The exceptions are Marketplace and Enquiries (#8), the Growth Tracker leaderboard (a plain sentence with no action) and Passport "live but empty" (#5).
- **Loading:** none (#9).
- **Error:** a shared `error.tsx` exists. Inline errors on dialogs are consistent.
- **Success:** saves show either a toast or "Saved" text. Use one pattern: an inline "Saved" next to the save button, plus a toast for actions that leave the page.

### 2.10 Accessibility and interaction consistency
- Page tabs are links (`aria-current`) on Profile, but `role=tab` buttons elsewhere. Both are valid; keep links for tabs that change the URL.
- Icon-only buttons have labels. The Messages settings button needs a visible tooltip.
- Filter controls differ (#13). Native selects in Partnerships have no visible focus style that matches.
- Colour contrast passes on the new tokens. The gold count badge uses navy text and passes AA.

---

## 3. Proposals: Dashboard, Onboarding, Digital Passport (for approval)

### 3.1 Dashboard
1. **Hero:**
   - The greeting stays.
   - One headline ("2 things need you today").
   - **One** primary button: the top attention item.
   - Remove the separate next-step button and the ring link when they repeat it.
2. **Needs your attention:** one list, sorted by urgency, with existing counts only:
   - messages to reply to;
   - new enquiries;
   - 1:1 requests;
   - referrals to acknowledge;
   - membership renewal or action needed;
   - next profile step.
   - Each row has one verb ("Reply", "Acknowledge", "Add").
3. **Your activity:**
   - The two lead numbers stay.
   - The secondary grid drops "Opportunities".
   - The verified-business number uses the agreed definition (#2).
4. **Identity block:**
   - One "Profile completion" number (#1).
   - Membership facts worded by status (#4).
5. **Right column:** no change (the Passport preview, Upcoming and Recent activity).

### 3.2 Onboarding
1. The stepper shows only what's left: **Roles → Role details → Presence → Verify (optional)**. Registration steps that are already done are dropped.
2. **Roles:**
   - Pick roles and mark one as primary.
   - "Continue" explains itself when disabled ("Choose at least one role").
3. **Role details:**
   - The primary role's wizard comes first.
   - The other roles' wizards are offered as "Add later" on the Profile tab, not forced in a row. All steps stay; only the order and timing change.
4. **"Save and finish later"** becomes the single exit and returns to the Dashboard, where the next step appears in "Needs your attention".
5. The white ground replaces cream (#16).

### 3.3 Digital Passport
1. **Hub states:**
   - Not live.
   - **Live, but empty** (new wording, same data).
   - Live.
   - Each state has exactly one primary action.
2. **"What visitors see" panel:**
   - One list of sections, each with its real state: *Shown* / *Hidden by you* / *Nothing added yet → Add* / *Private field → Change in Privacy*.
   - This replaces the three-place mental model (Configure, Privacy, Who can see it) with one view that links to the existing editors.
3. **Configure:** sections with nothing to show become "Add …" links; toggles remain only for sections that have content.
4. **Completion:** uses the same single number as the Dashboard and Profile (#1). The journey list stays below as the steps.
5. **Share:** stays as is (WhatsApp, LinkedIn, Copy link, More), shown only once at least one section is visible.

Nothing here adds a module or changes the database. Recommendations #1 and #2 change only how existing numbers are computed for display.

---

## 4. Applied (approved proposals)

No new modules, no schema change, nothing deployed.

**Dashboard (§3.1, #1, #2, #4)**
- "Needs your attention" is one list, most urgent first, built from existing counts: messages to reply to (new), Passport enquiries, 1:1 requests, referrals to acknowledge, connection requests, payments to confirm, renewal or application actions. Each row has one verb (Reply, Answer, Acknowledge, Confirm, Renew, Add).
- Profile steps are collapsed to the **next** one only.
- The hero has one primary button (the top attention item). "See what is missing" is hidden when the top item is already a profile step.
- "Opportunities" was removed from Your activity (it is a catalogue count).
- "Verified business" uses one definition on the Dashboard and on Referrals: verified closed value on referrals given **and** received.
- An active member with no number or category recorded sees "Not issued / assigned yet — the Secretariat will add it", with a Support link (Dashboard and Profile).

**Onboarding (§3.2, #16)**
- The rail shows only what is left: Roles → Role details → Presence → Verify (optional).
- Disabled Continue explains itself ("Choose at least one role to continue").
- Only the primary role's questions are asked. Other roles show "Add later" on My profile → Profile; finishing one of those returns to Profile. Presence and Verify follow the primary role.
- There is a single exit: "Save and finish later" (desktop) / "Finish later" (mobile) back to the Dashboard.
- The flow uses the white tokens (no cream).

**Digital Passport (§3.3, #5, #1)**
- Hub states: Not active · Hidden ("Show it again") · **Live, but empty** ("Add what visitors see") · Live (Share). Each has one primary action.
- New "What visitors see" panel. It shows each section with its real state (Shown / Hidden by you / Kept private in Privacy / BECCI members only / Nothing added yet) and links to the existing editor.
- Configure: empty sections show an "Add …" link instead of a disabled toggle.
- Completion uses the one label everywhere ("Profile completion n%"); the journey steps are listed as "Steps: x of 7 done".
- Share (hero button and share row) appears only once at least one section is shown.
