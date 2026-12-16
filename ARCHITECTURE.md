# System Architecture: Website Audit Software

**Product:** Website Audit Software (Internal Read-Only Tool)  
**Sources of Truth:** `PRD.md`, `DESIGN.md`  
**Architecture Style:** Single-repository modular monolith split across two isolated runtimes sharing one MongoDB Atlas database.

---

## 1. Recommended Tech Stack & Reasoning

| Layer | Choice | Reasoning |
| :--- | :--- | :--- |
| **Frontend (`client/`)** | **React + Vite + TypeScript** | Fast static build for Vercel CDN; strict typing shared with `shared/` constants and status labels. |
| **Styling** | **Tailwind CSS** | Directly implements `DESIGN.md` tokens (colors, spacing, tabular-nums, responsive breakpoints) with zero runtime overhead. |
| **Read-Only API (`server/api/`)** | **Node.js + Express (Vercel Serverless)** | Familiar MERN stack; lightweight `GET`-only REST endpoints packaged as Vercel serverless functions with minimal cold-start footprint. |
| **Database** | **MongoDB Atlas** | Managed document store well suited for nested audit check results (`audit_reports`), array indexing (`issueTypes`), and text search (`companies.name`). |
| **ODM / Driver** | **Mongoose (shared schemas)** | Single schema definition in `shared/` guarantees both `server/api/` and `server/worker/` agree on fields, indexes, and enums. |
| **Worker Runtime (`server/worker/`)** | **Node.js + TypeScript CLI** | Runs long-lived discovery (`npm run discover`) and audit (`npm run audit`) processes on a company server without serverless timeouts. |
| **Headless Browser & Speed** | **Playwright (or Puppeteer) + `lighthouse` CLI/Node** | Self-hosted headless Chromium captures failed network assets, console errors, TTFB, total load time, footer copyright year, and Lighthouse performance scores at ₹0 API cost. |
| **Background Job Queue** | **MongoDB-backed queue (atomic `findOneAndUpdate` on `companies`)** | **Chosen over Redis + BullMQ** to avoid extra infrastructure. Eliminates provisioning, securing, and monitoring a Redis instance while surviving worker restarts and easily handling 8 concurrent audits on one server. |
| **CSV / Excel Export** | **`json2csv` (MVP) / `exceljs` (v1)** | Streams or formats capped query results cleanly within Vercel serverless memory and timeout limits. |

---

## 2. Frontend & Backend Architecture

The system is strictly split into **two independent runtimes** that never execute on each other's infrastructure:

1. **Runtime 1 — Presentation & Read-Only API (Vercel)**
   - **React SPA (`client/`):** Deployed as a Vercel project (Root Directory: `client`). Served from Vercel's edge CDN. Renders the 5 read-only screens (`/`, `/companies`, `/no-website`, `/reports`, `/export`) and the Audit Detail Drawer.
   - **Read-Only Express API (`server/api/`):** Deployed as a separate Vercel project (Root Directory: `server/api`) running as Vercel serverless functions. Exposes only `GET` endpoints for dashboard KPIs, filtered company lists, single audit reports, filter metadata (districts/categories), and capped CSV/Excel exports.
   - **Zero Secrets / Zero Write Access:** Holds no Google API keys and connects to MongoDB Atlas using a **read-only** database user.

2. **Runtime 2 — Data Collection & Audit Worker (Company Server / Pilot Dev Machine)**
   - **CLI Scripts & Worker Trigger Server (`server/worker/`):** Executed via CLI (`npm run seed`, `npm run discover`, `npm run audit`) or via the worker HTTP trigger server (`npm run dev` / port `3002`, proxied at `/worker-api` in Vite dev) for live `"Audit websites"` search and `"Force Refresh"`. Nothing from `server/worker/` runs on Vercel.
   - **Discovery Engine:** Calls Google Places API (New), paginates sub-areas, deduplicates by `placeId`, and writes companies (`no_website` or `pending_audit`) plus run logs (`discovery_jobs`) to MongoDB Atlas.
   - **Audit Worker Pool:** Runs up to **8 concurrent audits** across different domains using headless Chrome, Lighthouse, HTTP checks, and local malware blocklists, calling Google Web Risk API only to confirm locally flagged sites.

---

## 3. Data Flow

### 3.1 Seed Flow (Runtime 2)
1. Before discovery, a team operator runs: `npm run seed`.
2. Worker loads the configured districts (with `subAreas`) and categories into MongoDB Atlas (`districts` and `categories` collections) idempotently.

### 3.2 Discovery Flow (Runtime 2)
1. Team operator runs: `npm run discover -- --district "Tiruchirappalli" --category "Dental clinics"`.
2. Worker loads the district's `subAreas` from MongoDB Atlas and queries **Google Places API (New) — Text Search (Enterprise)**.
3. Worker deduplicates results by `placeId` until 100+ unique companies are collected (or sub-areas are exhausted).
4. Companies without `websiteUri` are saved with `status: "no_website"`. Companies with `websiteUri` are saved with `status: "pending_audit"`, `auditAttempts: 0`, and `claimedAt: null`.
5. Run summary (`placesRequestsUsed`, `companiesFound`, `newCompaniesAdded`) is logged to `discovery_jobs` and printed to CLI/logs.

### 3.3 Website Audit Flow (Runtime 2)
1. Team operator runs: `npm run audit -- --pending`.
2. Worker pool (concurrency = 8, distinct domains) atomically claims `pending_audit` companies from MongoDB Atlas using `findOneAndUpdate`, setting `claimedAt` to the current timestamp and incrementing `auditAttempts`. Claims older than **10 minutes** are automatically released and retried; after a **maximum of 3 attempts**, the audit is marked as failed.
3. For each website's **home page**, the worker executes sequentially (with up to 2 retries on transient blocks):
   - HTTP/SSL reachability check (`404`, `502`, timeouts, expired SSL).
   - Headless Chrome load: failed assets, console errors, TTFB, total load time (`> 3s` = `Slow loading`, `> 6s` = severe in explanation text only), and footer copyright year.
   - Local Lighthouse run for performance score.
   - Home page link extraction + HTTP HEAD/GET check for broken links.
   - Load balancer heuristic: header/DNS inspection + burst of **10 parallel requests**.
   - Malware screening: local free blocklist + DOM heuristics → if `Suspected`, confirm via **Google Web Risk Lookup API**.
4. `shared/` rules engine computes `overallStatus` (`healthy`, `has_issues`, `critical`), `mainIssue`, `issueTypes[]`, and deterministic plain-English explanations.
5. Worker writes the full document to `audit_reports` and updates the parent `companies` document (`status`, `mainIssue`, `issueTypes`, `lastAuditedAt`, clearing `claimedAt`).

### 3.4 Read-Only Dashboard & Export Flow (Runtime 1)
1. Internal viewer opens the Vercel link and applies filters (`District`, `Category`, `Status` including `Not audited yet`, `Issue Type`, `Search`).
2. React client sends `GET` requests with validated query parameters to the Vercel Express API.
3. Vercel API queries MongoDB Atlas (using cached counts for KPIs and indexed queries on `companies` for the table—never joining `audit_reports` for list/filter views).
4. Clicking an audited row fetches `GET /api/companies/:id/report` to populate the Audit Detail Drawer with `"Last audited: <date>"` and all 7 check explanations.
5. Clicking Export calls `GET /api/export/csv`, which streams up to the maximum export row cap.

---

## 4. Folder Structure

One monorepo with clear boundaries between the four top-level packages:

```text
web_audit/
├── package.json                  # Workspace scripts & shared dev dependencies
├── PRD.md
├── DESIGN.md
├── ARCHITECTURE.md
├── shared/                       # Shared across server/api/ and server/worker/ (no runtime-specific deps)
│   ├── constants/
│   │   ├── statuses.ts           # Status enums & display labels ("Not audited yet", etc.)
│   │   └── issueTypes.ts         # Issue type keys ("slow_loading", "http_502", etc.)
│   ├── models/                   # Mongoose schemas & indexes (District, Category, Company, AuditReport, DiscoveryJob)
│   ├── rules/
│   │   ├── statusClassifier.ts   # Deterministic Healthy / Has issues / Critical logic
│   │   └── templates.ts          # Plain-English explanation template functions
│   └── validation/
│       └── filters.ts            # Shared filter & pagination schemas
├── client/                       # Runtime 1: React + Vite SPA (Vercel Static, Root Directory: client)
│   ├── public/
│   │   └── robots.txt            # Disallow: / (noindex enforcement)
│   ├── index.html                # Includes <meta name="robots" content="noindex, nofollow">
│   └── src/
│       ├── api/                  # Typed GET fetchers
│       ├── components/           # Sidebar, KpiCard, StatusBadge, FilterBar, DataTable, AuditDrawer
│       ├── pages/                # Dashboard, Companies, NoWebsite, AuditReports, Export
│       └── App.tsx
└── server/
    ├── api/                      # Runtime 1: Read-Only Express Serverless API (Vercel, Root Directory: server/api)
    │   ├── vercel.json           # Serverless routing & X-Robots-Tag: noindex headers
    │   └── src/
    │       ├── db/
    │       │   └── connect.ts    # Serverless MongoDB connection reuse (globalThis cache)
    │       ├── middleware/
    │       │   ├── rateLimit.ts  # General + stricter export rate limiters
    │       │   ├── validateQuery.ts # Strict filter, page size & export cap validation
    │       │   └── readOnlyGuard.ts # Rejects any non-GET method (405 Method Not Allowed)
    │       ├── routes/           # GET /health, /filters, /companies, /companies/:id/report, /export/csv
    │       └── index.ts          # Express app export for Vercel serverless handler
    └── worker/                   # Runtime 2: CLI & Audit Engine (Company Server Only — never on Vercel)
        └── src/
            ├── cli/
            │   ├── seed.ts       # Entrypoint: npm run seed (loads districts with sub-areas & categories)
            │   ├── discover.ts   # Entrypoint: npm run discover -- --district ... --category ...
            │   └── audit.ts      # Entrypoint: npm run audit -- --pending
            ├── services/
            │   ├── placesClient.ts # Google Places API (New) Text Search + sub-area pagination
            │   ├── webRiskClient.ts # Google Web Risk Lookup API (confirmation only)
            │   └── blocklistSync.ts # Downloads & caches free public malware blocklists locally
            ├── auditors/
            │   ├── httpChecker.ts # Reachability, SSL, 404/502, retries
            │   ├── browserChecker.ts # Headless Chrome: assets, console errors, TTFB, load time, footer year
            │   ├── lighthouseRunner.ts # Local Lighthouse performance score
            │   ├── linkChecker.ts # Home page broken links check
            │   ├── loadBalancerEstimator.ts # Headers/DNS + 10 parallel requests test
            │   └── malwareScanner.ts # Local blocklist + DOM heuristics -> Web Risk confirmation
            └── queue/
                └── auditQueue.ts # Mongo-backed job runner (concurrency = 8)
```

---

## 5. Database Interaction

### 5.1 Two-User Principle (MongoDB Atlas)
- **`vercel_readonly`:** Granted built-in `read` role on the `web_audit` database only. Used exclusively by `server/api/` on Vercel. Even if an API bug occurred, the database rejects all writes.
- **`worker_readwrite`:** Granted `readWrite` role on the `web_audit` database. Used exclusively by `server/worker/` on the company server.

### 5.2 Serverless Connection Reuse (`server/api/src/db/connect.ts`)
- Vercel serverless functions may reuse warm Node.js containers across requests or spin up concurrent instances.
- Store `{ conn, promise }` on `globalThis.__mongooseCache` so warm invocations reuse the existing connection instead of opening a new socket per request.
- Configure conservative pool settings (`maxPoolSize: 5`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 10000`) to prevent exhausting MongoDB Atlas connection limits under traffic spikes.

### 5.3 Indexing, Queue Fields & Query Strategy
- **`companies` queue & audit tracking fields:**
  - `claimedAt` (`Date | null`) — timestamp when a worker atomically claims a `pending_audit` company via `findOneAndUpdate`. Claims older than **10 minutes** are treated as stale, released, and retried.
  - `auditAttempts` (`Number`, default `0`) — incremented on each claim; after a **maximum of 3 attempts**, the audit is marked as failed so broken jobs do not loop indefinitely.
- **`companies` indexes:**
  - `{ placeId: 1 }` (`unique: true`) — fast deduplication during discovery.
  - `{ districtId: 1, categoryId: 1, status: 1 }` — powers Dashboard and KPI aggregations.
  - `{ status: 1, claimedAt: 1 }` — supports atomic `findOneAndUpdate` queue claiming and stale-claim recovery.
  - `{ issueTypes: 1 }` — multikey index so Issue Type filtering queries `companies` directly without joining `audit_reports`.
  - `{ name: "text" }` — text index for company name search.
- **`audit_reports` index:**
  - `{ companyId: 1, createdAt: -1 }` — instant lookup when opening the Audit Detail Drawer.

---

## 6. Authentication & Authorization

- **No Login, No Accounts, No Roles:** Per `PRD.md`, there is no authentication flow, user collection, or role-based access control.
- **Accepted Limitation:** Anyone who possesses the Vercel URL can open the internal site and view/export data. (Optional future mitigation: enable Vercel Password Protection without changing application code.)
- **How Read-Only Access Is Enforced:**
  1. **HTTP Method Guard:** Express middleware explicitly blocks all non-`GET` requests (`POST`, `PUT`, `PATCH`, `DELETE`) with `405 Method Not Allowed`. No write or job-triggering routes exist in `api/`.
  2. **Database Privilege Separation:** The Vercel API connects with `vercel_readonly`, making writes impossible at the database layer.
  3. **Search Engine Exclusion (`noindex`):** `robots.txt` (`Disallow: /`), HTTP header `X-Robots-Tag: noindex, nofollow`, and HTML `<meta name="robots" content="noindex, nofollow">` prevent search engine indexing.
  4. **Abuse & Scraping Controls:** In-memory rate limiting on all API routes (stricter on `/api/export/csv`)—noting that in-memory rate limiting on serverless functions is **best-effort only** across instances, and Vercel's platform-level protection can be added later—enforced maximum page size (e.g., `50` rows/page), enforced maximum export row count (e.g., `2,000` rows/export), and strict allowlist/schema validation on all query parameters.

---

## 7. API Architecture

All endpoints are read-only (`GET`) and served under `/api/*`.

| Endpoint | Purpose | Query Params / Constraints |
| :--- | :--- | :--- |
| `GET /api/health` | Health check | Returns `{ ok: true }`; no DB secrets exposed. |
| `GET /api/filters` | Populate dropdowns | Returns active `districts`, `categories`, `statuses`, and `issueTypes`. |
| `GET /api/companies/summary` | Dashboard KPI counts | `districtId`, `categoryId`, `status`, `issueType`, `q`. Uses HTTP cache header `Cache-Control: s-maxage=60, stale-while-revalidate` for edge caching. |
| `GET /api/companies` | Paginated company table | `districtId`, `categoryId`, `status`, `issueType`, `q`, `page`, `limit` (max `50`). Returns company fields + `mainIssue` + `lastAuditedAt`. |
| `GET /api/companies/:id/report` | Audit Detail Drawer | Validates ObjectId; returns company details + latest `audit_reports` document. |
| `GET /api/export/csv` | Filtered CSV download | Same filters as `/api/companies`; capped at max export rows (e.g., `2,000`) to stay within Vercel serverless timeout; stricter rate limit. |

*(Post-MVP v1 adds `GET /api/export/xlsx` with the same row cap and rate limit.)*

---

## 8. External Services

| Service | Runtime | Key Location | Usage & Cost Guardrails |
| :--- | :--- | :--- | :--- |
| **Google Places API (New) — Text Search (Enterprise)** | Runtime 2 (`server/worker/`) | Company server `.env` only | Used only in `npm run discover`. Logs request count to `discovery_jobs` to track against 7,000/month free tier. |
| **Google Web Risk API (Lookup)** | Runtime 2 (`server/worker/`) | Company server `.env` only | Used only in `npm run audit` when local blocklist/heuristics flag a site as `Suspected`. |
| **Free Public Malware Blocklists** | Runtime 2 (`server/worker/`) | N/A (public feeds) | Synced to local disk on the company server before audit runs; zero external API cost. |

---

## 9. AI Architecture

**None.** Per `PRD.md`, there is **no AI or LLM anywhere in v1**. All website audit evaluations use deterministic server-side checks, and all plain-English explanations are generated from fixed template functions in `shared/rules/templates.ts`.

---

## 10. Environment Configuration

### 10.1 Vercel Environment Variables (Runtime 1)
- `MONGODB_URI` — Connection string using `vercel_readonly` credentials.
- `MAX_PAGE_SIZE` — Default `50`.
- `MAX_EXPORT_ROWS` — Default `2000`.
- `ALLOWED_ORIGIN` — Vercel frontend deployment URL (must match the frontend's address for CORS).
- *(No Google API keys and no write credentials.)*

### 10.2 Company Server / Worker Environment Variables (Runtime 2)
- `MONGODB_URI` — Connection string using `worker_readwrite` credentials.
- `GOOGLE_PLACES_API_KEY` — Places API (New) key.
- `GOOGLE_WEB_RISK_API_KEY` — Web Risk API key.
- `AUDIT_CONCURRENCY` — Default `8`.
- `LOAD_BALANCER_PARALLEL_REQUESTS` — Default `10`.

---

## 11. Error Handling

- **API (Runtime 1):**
  - Invalid query parameters or malformed IDs → `400 Bad Request` with a safe validation message (no stack traces or DB internals).
  - Rate limit exceeded → `429 Too Many Requests` with `Retry-After` header.
  - Database timeout/error → `503 Service Unavailable` with generic message; full error logged to Vercel server logs.
- **Worker (Runtime 2):**
  - Target website timeout or bot-block (`403`/`429`) → Retry up to 2 times with short backoff; if still failing, record as unreachable/blocked in `audit_reports` without crashing the worker pool.
  - Headless Chrome crash on a single URL → Catch per-job, close orphaned browser context/page in `finally`, log error, and continue queue.
  - Google Places API quota/billing error → Immediately mark `discovery_jobs` record as `failed`, print clear error to CLI, and halt further Places requests.

---

## 12. Security Boundaries

1. **Runtime Isolation:** Headless Chrome, Lighthouse, CLI scripts, and Google API keys never exist on Vercel.
2. **Database Isolation:** Vercel API uses a read-only MongoDB Atlas user; Worker uses read-write.
   - *Network Access Note:* Because Vercel serverless functions use dynamic IPs, MongoDB Atlas network access may need to allow all IPs (`0.0.0.0/0`); this is only acceptable with a strong, high-entropy password on the `vercel_readonly` user. *(Flagged as a decision requiring approval below.)*
3. **Network & Browser Isolation:** Target business websites are visited only by the company server's headless browser (with per-job timeouts and isolated browser contexts), never fetched by Vercel serverless functions.
4. **Public Exposure Mitigation:** `noindex` headers/meta/robots.txt, HTTPS-only, strict input validation (preventing NoSQL injection via Mongoose/Zod sanitization), and best-effort in-memory rate limiting (with Vercel platform-level protection available later if needed).

### Decision Requiring Approval
- **MongoDB Atlas Network Access (`0.0.0.0/0`):** Approve allowing all IPs on MongoDB Atlas network access to accommodate Vercel's dynamic serverless IPs, paired with a strong password on the `vercel_readonly` database user.

---

## 13. Testing & Deployment Approach

### 13.1 Testing Approach
- **Unit Tests (`shared/` & `server/worker/`):** Test status classification (`Healthy` / `Has issues` / `Critical`), slow-loading rule (`> 3s` vs `> 6s` severe text), plain-English template rendering, copyright year extraction, and query filter validation.
- **API Integration Tests (`server/api/`):** Verify `GET`-only enforcement (`405` on `POST`/`DELETE`), max page size / export row cap enforcement, and `noindex` headers.
- **Pilot Verification (MVP):** Run `npm run discover` and `npm run audit -- --pending` on **1 district × 3 categories** (~300 companies) from a developer machine against MongoDB Atlas, then verify Dashboard filtering, `"Last audited: <date>"` display, and CSV export on Vercel.

### 13.2 Deployment Approach
- **MVP (Pilot):**
  - The frontend and the API are **two separate Vercel projects**:
    - Frontend project: Root Directory **`client`** (static React SPA).
    - API project: Root Directory **`server/api`** (serverless Express `GET` API, with `ALLOWED_ORIGIN` set to the frontend's Vercel address and `MONGODB_URI` using `vercel_readonly`).
  - Run `server/worker/` CLI scripts on a developer machine or single company server (`4 CPU, 8 GB RAM`) connected to MongoDB Atlas (`worker_readwrite`). **Nothing from `server/worker/` runs on Vercel.**
- **Future Scalability (Post-MVP / v1+):**
  - Add Excel `.xlsx` export endpoint on Vercel (within row cap).
  - Scale `server/worker/` to 50+ categories and 38 Tamil Nadu districts on a dedicated company server.
  - Only if multi-server distributed workers are ever needed, replace the Mongo-backed queue with Redis + BullMQ—no changes required to `client/` or `server/api/`.
