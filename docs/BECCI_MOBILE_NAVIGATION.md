# BECCI — Mobile Navigation

Below 1024px a bottom tab bar (safe-area aware, 64px + inset) with five destinations:

| Tab | Route | Also lit on |
|---|---|---|
| Home | `/dashboard` | — |
| Discover | `/discover` (Opportunities & Schemes) | `/opportunities`, `/exchange`, `/community` |
| Business | `/biz-connect` | `/businesses`, `/referrals`, `/requirements`, `/invoices`, `/consortiums`, `/partnerships`, `/marketplace`, `/connections`, `/networking` |
| Activities | `/activities` (new; unread message badge) | `/meetings`, `/messages`, `/enquiries`, `/notifications`, `/support`, `/visitors` |
| Profile | opens **Profile & more** sheet | `/profile`, `/passport`, `/settings`, `/certificate`, `/verification`, `/upgrade`, `/apply`, … |

The Profile & more sheet: profile row → Digital ID / Passport / Membership shortcuts → filterable full menu
(every existing destination) → Sign out. The header keeps search, quick create (+), notifications and account.
Desktop (≥1024px) keeps the grouped sidebar. Every tab target is ≥ 44×44px (checked in e2e). No route was removed.
