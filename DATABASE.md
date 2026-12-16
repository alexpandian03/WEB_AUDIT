# Database Design Specification: Website Audit Software

**Database:** MongoDB Atlas  
**ODM:** Mongoose (schemas defined in `shared/models/`)  
**Sources of Truth:** `PRD.md`, `ARCHITECTURE.md`

---

## 1. Database Technology

- **Engine:** MongoDB Atlas (Document Database).
- **Why MongoDB Atlas:**
  - Natively stores nested per-check audit results (`audit_reports.checks`) alongside flat, filter-optimized company summaries (`companies`).
  - Supports multikey indexing on `companies.issueTypes[]` and text indexing on `companies.name` without external search engines.
  - Managed cloud service accessible from both Vercel serverless functions (`server/api/`) and the company server (`server/worker/`).

---

## 2. Collections & Fields

> **Note:** There is **no `users` collection** because the application has no login, no user accounts, and no roles.

### 2.1 `districts`
Stores geographic districts and their sub-areas used by `npm run discover` to paginate past the Google Places ~60-result per-query limit.

| Field | Type | Required | Notes |
| :--- | :--- | :---: | :--- |
| `_id` | `ObjectId` | Yes | Primary key |
| `name` | `String` | Yes | Unique, e.g., `"Tiruchirappalli"` |
| `state` | `String` | Yes | e.g., `"Tamil Nadu"` |
| `subAreas` | `[String]` | Yes | Sub-areas/localities within the district for Places pagination |
| `isActive` | `Boolean` | Yes | Default `true` |
| `createdAt` | `Date` | Yes | Managed by Mongoose timestamps |
| `updatedAt` | `Date` | Yes | Managed by Mongoose timestamps |

### 2.2 `categories`
Stores the 50+ business categories (e.g., `Dental clinics`, `Real estate`, `Digital marketing`).

| Field | Type | Required | Notes |
| :--- | :--- | :---: | :--- |
| `_id` | `ObjectId` | Yes | Primary key |
| `name` | `String` | Yes | Unique, e.g., `"Dental clinics"` |
| `group` | `String` | No | High-level grouping, e.g., `"Health"` |
| `isActive` | `Boolean` | Yes | Default `true` |
| `createdAt` | `Date` | Yes | Managed by Mongoose timestamps |
| `updatedAt` | `Date` | Yes | Managed by Mongoose timestamps |

### 2.3 `companies`
The central collection. **Contains all fields needed by the Dashboard, Companies, No Website, and Export views so list and filter queries never read `audit_reports`.**

| Field | Type | Required | Notes |
| :--- | :--- | :---: | :--- |
| `_id` | `ObjectId` | Yes | Primary key |
| `placeId` | `String` | Yes | Unique Google Places ID (deduplication key) |
| `name` | `String` | Yes | Business name (text-indexed for search) |
| `phone` | `String` | No | Business phone number from Google Places |
| `address` | `String` | No | Formatted address from Google Places |
| `websiteUrl` | `String` | No | `null` if no website |
| `hasWebsite` | `Boolean` | Yes | `true` if `websiteUrl` is present |
| `districtId` | `ObjectId` | Yes | Reference to `districts._id` |
| `categoryId` | `ObjectId` | Yes | Reference to `categories._id` |
| `status` | `String` | Yes | Enum: `"no_website"`, `"pending_audit"` (UI label: `"Not audited yet"`), `"healthy"`, `"has_issues"`, `"critical"`, `"audit_failed"` (UI label: `"Couldn't check"`). Derived UI state `"checking"` (`"Checking..."`) is computed by the API when `status == "pending_audit"` and `claimedAt` is within 10 minutes. |
| `mainIssue` | `String` | No | Short table label, e.g., `"Loads in 9 sec"`, `"502 error on page"`, `"No website"`, `"No issues"` |
| `developerName` | `String` | No | Footer developer/agency credit name (information only, `null` if none or generic platform) |
| `developerUrl` | `String` | No | Footer developer/agency URL (information only) |
| `platform` | `String` | No | Detected generic builder name (e.g., `"WordPress"`, `"Shopify"`, `"Wix"`), or `null` |
| `isGenericPlatform` | `Boolean` | Yes | Default `false`. `true` when built on a generic platform |
| `issueTypes` | `[String]` | Yes | Default `[]`. E.g., `["malware", "http_502", "slow_loading", "outdated_copyright", "needs_load_balancer", "broken_links", "link_ssl", "incomplete_loading"]` |
| `copyrightYear` | `Number` | No | Latest copyright year extracted from footer (e.g., `2013`, `2026`), or `null` |
| `copyrightStatus` | `String` | No | Enum: `"current"`, `"outdated"`, `"no_year"`, `"missing"`, or `null` before audit |
| `brokenLinksCount` | `Number` | Yes | Default `0`. Count of broken links found on the website |
| `checkedLinksCount` | `Number` | Yes | Default `0`. Total links checked on the website |
| `linkSslIssuesCount` | `Number` | Yes | Default `0`. Count of links with SSL/TLS certificate issues |
| `lastAuditedAt` | `Date` | No | Displayed as `"Last audited: <date>"` on audited rows and detail view |
| `claimedAt` | `Date` | No | Default `null`. Timestamp when worker claimed job; claims > 10 min are released |
| `auditAttempts` | `Number` | Yes | Default `0`. Max `3` attempts before marking `audit_failed` |
| `createdAt` | `Date` | Yes | Managed by Mongoose timestamps |
| `updatedAt` | `Date` | Yes | Managed by Mongoose timestamps |

### 2.4 `audit_reports`
Stores detailed per-check findings and plain-English explanations for each audited website. Read only when opening the Company Audit Detail Drawer (`GET /api/companies/:id/report`).

| Field | Type | Required | Notes |
| :--- | :--- | :---: | :--- |
| `_id` | `ObjectId` | Yes | Primary key |
| `companyId` | `ObjectId` | Yes | Reference to `companies._id` (unique if latest-only; see Section 5.1) |
| `auditedUrl` | `String` | Yes | Exact URL audited |
| `overallStatus` | `String` | Yes | Enum: `"healthy"`, `"has_issues"`, `"critical"` |
| `mainIssue` | `String` | Yes | Short summary label |
| `developerName` | `String` | No | Footer developer/agency credit name |
| `developerUrl` | `String` | No | Footer developer/agency URL |
| `platform` | `String` | No | Detected generic platform name |
| `isGenericPlatform` | `Boolean` | Yes | Default `false` |
| `durationMs` | `Number` | Yes | Audit runtime in milliseconds |
| `checks` | `Object` | Yes | Embedded subdocuments for the 7 checks (see below) |
| `createdAt` | `Date` | Yes | Audit completion timestamp |
| `updatedAt` | `Date` | Yes | Managed by Mongoose timestamps |

**Embedded `checks` structure:**
- `reachability`: `{ status, httpCode, sslValid, sslExpiry, errorType, explanation }`
- `incompleteLoading`: `{ status, failedAssetsCount, consoleErrorsCount, failedUrlsSample, explanation }`
- `slowLoading`: `{ status, ttfbMs, totalLoadTimeMs, lighthouseScore, explanation }`
- `brokenLinks`: `{ status, checkedCount, brokenCount, brokenUrlsSample, linkSslCount, linkSslUrlsSample, linkSslExplanation, explanation }`
- `copyright`: `{ status, detectedYear, explanation }`
- `loadBalancer`: `{ status, isLikelyNeeded, cdnOrLbDetected, parallelTestErrorRate, parallelTestSlowdownRatio, explanation }`
- `malware`: `{ status, localFlagged, webRiskConfirmed, threatTypes, explanation }`

### 2.5 `discovery_jobs`
Server-side CLI/log record for `npm run discover` runs and Google Places API quota tracking. Not exposed on the internal site.

| Field | Type | Required | Notes |
| :--- | :--- | :---: | :--- |
| `_id` | `ObjectId` | Yes | Primary key |
| `districtId` | `ObjectId` | Yes | Reference to `districts._id` |
| `categoryId` | `ObjectId` | Yes | Reference to `categories._id` |
| `status` | `String` | Yes | Enum: `"queued"`, `"running"`, `"completed"`, `"failed"` |
| `placesRequestsUsed` | `Number` | Yes | Default `0` (tracks against 7,000/month free tier) |
| `companiesFound` | `Number` | Yes | Default `0` |
| `newCompaniesAdded` | `Number` | Yes | Default `0` |
| `errorMessage` | `String` | No | Populated on failure |
| `startedAt` | `Date` | Yes | Run start timestamp |
| `completedAt` | `Date` | No | Run completion timestamp |

---

## 3. Primary Keys, Relationships & ER Diagram

- **Primary Keys:** Every collection uses MongoDB's default `ObjectId` (`_id`).
- **External Deduplication Key:** `companies.placeId` is unique to prevent duplicate businesses across sub-area searches. A company belongs to the first category that discovers it.
- **Re-Discovery `websiteUrl` Change Rule:**
  - Re-running discovery must **never** reset `status` or audit fields of an already-audited company when `websiteUrl` is unchanged.
  - If `websiteUrl` is **added** (`null` → URL) or **changed** to a different URL: update `websiteUrl`, set `hasWebsite: true`, set `status: "pending_audit"`, and clear `mainIssue`, `issueTypes`, `claimedAt`, and `auditAttempts` so it is audited again.
  - If `websiteUrl` is **removed** (URL → `null`): set `websiteUrl: null`, `hasWebsite: false`, `status: "no_website"`, and clear `mainIssue`, `issueTypes`, `claimedAt`, and `auditAttempts`.
- **References:**
  - `districts (1) ──< (N) companies` via `companies.districtId`
  - `categories (1) ──< (N) companies` via `companies.categoryId`
  - `companies (1) ── (0..1) audit_reports` via `audit_reports.companyId` (proposed latest-only; see Section 5.1)
  - `districts (1) ──< (N) discovery_jobs` via `discovery_jobs.districtId`
  - `categories (1) ──< (N) discovery_jobs` via `discovery_jobs.categoryId`

```mermaid
erDiagram
    DISTRICTS {
        ObjectId _id PK
        string name UK
        string state
        string[] subAreas
        boolean isActive
    }
    CATEGORIES {
        ObjectId _id PK
        string name UK
        string group
        boolean isActive
    }
    COMPANIES {
        ObjectId _id PK
        string placeId UK
        string name
        string phone
        string address
        string websiteUrl
        boolean hasWebsite
        ObjectId districtId FK
        ObjectId categoryId FK
        string status
        string mainIssue
        string[] issueTypes
        date lastAuditedAt
        date claimedAt
        number auditAttempts
    }
    AUDIT_REPORTS {
        ObjectId _id PK
        ObjectId companyId FK
        string auditedUrl
        string overallStatus
        string mainIssue
        number durationMs
        object checks
        date createdAt
    }
    DISCOVERY_JOBS {
        ObjectId _id PK
        ObjectId districtId FK
        ObjectId categoryId FK
        string status
        number placesRequestsUsed
        number companiesFound
        number newCompaniesAdded
        string errorMessage
        date startedAt
        date completedAt
    }

    DISTRICTS ||--o{ COMPANIES : "contains"
    CATEGORIES ||--o{ COMPANIES : "classifies"
    COMPANIES ||--o| AUDIT_REPORTS : "has latest"
    DISTRICTS ||--o{ DISCOVERY_JOBS : "scopes"
    CATEGORIES ||--o{ DISCOVERY_JOBS : "scopes"
```

---

## 4. Constraints & Validation

- **Uniqueness:** Enforced via MongoDB unique indexes on `districts.name`, `categories.name`, `companies.placeId`, and `audit_reports.companyId` (if latest-only is approved).
- **Enum Validation (Mongoose):**
  - `companies.status`: `["no_website", "pending_audit", "healthy", "has_issues", "critical", "audit_failed"]`.
  - `companies.issueTypes`: Allowlist of known issue keys (`"malware"`, `"http_502"`, `"http_404"`, `"unreachable"`, `"ssl_error"`, `"incomplete_loading"`, `"slow_loading"`, `"broken_links"`, `"needs_load_balancer"`, `"outdated_copyright"`).
  - `audit_reports.overallStatus`: `["healthy", "has_issues", "critical"]`.
- **Queue Bounds:** `companies.auditAttempts` is bounded `0..3` in worker claim queries (`auditAttempts: { $lt: 3 }`).
- **API Query Validation:** All `GET` filter inputs (`districtId`, `categoryId`, `status`, `issueType`, `q`, `page`, `limit`) are validated against ObjectId format / allowed enums / max lengths before querying MongoDB.

---

## 5. Indexes Based on Real Queries

### 5.1 Dashboard Filters & KPI Count Queries (Runtime 1 — `server/api/`)

| Query / Filter | Collection | Exact Index | Notes |
| :--- | :--- | :--- | :--- |
| **District + Category + Status filter** | `companies` | `{ districtId: 1, categoryId: 1, status: 1 }` | Covers District-only, District+Category, and District+Category+Status queries via leftmost prefix. |
| **Status-only filter** (e.g., `/no-website`, `Not audited yet`) | `companies` | `{ status: 1, districtId: 1, categoryId: 1 }` | Fast scan when District/Category are `All`. |
| **Category-only filter** | `companies` | `{ categoryId: 1, status: 1 }` | Covers filtering by Category across all districts. |
| **Issue Type filter** (`issueTypes` array) | `companies` | `{ issueTypes: 1, districtId: 1, categoryId: 1 }` | Multikey index; filters directly on `companies` without reading `audit_reports`. |
| **Developer filter** (`developer`) | `companies` | `{ developerName: 1, districtId: 1, categoryId: 1 }` | Supports developer/agency name filtering directly on `companies`. |
| **Hide Generic Platforms filter** (`hideGenericPlatforms`) | `companies` | `{ isGenericPlatform: 1, districtId: 1, categoryId: 1 }` | Supports excluding generic builders directly on `companies`. |
| **Company Name Search** (`q`) | `companies` | `{ name: "text" }` | MongoDB text index for fast keyword search on `companies.name`. |
| **KPI Count Queries** (`Companies found`, `No website`, `Has issues`, `Critical`) | `companies` | `{ districtId: 1, categoryId: 1, status: 1 }` | Served via a single `countDocuments` / `$group` aggregation over the compound index, cached at HTTP edge (`s-maxage=60`). |

### 5.2 Worker, Detail & Job Queries (Runtime 2 & Detail View)

| Query | Collection | Exact Index | Notes |
| :--- | :--- | :--- | :--- |
| **Discovery Deduplication** | `companies` | `{ placeId: 1 }` (`unique: true`) | Prevents duplicate company inserts. |
| **Queue Claim & Stale-Claim Release** | `companies` | `{ status: 1, claimedAt: 1, auditAttempts: 1 }` | Powers atomic `findOneAndUpdate` for `status: "pending_audit"`, `auditAttempts < 3`, and `claimedAt == null` or `claimedAt < now - 10m`. |
| **Audit Detail Drawer** | `audit_reports` | `{ companyId: 1 }` (`unique: true`) | O(1) lookup for the company's report. |
| **Discovery Job Logs** | `discovery_jobs` | `{ districtId: 1, categoryId: 1, startedAt: -1 }` | Tracks recent CLI runs and monthly Places API usage. |

---

## 6. Audit Reports Retention & Storage Estimate

### 6.1 Audit Report Retention Proposal (Decision Requiring Approval)
- **Proposal:** Keep **only the latest `audit_reports` document per company** (`companyId` unique, replaced via `findOneAndUpdate(..., { upsert: true })` on re-audit).
- **Trade-off:**
  - *Latest-only:* Cuts `audit_reports` storage linearly across re-runs, avoids `sort({ createdAt: -1 })` on detail views, and matches `PRD.md` (monthly re-scans are out of scope for v1).
  - *Keep history:* Allows historical trend comparisons later, but multiplies database storage on every re-audit cycle.
- **Flagged for Approval:** Confirm whether to keep **latest report only** or **full audit history**.

### 6.2 Storage Estimate vs. MongoDB Atlas Tiers

| Scope | Volume | Estimated Data + Indexes | Atlas Tier Fit |
| :--- | :--- | :--- | :--- |
| **Pilot (MVP)** | ~300 companies, ~150 audited | **~0.5 MB** | **M0 Free Tier (512 MB)** — fits easily with >99% headroom. |
| **1 District × 50 Categories** | ~5,000 companies, ~2,500 audited | **~10–15 MB** | **M0 Free Tier (512 MB)** — fits comfortably. |
| **All 38 Tamil Nadu Districts** | ~190,000 companies (~1 KB/doc + indexes ≈ 220–260 MB) + ~95,000 `audit_reports` (~2.5 KB/doc + indexes ≈ 260–320 MB) | **~480–580 MB** | **Exceeds M0 Free Tier (512 MB)** — requires upgrading to a paid tier (**M10 Dedicated** or Flex) before scaling across all 38 districts. |

---

## 7. Ownership, Authorization & Row-Level Security

MongoDB does not provide SQL-style row-level security, and this application has no user accounts or login. Access control is enforced at the **database-user level**:

| Database User | Runtime | MongoDB Atlas Built-in Role | Permissions |
| :--- | :--- | :--- | :--- |
| `vercel_readonly` | Runtime 1 (`server/api/` on Vercel) | `read` on `web_audit` | `find`, `count`, `aggregate` only. Cannot insert, update, delete, or drop. |
| `worker_readwrite` | Runtime 2 (`server/worker/` on company server) | `readWrite` on `web_audit` | Full read/write for `seed`, `discover`, and `audit` scripts. |

- **Network Access:** Because Vercel serverless functions use dynamic IPs, Atlas network access may require `0.0.0.0/0`, which is acceptable only with a high-entropy password on `vercel_readonly` (flagged for approval in `ARCHITECTURE.md`).

---

## 8. Sensitive-Data Handling

- **Data Classification:** `companies.phone` and `companies.address` are **public business listing data** sourced from Google Places API—not personal consumer PII.
- **Compliance Dependency:** Storing and displaying Google Places fields (`name`, `phone`, `address`, `websiteUri`) on an internal link-only site and allowing CSV downloads is subject to the **Google Places terms & internal data policy decisions** flagged in `PRD.md`.
- **Protection in Transit & at Rest:** MongoDB Atlas enforces TLS 1.2+ in transit and AES-256 encryption at rest. Database credentials are stored strictly in server/Vercel environment variables and never sent to the browser.

---

## 9. Migration & Seed Strategy

- **Idempotent Seeding (`npm run seed`):**
  - Reads district definitions (with `subAreas`) and 50+ categories from version-controlled JSON/TS data in `server/worker/`.
  - Uses `bulkWrite` with `updateOne` (`filter: { name }`, `update: { $set: ... }`, `upsert: true`) on `districts` and `categories`.
  - Safe to run repeatedly without duplicating records or overwriting existing `_id` references.
- **Schema Migrations:**
  - Additive fields (e.g., new check subfields or `issueTypes`) are introduced with sensible defaults in Mongoose schemas so existing documents remain readable without downtime.
  - Index changes are applied via Mongoose/Atlas index builds before deploying dependent API queries.

---

## 10. Backup & Recovery Considerations

- **Atlas Backups:**
  - **Pilot (M0 Free Tier):** Automated cloud snapshots are not included on M0; run a manual `mongodump` before major discovery or audit batches.
  - **Production / 38-District Scale (M10+ Paid Tier):** Enable Atlas automated daily snapshots and Point-in-Time Recovery (PITR).
- **Recovering from a Bad Audit Run:**
  If a bug in `server/worker/` writes incorrect statuses or explanations during an audit run:
  1. Stop the running `npm run audit` worker.
  2. Identify affected `companies` by `lastAuditedAt` time window (and optionally `districtId` / `categoryId`).
  3. Delete the corrupted `audit_reports` documents matching those `companyId`s (or `createdAt` window).
  4. Reset the affected `companies` documents to `status: "pending_audit"`, `mainIssue: null`, `issueTypes: []`, `claimedAt: null`, `auditAttempts: 0`, `lastAuditedAt: null`.
  5. Fix the worker bug and re-run `npm run audit -- --pending`.
