# BECCI web app (Phase 1 MVP)

Next.js 15 + Prisma. SQLite locally; set `provider = "postgresql"` and a Supabase `DATABASE_URL` for production.

## Run
```bash
npm install
npx prisma db push
npm run seed      # communities, schemes, categories, admin user (ADMIN_MOBILE in .env)
npm run dev
```
Until the Jio DLT header + SMS gateway are live, OTPs print in the **dev server terminal** only (production refuses to send).

## Try the flow
1. `/join` → submit (state Telangana, type 3+ letters of a community) → OTP → **Temporary Member** at `/app`.
2. Log out → `/login` with `ADMIN_MOBILE` (default 9999999999) → `/admin` → open the application → view certificate → *Approve*.
3. Log back in as the applicant → choose a category → **Active**, member number assigned. Directory etc. appear per the category matrix (`/admin/categories`).

## Caste data
Communities (official TG/AP BC + central OBC lists, with synonyms) and the curated scheme list live in `prisma/data/*.json`, generated from `BECCI_Master_Data_Castes_Schemes.xlsx` + `Schemes List.xlsx`. `npm run seed` upserts communities (deactivating names no longer listed) and adds new schemes without overwriting admin edits.

## Member platform (built)
Notifications · profile & per-channel contact privacy · contact requests (approve/reject/block/revoke, 90-day access) ·
invitations with funnel tracking · support tickets (admin replies, priority, first-response time) ·
B2B marketplace (buy/sell/RFQ/partnership, moderation, private enquiries, reporting) ·
Business Networking for Networking Membership (referral lifecycle, value vs volume, one rating per referral, admin-verified business, leaderboard) ·
admin overview · public achievements (verified figures only, names with consent).

## Not built yet
Integrations (SMS gateway keys, Resend key, IDSpay mapping, payments), AI assistant/explanations, one-to-one & mentorship records,
saved schemes, events registration, leadership/wings CMS, version history (schemes, communities), automated tests beyond the self-checks.

## IDSpay Udyam autofill — finish before go-live
`src/lib/idspay.ts` uses a configurable endpoint (`IDSPAY_UDYAM_PATH`), guessed auth headers and tolerant field mapping, because IDSpay's API spec isn't in this repo.
Make one real call from the IDSpay dashboard, save the JSON as `idspay-sample.json` (outside git), then fix the path/headers and pin the field names in `FIELDS`.
Cost guards: format check, 30-day cache per Udyam number, 5 lookups/hour per IP, `IDSPAY_DAILY_CAP` per day. Monthly spend shows on `/admin`.

## Staging (Hostinger)
Live at https://mediumseagreen-llama-724783.hostingersite.com (Business plan, Node 22). Target saved in `.hostinger/site.json`.
- Settings (keys, DB path, site URL) live in Hostinger's Node.js environment variables — not in git.
- Database + uploads: `/home/u433266420/becci-data/` (outside the site folder; survives redeploys). Every build runs `prisma db push` + the idempotent seed.
- Redeploy: `git archive` of `main` → upload as `becci_app.zip` → start Node.js build. Connect GitHub in hPanel (Websites → Manage → Advanced → Git) to auto-deploy on every push.
- `next.config.ts` builds with one worker because shared hosting limits processes per account.

## Registration flow (single application)
`/join` → Manual or Aadhaar (DigiLocker prefill) → one continuous application: Register as (Individual / Business-Company) → personal → address →
community → profession → profession-specific steps → for businesses: **business type decides verification** (Company → CIN · GST-registered → GSTIN ·
unregistered / no GST → Udyam), verified data prefills the business steps → common info → conditional documents → declarations → review →
**mobile OTP** → `BECCI-TMP-000001` + admin review queue (status "Application submitted"). Drafts autosave on the device until OTP.
All steps/fields/conditions live in `src/lib/regform.ts`. Pre-login verification is rate-limited per connection; results cached 30 days.
Local dev: `.env.local` (git-ignored) blanks `SMS_API_KEY` so OTPs print in the terminal.
