# Module integration queue
Owner of architecture and integration: Claude Code (senior engineer). External packages are built to a brief in this folder and then adopted. They are never rebuilt in parallel.

| # | Module | Brief | Built by | Status | Notes |
|---|---|---|---|---|---|
| 1 | Digital Passport — presentation (S0–S6 views) | `PASSPORT_BRIEF.md` | ChatGPT (UI), Astra (assets) | **Brief issued — awaiting package** | Back-end done (`src/lib/passport*.ts`, `/api/passport/*`). At adoption: delete `passport.stub.ts`; pages call `getPassportView` and switch on `PassportLookup.kind`; wire share/regenerate/config to `src/lib/passport-actions.ts`, QR download to `/api/passport/qr` |
| 2 | Email templates (Resend): registration, status, correction, approval, security | — | Astra/ChatGPT | Proposed | No Figma frames. Brief to follow |
| 3 | Admin verification centre (no Figma frame; extends U3/U5 patterns) | — | ChatGPT | Proposed | After admin U0–U7 lands |
| 4 | Illustrations for empty states + Passport cover pattern | — | Astra | Proposed | SVG, tokens only |

Statuses: Proposed → Brief issued → Package delivered → In review (conflicts listed) → Adopted (commit hash) → Verified (tests).

## Adoption checklist (for every package)
1. Unpack into `packages-inbox/<module>/` (git-ignored). Diff it against the brief's file list.
2. Reject anything that adds dependencies, tokens, fonts or colours, or edits a protected file. Request the minimum correction.
3. Move the files to the paths in the brief. Wire them to the real services. Run `npx tsc --noEmit`, lint, and the module's acceptance script plus all existing e2e scripts.
4. Update this table, `PROJECT_STATUS.md`, `NEXT_SESSION.md` and `docs/figma/FIGMA_TO_CODE.md`.
