# BECCI — Performance & Load Test Report

**Test Script:** `scripts/qa-load-test.cjs`  
**Environment:** Local Next.js `15.5.29` **dev server** (`npx next dev -p 3000`) backed by SQLite (`prisma/dev.db`) on an 8 GB RAM Linux VM (`available ~5,666 MB`).  
**Important Caveat:** Production `next start` could not be benchmarked in this sandbox because `next build` is blocked by the `fonts.googleapis.com` network egress restriction. Measurements below reflect single-process dev-server + SQLite performance only — **do not extrapolate directly to production PostgreSQL capacity**.

---

## 1. Progressive Concurrency Measurements (Actual Executed Results)

Client test harness RSS memory: **142 MB**. `next-server` dev process RSS reached **~1,071 MB** during browser compatibility sweeps.

| Route | Concurrency | OK / Total | Error Rate | Wave Wall Time | p50 (ms) | p95 (ms) | Max (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| `/` | 10 | 10 / 10 | 0% | 1,618 ms | 1,599 | 1,611 | 1,611 |
| `/schemes` | 10 | 10 / 10 | 0% | 4,026 ms | 4,002 | 4,025 | 4,025 |
| `/api/communities?state=TG&q=Mud` | 10 | 10 / 10 | 0% | 366 ms | 336 | 365 | 365 |
| `/dashboard` (auth) | 10 | 10 / 10 | 0% | 2,141 ms | 2,127 | 2,141 | 2,141 |
| `/referrals` (auth) | 10 | 10 / 10 | 0% | 1,799 ms | 1,796 | 1,798 | 1,798 |
| `/` | 25 | 25 / 25 | 0% | 3,392 ms | 3,365 | 3,385 | 3,387 |
| `/schemes` | 25 | 25 / 25 | 0% | 9,339 ms | 8,598 | 9,326 | 9,338 |
| `/api/communities?state=TG&q=Mud` | 25 | 25 / 25 | 0% | 514 ms | 481 | 509 | 511 |
| `/dashboard` (auth) | 25 | 25 / 25 | 0% | 8,594 ms | 8,579 | 8,590 | 8,591 |
| `/referrals` (auth) | 25 | 25 / 25 | 0% | 4,118 ms | 4,107 | 4,117 | 4,118 |
| `/` | 50 | 50 / 50 | 0% | 6,821 ms | 6,789 | 6,806 | 6,809 |
| `/schemes` | 50 | 50 / 50 | 0% | 18,934 ms | 15,084 | 15,455 | 18,933 |
| `/api/communities?state=TG&q=Mud` | 50 | 50 / 50 | 0% | 3,818 ms | 3,430 | 3,763 | 3,795 |
| `/dashboard` (auth) | 50 | 50 / 50 | 0% | 9,759 ms | 9,681 | 9,753 | 9,756 |
| `/referrals` (auth) | 50 | 50 / 50 | 0% | 8,708 ms | 8,644 | 8,701 | 8,707 |

---

## 2. Bottlenecks & Recommendations (**M3 — Medium**)
- **`/schemes` Latency:** Reaches **15.46 s (p95)** at 50 concurrent users because `/schemes` dynamically renders the full scheme dataset on every request under SQLite. Consider paginated queries or static/ISR revalidation where appropriate.
- **100-Concurrent-User Wave:** Not executed due to dev-mode SQLite serialization already reaching ~19s at 50 concurrency. Must be benchmarked on a compiled production build (`next start`) against PostgreSQL/Supabase prior to launch.
- **`next dev` Navigation Prefetch Storm:** `<MemberShell>` mounts 10+ Next `<Link>` sidebar entries; consider `prefetch={false}` on secondary sidebar items if client bandwidth/SSR load spikes on mobile.
