# BECCI — Responsive Design System Notes

Tokens (`src/app/globals.css`): navy `--color-action-primary` / `--color-bg-inverse #081A30`, signature gold
`#C6A15B` used sparingly (rules, birthday card border), warm neutrals (`#F7F5EF` page), text primary `#121826`.

## Components added
- `HomeHero` — status pill, serif title, body, optional reason panel (D), amounts table (E), progress line (A/C),
  full-width 48px primary button on phones, quiet secondary link, collapsible stepper.
- `PushPrompt` — dismissible, once per device.
- Activities rows — 56px rows, icon tile, status pill hidden on phones (group heading carries the label).
- Email `card()` block — greeting card panel for transactional email.

## Mobile interaction rules applied
44–48px targets (tabs, chips raised from 36px to 44px, CTAs 48px), no hover-only actions, sticky bottom bar with
safe-area padding, bottom sheets for secondary navigation, reduced motion respected (stepper chevron), no
horizontal scroll at 320–1920px (checked), no glassmorphism or heavy gradients, no metric-card overload on Home.
