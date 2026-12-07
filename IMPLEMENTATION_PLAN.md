# Implementation Plan (MVP Pilot): Website Audit Software

**Scope:** MVP Pilot — **1 district × 3 categories** (~300 companies), **home page audit only**, **read-only Dashboard + CSV export**.  
**Sources of Truth:** `PRD.md`, `DESIGN.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `AGENTS.md`

---

## Phase 1: Repo & Tooling Setup
- **Size:** Small
- **Antigravity Prompt:** `8` (Setup)
- **Goal:** Initialize the monorepo workspace with TypeScript, linting, test runner, and `.env.example` templates for both runtimes.
- **Features / Tasks:**
  - Create root `package.json` with npm workspaces (`shared`, `client`, `api`, `worker`).
  - Configure shared `tsconfig.base.json` (strict TypeScript, no `any`).
  - Create `.gitignore` (ignoring `.env`, `node_modules`, `dist`, local blocklist cache).
  - Create `server/api/.env.example` and `server/worker/.env.example` with placeholder keys per `API.md` & `ARCHITECTURE.md`.
  - Configure Vitest (or Jest) at root/workspaces for unit and integration tests.
- **Files / Modules Affected:** `package.json`, `tsconfig.base.json`, `.gitignore`, `server/api/.env.example`, `server/worker/.env.example`, `shared/package.json`, `client/package.json`, `server/api/package.json`, `server/worker/package.json`
- **Dependencies / Prerequisites:** None
- **Database / API Changes:** None
- **Tests Required:** Smoke test verifying workspace scripts and TypeScript compilation (`tsc --noEmit`).
- **Completion Criteria:** All 4 workspaces resolve cleanly, TypeScript compiles with zero errors, and `.env.example` files exist for both runtimes.
- **Confirmation Command:** `npm run typecheck && npm test`

---

## Phase 2: `shared/` Package (Constants, Models, Rules, Templates, Validation)
- **Size:** Medium
- **Antigravity Prompt:** `9` (Feature)
- **Goal:** Establish the single source of truth for statuses, issue types, Mongoose schemas, deterministic status classification, plain-English templates, and query validation—with zero runtime-specific dependencies.
- **Decisions Needed Before This Phase:**
  - Confirm slow-loading threshold (`> 3s` = `Slow loading`, `> 6s` = severe in text only) and copyright threshold (`< 2026`).
  - Confirm `audit_reports` retention rule (`unique companyId` latest-only vs. history) from `DATABASE.md`.
- **Features / Tasks:**
  - Define status keys & UI labels (`pending_audit` → `"Not audited yet"`, etc.) and `issueTypes` keys.
  - Define Mongoose schemas & indexes for `District`, `Category`, `Company` (including `issueTypes[]`, `claimedAt`, `auditAttempts`, text index on `name`), `AuditReport`, and `DiscoveryJob`.
  - Implement `statusClassifier.ts` (`no_website`, `pending_audit`, `healthy`, `has_issues`, `critical`, `audit_failed`).
  - Implement `templates.ts` with plain-English template functions (no AI/LLM), including `"likely needs"` wording for load balancer and `"severe"` wording for `> 6s` load time.
  - Implement `filters.ts` validation schemas (ObjectId, enum checks, `q` max 100 chars, `limit` max 50, export cap 2,000).
- **Files / Modules Affected:** `shared/constants/statuses.ts`, `shared/constants/issueTypes.ts`, `shared/models/*.ts`, `shared/rules/statusClassifier.ts`, `shared/rules/templates.ts`, `shared/validation/filters.ts`
- **Dependencies / Prerequisites:** Phase 1
- **Database / API Changes:** Defines all MongoDB Atlas schemas and indexes per `DATABASE.md`.
- **Tests Required:** Unit tests for `statusClassifier.ts` (all 7 check combinations), `templates.ts` (including `> 3s` vs `> 6s` and `"likely needs"`), and `filters.ts`.
- **Completion Criteria:** `shared/` has zero React/Express/Playwright imports and 100% of unit tests pass.
- **Confirmation Command:** `npm test --workspace=shared`

---

## Phase 3: Database Connection, Indexes, Two DB Users & `npm run seed`
- **Size:** Medium
- **Antigravity Prompt:** `10` (Database & Backend)
- **Goal:** Provision MongoDB Atlas with `vercel_readonly` and `worker_readwrite` users, verify indexes, and implement idempotent seeding for the pilot (1 district × 3 categories).
- **Decisions Needed Before This Phase:**
  - Approve MongoDB Atlas network access (`0.0.0.0/0` for Vercel dynamic IPs) paired with a strong password on `vercel_readonly`.
  - Approve the pilot district (with `subAreas`) and 3 category names.
- **Features / Tasks:**
  - Create `vercel_readonly` (`read` role) and `worker_readwrite` (`readWrite` role) in MongoDB Atlas.
  - Implement `server/api/src/db/connect.ts` with `globalThis` connection caching and `maxPoolSize: 5`.
  - Implement `server/worker/src/db/connect.ts` and index sync script.
  - Implement idempotent `server/worker/src/cli/seed.ts` (`npm run seed`) using `bulkWrite` + `upsert: true` for the pilot district (`subAreas`) and 3 categories.
- **Files / Modules Affected:** `server/api/src/db/connect.ts`, `server/worker/src/db/connect.ts`, `server/worker/src/cli/seed.ts`, `server/worker/src/data/seedData.ts`
- **Dependencies / Prerequisites:** Phase 2, MongoDB Atlas cluster created
- **Database / API Changes:** Creates `districts` and `categories` documents and builds all indexes from `DATABASE.md`.
- **Tests Required:** Integration test (or mocked/local Mongo test) verifying `npm run seed` run twice produces the exact same document count (idempotency).
- **Completion Criteria:** Running `npm run seed` twice creates 1 district and 3 categories with no duplicates; `vercel_readonly` fails if a write is attempted.
- **Confirmation Command:** `npm run seed --workspace=server/worker && npm run seed --workspace=server/worker`

---

## Phase 4: Worker Discovery (Places Client, Quota Counter, Dedupe & First Real API Call)
- **Size:** Medium
- **Antigravity Prompt:** `13` (External API Integration)
- **Goal:** Build `npm run discover` to query Google Places API (New) Text Search (Enterprise), track quota in `discovery_jobs`, deduplicate by `placeId`, and segment `no_website` vs `pending_audit`.
- **Decisions Needed Before This Phase:**
  - Approve Google Cloud account with billing enabled (Pilot = ₹0).
  - Confirm Google Places terms allow storing and displaying Places data on an internal link-only site.
- **Features / Tasks:**
  - Build `placesClient.ts` with `10s` timeout, retry on transient `5xx`, and sub-area pagination until 100+ unique companies are found.
  - Log every Places request in `discovery_jobs.placesRequestsUsed` and print monthly usage to CLI/logs; halt immediately on `403`/`429` quota errors.
  - Implement `discover.ts` CLI (`npm run discover -- --district "..." --category "..."`) to upsert `companies` by `placeId` and set `status` (`no_website` or `pending_audit`).
  - **First Real API Call Task (Manual Gate):** *Only after mocked tests pass and quota counter logging is verified*, run **one single small discovery request** (e.g., 1 sub-area, max 1–2 pages) against the live Places API to verify field mapping (`websiteUri`, `nationalPhoneNumber`, `placeId`) and confirm `discovery_jobs` increments `placesRequestsUsed` accurately.
- **Files / Modules Affected:** `server/worker/src/services/placesClient.ts`, `server/worker/src/cli/discover.ts`
- **Dependencies / Prerequisites:** Phase 3
- **Database / API Changes:** Writes to `companies` and `discovery_jobs`.
- **Tests Required:** Mocked unit/integration tests for `placesClient.ts` (pagination, deduplication by `placeId`, `no_website` vs `pending_audit` split, quota counter increment, `429` halt). **Never call live Places API in automated tests.**
- **Completion Criteria:** All mocked discovery tests pass; the single manual "first real API call" succeeds and logs exact request count in `discovery_jobs`.
- **Confirmation Command:** `npm test --workspace=server/worker -- placesClient`

---

## Phase 5: Audit Queue (Atomic Claim, Stale Release, Max 3 Attempts)
- **Size:** Small
- **Antigravity Prompt:** `10` (Database & Backend)
- **Goal:** Implement the MongoDB-backed job queue on `companies` with concurrency `8`, stale-claim recovery (`> 10 min`), and a `3`-attempt failure cap.
- **Features / Tasks:**
  - Implement atomic `findOneAndUpdate` claim query (`status: "pending_audit"`, `auditAttempts < 3`, `claimedAt == null || claimedAt < now - 10m`).
  - Set `claimedAt: new Date()` and `$inc: { auditAttempts: 1 }` on claim.
  - Mark companies reaching 3 failed attempts as `status: "audit_failed"`.
  - Implement worker pool runner (`AUDIT_CONCURRENCY = 8`) for `npm run audit -- --pending`.
- **Files / Modules Affected:** `server/worker/src/queue/auditQueue.ts`, `server/worker/src/cli/audit.ts`
- **Dependencies / Prerequisites:** Phase 3
- **Database / API Changes:** Uses `claimedAt` and `auditAttempts` on `companies` and `{ status: 1, claimedAt: 1, auditAttempts: 1 }` index.
- **Tests Required:** Unit/integration tests verifying atomic claim prevents double-claiming, stale claims (`> 10 min`) are reclaimed, and 3 failures transition to `audit_failed`.
- **Completion Criteria:** Queue runner processes mock jobs concurrently up to `AUDIT_CONCURRENCY` without double-processing.
- **Confirmation Command:** `npm test --workspace=server/worker -- auditQueue`

---

## Phase 6: Website Auditors (One by One, Mocked Tests Each)

### Task 6a: HTTP / SSL Reachability Checker
- **Size:** Small | **Antigravity Prompt:** `9` (Feature)
- **Goal:** Check HTTP status (`404`, `502`, `4xx`/`5xx`), DNS failures, timeouts, and SSL validity with up to 2 retries.
- **Files:** `server/worker/src/auditors/httpChecker.ts`
- **Dependencies:** Phase 2, Phase 5
- **DB/API Changes:** None (returns structured `reachability` check result)
- **Tests Required:** Mocked HTTP/TLS tests for `200`, `404`, `502`, timeout, expired SSL, and retry-then-pass.
- **Confirmation Command:** `npm test --workspace=server/worker -- httpChecker`

### Task 6b: Headless Browser Load & Footer Copyright Year Checker
- **Size:** Medium | **Antigravity Prompt:** `9` (Feature)
- **Goal:** Open home page in Playwright/Puppeteer (`finally` cleanup guaranteed), record failed assets, console errors, TTFB, total load time, and footer copyright year (`< 2026`).
- **Decisions Needed:** Confirm slow-loading (`> 3s` / `> 6s`) and copyright (`< 2026`) thresholds.
- **Files:** `server/worker/src/auditors/browserChecker.ts`
- **Dependencies:** Phase 2, Phase 5
- **DB/API Changes:** None (returns `incompleteLoading`, `slowLoading` timings, and `copyright` check results)
- **Tests Required:** Mocked browser/HTML fixture tests for failed images/scripts, console errors, `> 3s` and `> 6s` load times, footer year `2019`, and missing footer year (`Not found`).
- **Confirmation Command:** `npm test --workspace=server/worker -- browserChecker`

### Task 6c: Local Lighthouse Performance Runner
- **Size:** Small | **Antigravity Prompt:** `9` (Feature)
- **Goal:** Run Lighthouse locally on the server against the home page to capture performance score at ₹0 API cost.
- **Files:** `server/worker/src/auditors/lighthouseRunner.ts`
- **Dependencies:** Task 6b
- **DB/API Changes:** None (augments `slowLoading.lighthouseScore`)
- **Tests Required:** Mocked Lighthouse runner test verifying score extraction and graceful fallback on Lighthouse timeout/error.
- **Confirmation Command:** `npm test --workspace=server/worker -- lighthouseRunner`

### Task 6d: Home Page Broken Links Checker
- **Size:** Small | **Antigravity Prompt:** `9` (Feature)
- **Goal:** Extract `<a href>` links from the home page and issue gentle sequential HTTP HEAD/GET requests with explicit timeouts to detect broken links (`404`/`5xx`/timeout).
- **Files:** `server/worker/src/auditors/linkChecker.ts`
- **Dependencies:** Task 6b
- **DB/API Changes:** None (returns `brokenLinks` check result)
- **Tests Required:** Mocked HTTP tests for valid links, `404` links, timeouts, and skipping `mailto:`/`tel:`/`javascript:` links.
- **Confirmation Command:** `npm test --workspace=server/worker -- linkChecker`

### Task 6e: Load Balancer Estimator
- **Size:** Small | **Antigravity Prompt:** `9` (Feature)
- **Goal:** Inspect response headers/DNS for existing CDN/load balancer and run **10 parallel requests** (`LOAD_BALANCER_PARALLEL_REQUESTS = 10`) to estimate whether the site **"likely needs"** a load balancer.
- **Decisions Needed:** Confirm 10 parallel requests is approved against external business sites.
- **Files:** `server/worker/src/auditors/loadBalancerEstimator.ts`
- **Dependencies:** Task 6a
- **DB/API Changes:** None (returns `loadBalancer` check result)
- **Tests Required:** Mocked parallel request tests verifying CDN detection (e.g., Cloudflare header), slowdown/5xx scoring, strict `10`-request cap, and `"likely needs"` wording.
- **Confirmation Command:** `npm test --workspace=server/worker -- loadBalancerEstimator`

### Task 6f: Malware Local Scanner + Web Risk Confirmation
- **Size:** Medium | **Antigravity Prompt:** `13` (External API Integration)
- **Goal:** Sync free public blocklists locally (`blocklistSync.ts`), scan home page links & DOM heuristics (hidden iframes, obfuscated scripts, suspicious redirects), and call **Google Web Risk Lookup API** *only* for `Suspected` sites.
- **Files:** `server/worker/src/services/blocklistSync.ts`, `server/worker/src/services/webRiskClient.ts`, `server/worker/src/auditors/malwareScanner.ts`
- **Dependencies:** Task 6b, Phase 4 (Google API env setup)
- **DB/API Changes:** None (returns `malware` check result)
- **Tests Required:** Mocked tests verifying clean sites never call Web Risk API, `Suspected` sites call mocked Web Risk API and upgrade to `Confirmed Malware` when flagged, and Web Risk outages fall back to `Suspected`. **Never call live Web Risk API in tests.**
- **Confirmation Command:** `npm test --workspace=server/worker -- malwareScanner`

---

## Phase 7: Combining Results into Status, `mainIssue`, `issueTypes` & `audit_reports`
- **Size:** Small
- **Antigravity Prompt:** `10` (Database & Backend)
- **Goal:** Wire all 6 auditors into `auditQueue.ts`, compute final `status`, `mainIssue`, `issueTypes[]`, and plain-English explanations via `shared/`, and persist `audit_reports` + `companies` updates atomically.
- **Decisions Needed Before This Phase:** Confirm `audit_reports` latest-only (`companyId` unique upsert) vs. history.
- **Features / Tasks:**
  - Orchestrate auditors 6a–6f per company inside `auditQueue.ts`.
  - Pass check results to `shared/rules/statusClassifier.ts` and `templates.ts`.
  - Upsert `audit_reports` and update `companies` (`status`, `mainIssue`, `issueTypes[]`, `lastAuditedAt`, `claimedAt: null`).
- **Files / Modules Affected:** `server/worker/src/queue/auditQueue.ts`, `server/worker/src/cli/audit.ts`
- **Dependencies / Prerequisites:** Phase 5, Tasks 6a–6f
- **Database / API Changes:** Writes `audit_reports` and updates `companies`.
- **Tests Required:** End-to-end mocked worker test verifying a company transitions from `pending_audit` to `critical`/`has_issues`/`healthy` with matching `issueTypes[]` and `lastAuditedAt`.
- **Completion Criteria:** Mocked full-pipeline audit test passes and populates both `companies` and `audit_reports` accurately.
- **Confirmation Command:** `npm test --workspace=server/worker`

---

## Phase 8: Read-Only API (`server/api/`) with Validation, Caching & CSV Export
- **Size:** Medium
- **Antigravity Prompt:** `10` (Database & Backend)
- **Goal:** Build the Express read-only `GET` API for Vercel using `vercel_readonly`, enforcing `{ data, meta }` / `{ error: { code, message } }`, `noindex` headers, rate limiting, `Cache-Control`, and capped CSV export.
- **Decisions Needed Before This Phase:** Confirm internal policy on displaying business phone/address data and bulk CSV downloads.
- **Features / Tasks:**
  - Implement `readOnlyGuard.ts` (`405` on non-`GET`), `validateQuery.ts` (`400` on invalid filters/IDs/`limit > 50`/`q > 100`), `rateLimit.ts` (best-effort in-memory, stricter on export), and `X-Robots-Tag: noindex, nofollow`.
  - Implement `GET /api/health`, `/api/filters`, `/api/companies/summary` (`Cache-Control: s-maxage=60, stale-while-revalidate`), `/api/companies` (reads only `companies`), `/api/companies/:id/report`, and `/api/export/csv` (max `2,000` rows + CSV formula-injection neutralization).
- **Files / Modules Affected:** `server/api/src/index.ts`, `server/api/src/middleware/*.ts`, `server/api/src/routes/*.ts`, `server/api/vercel.json`
- **Dependencies / Prerequisites:** Phase 2, Phase 3
- **Database / API Changes:** Exposes all MVP `GET` endpoints from `API.md`.
- **Tests Required:** API integration tests (Supertest) for `405` on `POST`/`DELETE`, `400` on invalid params/`limit=51`, `404` on missing report, `200` on all endpoints, `X-Robots-Tag` header, CSV formula escaping (`=`, `+`, `-`, `@`), and 2,000-row export cap.
- **Completion Criteria:** All API integration tests pass; zero write routes exist.
- **Confirmation Command:** `npm test --workspace=server/api`

---

## Phase 9: React Client Screens (`client/`)
- **Size:** Large
- **Antigravity Prompt:** `9` (Feature)
- **Goal:** Build the 5 read-only screens (`Dashboard`, `Companies`, `No Website`, `Audit Reports`, `Export`) and `AuditDrawer` per `DESIGN.md`, consuming `shared/` labels and `server/api/` endpoints.
- **Features / Tasks:**
  - App shell (`Sidebar`, responsive mobile drawer, `robots.txt` + `<meta name="robots" content="noindex, nofollow">`).
  - Shared components: `StatusBadge` (mapping `pending_audit` → `"Not audited yet"`), `KpiCard`, `FilterBar` (District, Category, Status, Issue Type, debounced 300ms Search, Reset Filters, URL query sync), `DataTable` (showing `"Last audited: <date>"` on audited rows), and `AuditDrawer` (showing `"Last audited: <date>"` and all 7 checks).
  - Pages: `Dashboard` (`/` with motto in header), `Companies` (`/companies`), `NoWebsite` (`/no-website`), `AuditReports` (`/reports`), `Export` (`/export` with preview count and CSV download).
  - Loading skeletons, empty states, and `429`/`503`/network error banners.
- **Files / Modules Affected:** `client/index.html`, `client/public/robots.txt`, `client/src/components/*.tsx`, `client/src/pages/*.tsx`, `client/src/api/*.ts`
- **Dependencies / Prerequisites:** Phase 2, Phase 8
- **Database / API Changes:** Consumes `server/api/` `GET` endpoints.
- **Tests Required:** Component/UI tests for `StatusBadge` (`"Not audited yet"`), `DataTable` (`"Last audited: <date>"`), `FilterBar`, and `AuditDrawer` rendering without `dangerouslySetInnerHTML`.
- **Completion Criteria:** Production build succeeds (`vite build`), all 5 routes render cleanly across desktop/mobile, and UI tests pass.
- **Confirmation Command:** `npm run build --workspace=client && npm test --workspace=client`

---

## Phase 10: Pilot Run & End-to-End Verification
- **Size:** Medium
- **Antigravity Prompt:** `14` (Testing)
- **Goal:** Execute the MVP pilot (**1 district × 3 categories**, ~300 companies) from the developer machine against MongoDB Atlas and verify all data end-to-end in the UI.
- **Features / Tasks:**
  - Run `npm run seed`.
  - Run `npm run discover` for 1 district × 3 categories (~15 Places API requests = ₹0).
  - Run `npm run audit -- --pending` against discovered websites.
  - Verify KPI counts, filters (`District`, `Category`, `Status` including `Not audited yet`, `Issue Type`, `Search`), `"Last audited: <date>"`, Audit Detail Drawer, and CSV export locally against the API.
- **Files / Modules Affected:** None (execution & verification against `server/worker/`, `server/api/`, `client/`)
- **Dependencies / Prerequisites:** Phases 4, 7, 8, 9
- **Database / API Changes:** Populates pilot dataset (~300 companies, ~150 audit reports) in MongoDB Atlas.
- **Tests Required:** Manual end-to-end pilot checklist + verify `discovery_jobs` shows ~15 Places requests (₹0 cost) and ≥95% audit completion rate.
- **Completion Criteria:** ~300 unique companies discovered with 0 duplicate `placeId`s, websites audited, and CSV exports cleanly in `< 30s`.
- **Confirmation Command:** `npm run discover -- --district "<PilotDistrict>" --category "<PilotCategory>" && npm run audit -- --pending`

---

## Phase 11: Vercel Deployment (`noindex` & Read-Only DB User)
- **Size:** Small
- **Antigravity Prompt:** `18` (Deployment)
- **Goal:** Deploy `client/` and `server/api/` to Vercel with `vercel_readonly` credentials, `noindex` enforcement, and HTTPS.
- **Decisions Needed Before This Phase:** Confirm link-only access is acceptable (or whether to enable Vercel Password Protection).
- **Features / Tasks:**
  - Configure Vercel project environment variables (`MONGODB_URI` with `vercel_readonly`, `MAX_PAGE_SIZE=50`, `MAX_EXPORT_ROWS=2000`, `ALLOWED_ORIGIN`).
  - Verify zero Google API keys and zero `server/worker/` code on Vercel.
  - Deploy and verify `GET /api/health`, `/robots.txt`, `X-Robots-Tag: noindex, nofollow` response header, and Dashboard rendering with pilot data.
- **Files / Modules Affected:** `server/api/vercel.json`, Vercel project settings
- **Dependencies / Prerequisites:** Phase 10
- **Database / API Changes:** Connects Vercel `server/api/` to MongoDB Atlas via `vercel_readonly`.
- **Tests Required:** Live smoke checks against the deployed Vercel URL (`GET /api/health` → `200`, `POST /api/companies` → `405`, `X-Robots-Tag` header present).
- **Completion Criteria:** Manager can open the Vercel HTTPS link, filter pilot data, view audit details, and download CSV.
- **Confirmation Command:** `curl -I https://<vercel-domain>/api/health && curl -X POST https://<vercel-domain>/api/companies`

---

## Phase 12: Final QA & Security Review
- **Size:** Small
- **Antigravity Prompt:** `16` (Security) & `17` (Review)
- **Goal:** Perform a final security, runtime-boundary, and `AGENTS.md` compliance audit before handing the Vercel link to the manager.
- **Features / Tasks:**
  - Verify no `.env` files or secrets exist in git history; verify `server/api/` and `client/` have zero imports from `server/worker/`.
  - Verify CSV formula injection neutralization (`=`, `+`, `-`, `@`) on exported CSVs.
  - Verify `400`, `404`, `405`, `429`, `503` responses leak zero stack traces or DB internals.
  - Run full test suite across `shared/`, `server/api/`, `server/worker/`, and `client/`.
- **Files / Modules Affected:** Any fixes identified during review
- **Dependencies / Prerequisites:** Phase 11
- **Database / API Changes:** None
- **Tests Required:** Full workspace test suite + `npm run typecheck`.
- **Completion Criteria:** Zero security or boundary violations; all automated tests pass.
- **Confirmation Command:** `npm run typecheck && npm test`

---

  - Home page link checker (`linkChecker.ts`) also records HTTPS `link_ssl` certificate errors (`Has issues`).
  - `browserChecker.ts` + `developerCreditExtractor.ts` + `platformDetector.ts` extract information-only `developerName`/`developerUrl` and `platform`/`isGenericPlatform`.
  - API derives `"Checking..."` (`checking`) for active claims, maps `audit_failed` → `"Couldn't check"`, and supports `developer`, `hideGenericPlatforms`, and `link_ssl` filters plus `Developer` and `Platform` CSV columns.

## Post-MVP (Out of Scope for Pilot — Future Phases, No Tasks Planned)
- **Excel (`.xlsx`) Export:** Add `GET /api/export/xlsx` using `exceljs` with the same 2,000-row cap and rate limit.
- **Full Category & District Scale:** Expand `npm run seed` and discovery runs to **50+ categories** and **all 38 Tamil Nadu districts** (or all of India), upgrading MongoDB Atlas from M0 Free Tier to a paid tier (**M10+**) before exceeding 512 MB.

---

## Recommended First Task
Start with **Phase 1: Repo & Tooling Setup** (Antigravity Prompt `8`) to initialize the npm workspaces (`shared/`, `client/`, `server/api/`, `server/worker/`), strict TypeScript config, test runner, and `.env.example` files.
