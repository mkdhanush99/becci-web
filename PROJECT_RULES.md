# PROJECT_RULES — permanent rules for every agent (Claude Code, Antigravity, humans)

## Before you write code
1. Read `NEXT_SESSION.md`, then `PROJECT_STATUS.md`. Run `git log --oneline -15` and `git diff HEAD~1 --stat` to see what changed since the last session.
2. Continue the task named in `NEXT_SESSION.md`. Do not restart, re-scaffold, redesign or build a parallel implementation.

## Source of truth
- **Visuals:** Figma file `y1VDrC77dlWtHoWtphn4qO` ("BECCI Digital Passport"). Mapping: `docs/figma/FIGMA_TO_CODE.md`. Do not invent screens, colours, fonts or components.
- **Behaviour:** the PRDs plus the client decisions recorded in `DECISIONS.md`. The Figma prototype is the reference for interactions only.
- If Figma and the PRD conflict, record the conflict in `DECISIONS.md` and apply the smallest correction.

## One system
- One Next.js app (`src/app`), one Prisma schema (`prisma/schema.prisma`), one auth (`src/lib/auth.ts`, httpOnly session cookie), one design system (`src/design/*` + tokens in `src/app/globals.css`).
- UI must use `src/design/ui.tsx`, `interactive.tsx` and `flow.tsx`. Never hard-code hex colours; use the tokens (`bg-bg-page`, `text-text-primary`, `t-h1`, …). Add a component only when Figma has one that is not yet built.
- Business logic lives in server actions and `src/lib/*`, never in UI components. Validate on the server, and filter private data on the server.
- Do not modify the public website pages (`/`, `/about`, `/membership`, …) or anything deployed at becci.in.

## Security and privacy (non-negotiable)
- No tokens, OTPs or secrets in localStorage, logs, Git or the client bundle. Secrets come only from env or the secret manager.
- Test OTP `1234` only when `APP_ENV !== "production"` (see `src/lib/bdp.ts`).
- Aadhaar documents, community certificates, DOB, private contacts and residential address are never returned by public APIs or shown on a Passport.
- OTP confirms a mobile number. It is not identity verification. A "Verified" badge needs an actual verification of that type.
- Admin actions must be permission-checked on the server and written to the audit log.
- Do not claim an integration works until it has connected to the real provider.

## Working method
- One module at a time: build → typecheck (`npx tsc --noEmit`) → lint → browser test → commit.
- Small, focused commits on the working branch. Never force-push. Never deploy to member.becci.in or admin.becci.in without approval.
- After each module, update `PROJECT_STATUS.md`, `NEXT_SESSION.md` and, when relevant, `DECISIONS.md`, `API_DATABASE.md` and `docs/figma/FIGMA_TO_CODE.md`.
- Keep the docs short. Do not regenerate long reports.

## Handover (switching between Claude Code and Antigravity)
1. Reach a safe stopping point: the code compiles and nothing is half-written.
2. Run the tests listed in `NEXT_SESSION.md`.
3. Update `NEXT_SESSION.md`: completed, in progress, files, unfinished, blockers, exact next task, tests.
4. Commit and push the working branch. The receiving agent must review `git log` and `git diff` before continuing.
