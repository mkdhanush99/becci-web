# BECCI — Mobile UX Strategy

_Branch `claude/mobile-ux` · December 2026_

## Goal
The member portal should feel like an app on a phone. The first screen answers three questions:
**What is my membership status? What do I do next? Where do I do it?**

## Principles applied
| Principle | How it shows up |
|---|---|
| One purpose per screen | Home = membership status + next action; Activities = what is in motion; Discover = opportunities |
| One next action | `HomeHero` carries exactly one primary button; an optional quiet secondary link |
| Low cognitive load | Membership tasks appear once (the hero), not again in "Needs you"; stepper collapsed by default |
| Progressive disclosure | Journey stepper in a `<details>`; Profile & more sheet holds secondary destinations |
| Clear progress and feedback | 7-step stepper with done / current / to-do / blocked (with reason); payment "being confirmed" state |

## Sources
- **UXpeak MCP — used.** Modules read in full: *Home Screens That Feel Senior* (Make Mobile UI Feel Senior) and
  *Activation: The Path From Signup to Stickiness* (Onboarding Playbook). Applied rules: one hero that answers the
  question, real content over upsell, clear readable states, serve the live task first ("sell later, not now"),
  name the activation moment (membership activated) and shorten the path to it.
- Existing BECCI design system (`src/design/*`): navy primary, restrained gold, warm neutrals.

## What changed (implemented)
1. State-driven home hero (`src/lib/home-state.ts`, `src/design/HomeHero.tsx`) — see `BECCI_HOME_SCREEN_STATES.md`.
2. Five-tab bottom bar + Profile & more sheet — see `BECCI_MOBILE_NAVIGATION.md`.
3. Activities hub `/activities` — pending first, empty modules hidden.
4. Notifications grouped Today / Yesterday / This week / Earlier (India time), repeats collapsed (×n).
5. Profile sections: Personal, Profession, **Address (private)**, **Community verification (private)**, **MSME/KYB**,
   Business, Digital presence; completion summary first on phones.
6. Web push for every notification (opt-in, per category), PWA install icons and shortcuts.
7. Birthday greeting (in-app card, notification, branded email; once a year).
8. Member journey funnel in Admin → Analytics.

## Guardrails kept
No new membership journey, no schema change, no invented payment or verification state, no pay prompt for paid or
waived members, no sensitive community/disability data shown publicly, no deploy without approval.
