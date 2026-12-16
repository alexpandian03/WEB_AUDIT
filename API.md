# API & External Integrations Specification: Website Audit Software

**Runtime 1 (Vercel):** Read-Only Express `GET` API (`server/api/`)  
**Runtime 2 (Company Server):** CLI Workers & External API Clients (`server/worker/`)  
**Sources of Truth:** `PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`

---

## 1. API Conventions

### 1.1 Base URL & Headers
- **Base Path:** `/api`
- **Protocol:** HTTPS only in production.
- **Global Response Headers:**
  - `X-Robots-Tag: noindex, nofollow` (applied to all responses)
  - `Content-Type: application/json; charset=utf-8` (except file downloads)

### 1.2 Standard Response & Error Shapes

**Success Shape (JSON endpoints):**
```json
{
  "data": {},
  "meta": {}
}
```

**Error Shape (all endpoints, including export errors):**
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable explanation without internal stack traces."
  }
}
```

### 1.3 Standard HTTP Status Codes

| Status | Code | Meaning |
| :--- | :--- | :--- |
| `200` | — | Request succeeded |
| `400` | `INVALID_QUERY` / `INVALID_ID` | Invalid query parameter, unknown enum value, or malformed ObjectId |
| `404` | `NOT_FOUND` | Company or audit report not found |
| `405` | `METHOD_NOT_ALLOWED` | Any HTTP method other than `GET` (e.g., `POST`, `PUT`, `PATCH`, `DELETE`) |
| `429` | `RATE_LIMITED` | Too many requests; includes `Retry-After` header |
| `503` | `SERVICE_UNAVAILABLE` | MongoDB Atlas connection/query failure |

---

## 2. Authentication & Authorization

- **No Login, No User Accounts, No Roles:** There is no authentication flow or user session.
- **Accepted Limitation:** Anyone with the Vercel link can open the site, browse all data, and download exports. (Vercel Password Protection can be enabled at the platform level later if needed.)
- **Read-Only Enforcement:**
  1. **HTTP Method Guard:** Express middleware rejects any non-`GET` request with `405 Method Not Allowed`. Zero write or job-triggering endpoints exist.
  2. **Database Privilege Separation:** The Vercel API connects to MongoDB Atlas using the `vercel_readonly` user (`read` role only).

---

## 3. Shared Allowed Values (Enums)

### 3.1 `status` Keys & UI Labels
- `no_website` → `"No website"`
- `pending_audit` → `"Not audited yet"`
- `checking` *(derived by API when `pending_audit` is actively claimed; internal `claimedAt` is never exposed)* → `"Checking..."`
- `healthy` → `"Healthy"`
- `has_issues` → `"Has issues"`
- `critical` → `"Critical"`
- `audit_failed` → `"Couldn't check"`

### 3.2 `issueType` Keys
- `malware`
- `http_502`
- `http_404`
- `unreachable`
- `ssl_error`
- `incomplete_loading`
- `slow_loading`
- `broken_links`
- `link_ssl`
- `needs_load_balancer`
- `outdated_copyright`

---

## 4. Filtering, Pagination & Sorting Rules

- **Pagination (`page`, `limit`):**
  - `page`: Integer `>= 1`, default `1`.
  - `limit`: Integer `1..50`, default `25`. Maximum page size is strictly **`50`**.
- **Sorting (`sortBy`, `sortOrder`):**
  - Allowed `sortBy` values: `name`, `status`, `lastAuditedAt`, `createdAt`, `brokenLinksCount`, `copyrightYear`. Default: `name`.
  - Allowed `sortOrder` values: `asc`, `desc`. Default: `asc`.
- **Company Name Search (`q`):**
  - Trimmed string, maximum length **`100` characters**.
  - Empty string after trimming is ignored. Queries `companies` via the MongoDB text index on `name`.
- **Developer Filter (`developer`):**
  - Trimmed string, maximum length **`100` characters**, regex-escaped on the server before case-insensitive matching against `companies.developerName`.
- **Generic Platform Filter (`hideGenericPlatforms`):**
  - Optional boolean (`"true"` | `"false"`). When `true`, excludes companies with `isGenericPlatform: true`.
- **Export Row Cap:**
  - `/api/export/csv` and `/api/export/xlsx` enforce a maximum of **`2,000` rows** per download to stay within Vercel serverless function timeout and memory limits.

---

## 5. Endpoints (Read-Only `GET` Only)

### 5.1 `GET /api/health`
Health check for uptime monitoring.
- **Query Params:** None.
- **Success Response (`200`):**
```json
{
  "data": { "status": "ok" },
  "meta": { "timestamp": "2026-12-03T10:00:00.000Z" }
}
```
- **Error Response (`503`):**
```json
{
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "message": "Database connection is temporarily unavailable."
  }
}
```

---

### 5.2 `GET /api/filters`
Returns active districts, categories, status options, and issue type options for populating filter dropdowns.
- **Cache Header:** `Cache-Control: s-maxage=60, stale-while-revalidate`
- **Query Params:** None.
- **Success Response (`200`):**
```json
{
  "data": {
    "districts": [{ "id": "674f...", "name": "Tiruchirappalli", "state": "Tamil Nadu" }],
    "categories": [{ "id": "674f...", "name": "Dental clinics", "group": "Health" }],
    "statuses": [
      { "key": "no_website", "label": "No website" },
      { "key": "pending_audit", "label": "Not audited yet" },
      { "key": "healthy", "label": "Healthy" },
      { "key": "has_issues", "label": "Has issues" },
      { "key": "critical", "label": "Critical" }
    ],
    "issueTypes": [
      { "key": "malware", "label": "Malware / Unsafe links" },
      { "key": "http_502", "label": "502 Server Error" },
      { "key": "slow_loading", "label": "Slow loading" }
    ]
  },
  "meta": {}
}
```
- **Error Response (`503`):**
```json
{
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "message": "Could not load filter options. Please try again."
  }
}
```

---

- `GET /api/categories/counts?districtId=<id>` — Returns all seeded categories with per-category company counts (`totalCompanies`, `withWebsite`, `noWebsite`, `hasIssues`, `critical`, `pendingAudit`) for the selected district.

### 5.3 `GET /api/companies/summary`
Returns the 4 Dashboard KPI counts matching the active filters.
- **Cache Header:** `Cache-Control: s-maxage=60, stale-while-revalidate`
- **Query Params:**
  - `districtId` (`String`, optional, valid ObjectId)
  - `categoryId` (`String`, optional, valid ObjectId)
  - `status` (`String`, optional, allowed status key)
  - `issueType` (`String`, optional, allowed issueType key)
  - `developer` (`String`, optional, max 100 chars)
  - `hideGenericPlatforms` (`Boolean`, optional, `true` | `false`)
  - `q` (`String`, optional, max 100 chars)
- **Success Response (`200`):**
```json
{
  "data": {
    "companiesFound": 5000,
    "noWebsite": 1240,
    "hasIssues": 1610,
    "critical": 312
  },
  "meta": {
    "cachedSeconds": 60
  }
}
```
- **Error Response (`400`):**
```json
{
  "error": {
    "code": "INVALID_QUERY",
    "message": "Invalid districtId format."
  }
}
```

---

### 5.4 `GET /api/companies`
Returns a paginated, filtered list of companies for Dashboard, Companies, No Website, and Audit Reports tables. Reads only from `companies` (never joins `audit_reports`).
- **Query Params:**
  - `districtId` (`String`, optional, valid ObjectId)
  - `categoryId` (`String`, optional, valid ObjectId)
  - `status` (`String`, optional, allowed status key)
  - `issueType` (`String`, optional, allowed issueType key)
  - `developer` (`String`, optional, max 100 chars)
  - `hideGenericPlatforms` (`Boolean`, optional, `true` | `false`)
  - `hasWebsite` (`Boolean`, optional, `true` | `false`)
  - `copyrightStatus` (`String`, optional, `current` | `outdated` | `no_year` | `missing` | `unknown`)
  - `brokenLinksFilter` (`String`, optional, `has_broken` | `none_found` | `has_ssl_issues`)
  - `q` (`String`, optional, max 100 chars)
  - `page` (`Number`, optional, integer `>= 1`, default `1`)
  - `limit` (`Number`, optional, integer `1..50`, default `25`, max `50`)
  - `sortBy` (`String`, optional, `name` | `status` | `lastAuditedAt` | `createdAt` | `brokenLinksCount` | `copyrightYear`, default `name`)
  - `sortOrder` (`String`, optional, `asc` | `desc`, default `asc`)
- **Success Response (`200`):**
```json
{
  "data": [
    {
      "id": "674f...",
      "name": "City Care Clinic",
      "phone": "+91 431 2400000",
      "address": "12 Main Road, Tiruchirappalli",
      "websiteUrl": "https://citycareclinic.example",
      "hasWebsite": true,
      "districtName": "Tiruchirappalli",
      "categoryName": "Dental clinics",
      "status": "critical",
      "statusLabel": "Critical",
      "mainIssue": "Malware link found",
      "issueTypes": ["malware"],
      "lastAuditedAt": "2026-12-03T09:15:00.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 25,
    "total": 312,
    "totalPages": 13
  }
}
```
- **Error Response (`400`):**
```json
{
  "error": {
    "code": "INVALID_QUERY",
    "message": "limit must be an integer between 1 and 50."
  }
}
```

---

### 5.5 `GET /api/companies/:id/report`
Returns full company details and the latest `audit_reports` document for the Company Audit Detail Drawer.
- **Path Params:**
  - `id` (`String`, required, valid ObjectId)
- **Success Response (`200`):**
```json
{
  "data": {
    "company": {
      "id": "674f...",
      "name": "Green Dental",
      "websiteUrl": "https://greendental.example",
      "status": "has_issues",
      "statusLabel": "Has issues",
      "lastAuditedAt": "2026-12-03T09:15:00.000Z"
    },
    "report": {
      "auditedUrl": "https://greendental.example",
      "overallStatus": "has_issues",
      "mainIssue": "Loads in 9 sec",
      "durationMs": 14200,
      "checks": {
        "reachability": { "status": "pass", "httpCode": 200, "sslValid": true, "explanation": "Website opens normally." },
        "slowLoading": { "status": "fail", "totalLoadTimeMs": 9200, "lighthouseScore": 38, "explanation": "The site takes 9 seconds to load (severe). Most visitors leave after 3." }
      }
    }
  },
  "meta": {}
}
```
- **Error Response (`404`):**
```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Audit report not found for this company."
  }
}
```

---

### 5.6 `GET /api/export/csv` *(MVP)* & `GET /api/export/xlsx` *(v1)*
Downloads filtered company records as CSV (or Excel `.xlsx` in v1), capped at **`2,000` rows**.
- **Query Params:** `districtId`, `categoryId`, `status`, `issueType`, `q` (same validation as `/api/companies`).
- **Success Response (`200`):**
  - `Content-Type: text/csv; charset=utf-8` (or `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` for `.xlsx`)
  - `Content-Disposition: attachment; filename="website-audit-export.csv"`
  - Columns: `Company Name, District, Category, Phone, Address, Website, Status, Main Issue, Developer, Platform, Last Audited`
- **Error Response (`429`):**
```json
{
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many export requests. Please wait a minute before trying again."
  }
}
```

---

## 6. Worker Trigger Endpoints (`server/worker/` — Company Server / Local Dev Only)

`server/api/` on Vercel remains strictly read-only (`GET` only, `vercel_readonly`). Live search-triggered discovery and re-auditing run on `server/worker/` (default port `3002`, proxied at `/worker-api` in local Vite dev or configured via `VITE_WORKER_API_URL`):

- `POST /api/worker/search-audit` — Accepts `{ query: string, maxRequests?: number }`, parses or resolves district/category/search query, runs Google Places discovery, and triggers background website audits for newly discovered pending companies. Returns `{ data: { jobId, discovered, pendingAudit } }`.
- `POST /api/worker/discover-category` — Accepts `{ districtId, categoryId, maxRequests?: number }`, runs full sub-area Google Places discovery up to `100+` companies for that district & category, and triggers background website audits.
- `POST /api/worker/refresh` — Accepts `{ districtId?, categoryId?, companyIds? }`, re-queues matching websites to `pending_audit` and runs the audit worker in the background.
- `GET /api/worker/status` — Returns `{ data: { isRunning, activeAudits, pendingAudits, completedAudits } }` for live UI progress polling.

---

## 7. External APIs & Integrations (Runtime 2 Only)

All external APIs are called **only** by `server/worker/` on the company server. Vercel (`server/api/`) never calls external APIs and holds no external keys.

| Service | Purpose | Auth & Key Storage | Fault Tolerance |
| :--- | :--- | :--- | :--- |
| **Google Places API (New) — Text Search (Enterprise)** | Discover companies (`id`, `displayName`, phone, address, `websiteUri`) | `X-Goog-Api-Key` header from `GOOGLE_PLACES_API_KEY` in `server/worker/.env` | Request timeout `10s`; retry transient `5xx`/network errors up to 2 times; on `403`/`429` quota error, mark `discovery_jobs` as `failed` and halt run. |
| **Google Web Risk API (Lookup)** | Confirm malware only on sites flagged by local scan | API key from `GOOGLE_WEB_RISK_API_KEY` in `server/worker/.env` | Called only on `Suspected` sites; timeout `5s`; if unreachable, keep local status as `Suspected` rather than crashing the audit. |
| **Free Public Malware Blocklists** | Local initial malware screening | Public feeds synced to local disk | Cached locally; if sync fails, fall back to the previous local blocklist copy. |

---

## 7. Webhooks & Verification

**None.** There are no incoming or outgoing webhooks in MVP or v1. Discovery and audits are triggered manually on the company server via CLI scripts (`npm run seed`, `npm run discover`, `npm run audit`).

---

## 8. Rate Limiting

- **General API Routes (`/api/*`):** `60 requests / minute` per IP.
- **Export Routes (`/api/export/*`):** `5 requests / minute` per IP.
- **Serverless Caveat:** In-memory rate limiting on Vercel serverless functions is **best-effort only** (state is per warm function instance, not shared globally). Vercel's platform-level rate limiting / WAF can be enabled later if stronger enforcement is needed.

---

## 9. Required Environment Variables

### 9.1 Vercel (`server/api/`)
- `MONGODB_URI` — MongoDB Atlas URI using `vercel_readonly`
- `MAX_PAGE_SIZE` — `50`
- `MAX_EXPORT_ROWS` — `2000`
- `ALLOWED_ORIGIN` — Vercel frontend deployment URL

### 9.2 Company Server (`server/worker/`)
- `MONGODB_URI` — MongoDB Atlas URI using `worker_readwrite`
- `GOOGLE_PLACES_API_KEY` — Google Places API (New) key
- `GOOGLE_WEB_RISK_API_KEY` — Google Web Risk API key
- `AUDIT_CONCURRENCY` — `8`
- `LOAD_BALANCER_PARALLEL_REQUESTS` — `10`

---

## 10. Data Privacy & Failure Handling

- **Data Privacy:** Business phone numbers and addresses come from public Google Places listings (subject to the Google Places terms & internal data policy approvals in `PRD.md`). No Google API keys, database URIs, or stack traces are ever returned to the browser.
- **Failure Handling:**
  - Database timeouts return `503 SERVICE_UNAVAILABLE` cleanly.
  - Non-`GET` requests return `405 METHOD_NOT_ALLOWED`.
  - Invalid query parameters return `400 INVALID_QUERY` before touching MongoDB.
