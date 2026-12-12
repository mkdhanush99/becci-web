# BECCI Engine integration — Opportunities & Schemes

Branch: `claude/engine-opportunities`. **Not deployed.** Deploy only on explicit approval.

## What it does
- Imports tenders, other opportunities (funding calls, recruitment notices) and the schemes directory from the BECCI Engine
  (`ENGINE_API_BASE_URL`, default `https://becci-api.azurewebsites.net`, public read endpoints, no credentials) into the
  portal database. Members read only the portal copy, so the pages keep working when the Engine is down.
- Member workspace `/discover` ("Opportunities & Schemes", first item under Grow): tabs For You, All Tenders, Government
  Procurement, Telangana Tenders, Andhra Pradesh Tenders, Central Government Tenders, Business Opportunities, Government
  Schemes, Saved. Server-side search, filters (status, state, procurement type, deadline window, buyer/ministry, sector,
  scheme category, source) and pagination (20 per page).
- For You: "Curating Opportunities for You". The "Curating opportunities for you..." indicator shows only while curation
  actually runs on the server (first visit without a cached result, or Refresh). Groups: recommended tenders, procurement
  that fits what the member supplies, schemes, business opportunities, closing soon, new this week, matching products and
  services, based on interests. Every recommendation shows its reason; the profile inputs used are listed.
- Detail `/discover/[id]`: key facts, eligibility as published (placeholders such as "Not stated" are hidden, never
  invented), documents, how to apply, corrigenda, official links (new tab), stored scheme logo and guideline PDFs, "Why
  this may be relevant", and member actions: save, interested / not interested (not interested removes it from For You),
  private note, deadline reminder, report incorrect information, share.
- Saved searches with optional new-match notifications. Recently viewed. Dashboard block "Curating Opportunities for You"
  (top 3). The existing `/opportunities` page, local schemes directory and `/admin/schemes` are unchanged; `/opportunities`
  links to `/discover`.
- Admin `/admin/engine` (capability `masterdata`; auditor view-only): counts per type (total, active, closing in 7 days,
  closed/expired, new this week, missing from source, hidden), latest sync per feed, full sync log with failed records,
  Sync now, records search with hide (reason required) / restore, member reports (resolve / dismiss), curation weights,
  asset health, possible duplicates (same reference number). All admin changes are audited.

## Curation
Weights (admin-configurable, scaled to 100): business category 25, procurement category 20, products/services 20,
geography 15, enterprise type 10, interests 10. Deadline and "new" add a small bonus only once there is a real match.
Schemes for another state are capped below the threshold. Classifications: Strong relevance, Potential relevance, Needs
eligibility review (record has published eligibility conditions), Not enough information (member profile empty).
Relevance is never presented as eligibility. Community is not a ranking factor; community-specific schemes are matched
only for members who gave the optional scheme-matching consent, and the reason says so.

## Storage and sync
Models: EngineRecord, EngineRecordVersion, EngineSyncRun, EngineAsset, EngineInteraction, EngineReport,
EngineSavedSearch, AppSetting (new tables only; existing tables untouched).
- Idempotent: records are upserted by Engine id; a new version is stored only when the content checksum changes
  (volatile fields such as verified_at are ignored).
- Scheme details are fetched only when the Engine's updated_at changes. Assets are downloaded once, verified against the
  Engine SHA-256, stored under `UPLOAD_DIR/engine/`, served from `/api/engine-asset/[id]` (nosniff; SVG sandboxed).
- Records missing from a complete feed get `missingSince` (shown to members as "No longer listed by the source"); nothing
  is deleted. An empty feed is treated as an Engine fault and does not mark anything missing.
- Retries 429/5xx with backoff; a failed page fails the feed (never a partial "complete" list).

## Operations (needed before go-live)
1. Hostinger cron every 6 hours:
   `curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/engine`
   (sync, then deadline reminders and saved-search alerts). Monitoring watches it (job "engine", late after 13 h).
2. Optional env `ENGINE_API_BASE_URL` (defaults to the Azure host); no secret is needed for the public endpoints.
3. The first production sync runs from the cron or Admin › BECCI Engine › Sync now (about 3–5 minutes, mostly scheme
   details and assets).

## Verified counts (local sync against the live Engine, 12 Dec 2026)
| Feed | Fetched | Stored |
|---|---|---|
| Tenders | 404 | 404 |
| Other opportunities | 60 (41 funding, 19 recruitment) | 60 |
| Schemes (incl. expired) | 228 | 228 |
| Scheme assets | 256 files (logos, banners, 20 guideline PDFs) | 256, 0 failures |
Re-run: 0 created, 0 updated, all unchanged. These are the counts the Engine served; they are not a claim that every
tender in India is covered.

## Tests
`scripts/e2e-engine.cjs` (mock Engine on 127.0.0.1:4596, start the server with
`ENGINE_API_BASE_URL=http://127.0.0.1:4596`): sync create / idempotent / update→version 2 / missing kept / asset checksum,
For You reasons and indicator, every tab, search, filters, pagination, detail actions, saved search, reminders sent once,
admin hide/restore/report/weights, roles (auditor read-only, moderator denied), no horizontal overflow at 1440, 1280, 1024,
768, 390, 360. Regression: dashboard, opportunities, admin, exchange, membership pass.

## Limitations
- Tender documents link to the official portals (GeM etc.); they are not mirrored. Scheme assets are mirrored.
- Most GeM tenders publish few eligibility conditions; the page says so instead of guessing.
- Recruitment notices come through the Engine's opportunities feed and appear under Business Opportunities, labelled.
- Engine webhooks are not used yet; freshness depends on the 6-hour cron.
- Saved-search alerts are in-app notifications only (no email/SMS).
