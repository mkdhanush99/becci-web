# BECCI member design language (approval round)

Applied to the three approval screens: **onboarding roles** (`/onboarding/profession`), **dashboard** (`/dashboard`) and **scheme detail** (`/opportunities/[id]`). The rest of the portal is unchanged until approval.

## References
The saved Mobbin items are marketing-site sections (Remote, X Money, Tines); there are no app screens or flows. Principles taken from them:
- Bold, short headlines with tight leading.
- Thin-bordered white cards with generous radius.
- One dark primary button with an arrow, outline secondary.
- Large numerals for stats.
- Labels above fields.

Their branding, purple and lime gradients and illustrations are not used.

## Palette (only these)
| Colour | Hex |
|---|---|
| Midnight Blue | #081A30 |
| Deep Royal | #10365C |
| Sapphire | #174A78 |
| Champagne Gold | #C6A15B |
| Muted Gold | #A9874C |
| Warm Ivory | #F7F5EF |
| Silver Blue | #D9E2EC |
| Secondary Text | #AAB8C8 |

- Status colours (success, warning, error) stay for state only, always with an icon and text.
- Gold marks selection, the next action and verified state. It is never used as a page fill.

## Type
- **Family:** Onest for everything. The serif stays only on the Passport document (`[data-passport-doc]`).
- **Page title** (`.page-title`, `.flow-title`): 30–32 px on mobile, 44 px on desktop, weight 400, Deep Royal, with a 48 px gold rule under it.
- **Section title** (`.sec-title`): 18/26, weight 500. Overline labels (`t-overline`, Sapphire) head content cards.
- **Numbers** (`.num`): Onest 500, tabular.

## Components
- **Buttons** (`Button`, `btnClass`):
  - Shape: pill, minimum 48 px tall.
  - States: hover darkens, press scales to 0.98, disabled fades to 40%.
  - `loading` shows a spinner and disables the button.
  - Only one primary button per view.
- **Selection card** (`SelectionCard`, `SelectionGroup`, `RoleCard`):
  - Layout: icon tile, title and description, round check.
  - Hover: 2 px lift.
  - Selected: Champagne Gold border, the icon tile turns Midnight with a gold glyph, and the check draws in.
  - Keyboard: Space/Enter toggles; arrow keys move between cards.
  - Accessibility: `role=checkbox` for multi-select and `radio` for single choice; a 64 px minimum target.
  - `.sel-reveal` opens only the next relevant content.
- **Action tile** (`.act-tile`): the same icon tile and height for every shortcut, with a 2 px lift on hover.
- **Cards** (`Card`): 16 px radius, Silver Blue hairline, soft shadow.

## Motion
- Transform and opacity only, 160–260 ms, ease-out. Nothing bounces, flashes or loops.
- `prefers-reduced-motion`: all transitions are removed, and selection still reads through the border, colour and check.

## Screen structure
Page purpose → member information → one main action → supporting information → secondary actions.
- **Dashboard:** the hero carries the first real "needs your attention" step as a single gold action. Nothing is shown when there is no step.
- **Scheme detail:** the benefit comes first, then a sticky Apply rail on desktop (Apply on official portal first, then save, share and the eligibility check), then eligibility and the disclaimer. On mobile the Apply card follows the benefit.

## Screenshots
`docs/screenshots/unified-design/` holds each screen at 1920, 1440, 1024, 390 and 360, plus the selected state of onboarding. Regenerate them with `node scripts/shots-approval.cjs <dir>`.
