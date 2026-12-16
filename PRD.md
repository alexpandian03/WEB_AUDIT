# Product Requirements Document (PRD): Website Audit Software

**Motto:** Find the companies whose websites need help, and help them.  
**Status:** Draft for Review  
**Target Stack:** MERN (MongoDB Atlas, Express, React, Node.js) + Background Job Queue  
**Currency:** INR (₹)

---

## 1. Problem, Value Proposition & Target Users

### 1.1 Problem Statement
There is a need for a reliable, ready-to-use directory of local businesses that either lack a website or have broken, unsafe, slow, or outdated websites. Manually searching for businesses by area and category, checking whether they have a website, and inspecting each site for technical issues is slow, inconsistent, and impossible to scale across dozens of categories and districts.

### 1.2 Value Proposition
Website Audit Software automates company discovery and technical website auditing into an internal, read-only web platform:
- **Automated Discovery:** Collects business listings district by district and category by category via Google Places API (New), operated by the company team via server scripts.
- **Clear Segmentation:** Automatically separates companies with **no website** from those **with a website**.
- **Actionable, Non-Technical Output:** Runs standardized server-side checks on every website and translates findings into plain-English explanations using fixed templates—so any internal viewer can immediately understand what is wrong without technical expertise.
- **Cost-Controlled:** Runs audit checks on our own server, using paid external APIs only for business discovery (Places API) and confirming suspected malware (Web Risk API), keeping the pilot at ₹0.

### 1.3 Target Users
- **Internal Viewers (Company Manager & Team):** Anyone with the link viewing the internal dashboard, filtering companies, inspecting audit reports, viewing the No Website list, and exporting filtered results. No login, user accounts, or roles are required.
- **Team Operator:** Operates data collection and website audit scripts on a company server (or developer machine during the pilot) outside the internal site.

---

## 2. Core User Journeys & User Stories

### 2.1 Core User Journeys

1. **Discover & Segment Companies (Team Operator via Server Script)**
   - A team operator runs the discovery script on the server for a district and category (e.g., `npm run discover -- --district "Tiruchirappalli" --category "Dental clinics"`).
   - System queries Google Places API (New) Text Search (Enterprise), paginates/searches sub-areas to reach 100+ unique companies per category, deduplicates by Place ID, and stores name, phone, address, and website URL in MongoDB Atlas.
   - Companies without a website URL are immediately marked `No website`. Companies with a website URL are marked `Pending audit` (displayed as `Not audited yet`).

2. **Automated Website Audit (Team Operator Script & Background Worker)**
   - A team operator triggers pending audits on the server (e.g., `npm run audit -- --pending`), and the background worker processes each company with a website.
   - Worker runs home page checks on the company server (HTTP status/SSL, headless Chrome load & incomplete resources, Lighthouse/load timing, home page link check, footer copyright year, parallel-request load balancer heuristic, and local blocklist/heuristic malware scan).
   - If the local malware scan flags a site as suspected, the worker calls Google Web Risk Lookup API to confirm.
   - System generates plain-English explanations from fixed templates, assigns an overall status (`Healthy`, `Has issues`, or `Critical`), and saves the report to MongoDB Atlas.

3. **Filter, Review & Export Leads (Internal Viewer)**
   - Internal viewer opens the Vercel-hosted Dashboard link.
   - Filters by District, Category, Status (`No website`, `Not audited yet`, `Healthy`, `Has issues`, `Critical`), and Issue Type (e.g., `Malware`, `502 Error`, `Slow loading`), or searches by company name.
   - Reviews the summary counts and company list, clicks a company to read its full plain-English audit report, browses the No Website list, or exports the filtered list to CSV (MVP) / Excel (v1).

### 2.2 User Stories

| ID | Role | User Story | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| US-01 | Team Operator | As a team operator, I want to run company discovery for a district and category via a server script so that we build our company list outside the internal site. | Running `npm run discover -- --district "<district>" --category "<category>"` queries Places API, deduplicates by `placeId`, logs the run in `discovery_jobs`, and prints Places API request usage to CLI/logs. |
| US-02 | System | As the system, I want to split discovered companies into "No website" and "Has website" so internal viewers can browse each group separately. | Companies with empty/null website fields get status `No website` and are skipped by the audit queue. |
| US-03 | System | As the system, I want to audit each website on our server using fixed rules and plain-English templates so results are consistent and cost-free. | Running `npm run audit -- --pending` processes queued sites, retries on transient blocks, and stores structured results + plain-English strings. |
| US-04 | Internal Viewer | As an internal viewer, I want to filter the dashboard by district, category, status, and issue type and search by company name so I can find specific companies that need help. | KPI cards and table update dynamically to match active filters and search query. |
| US-05 | Internal Viewer | As an internal viewer, I want to view a company's detailed audit report so I can see every detected issue in simple words. | Report view shows company details, overall status, `"Last audited: <date>"`, and a list of all checks with pass/fail status and plain-English explanations. |
| US-06 | Internal Viewer | As an internal viewer, I want to export the filtered company list to CSV (MVP) and Excel (v1) so I can use the list offline. | Export downloads a file (within the maximum export row limit) containing the currently filtered records with company details, status, main issue, and plain-English summary. |

---

## 3. Features & Functional Requirements

### 3.1 Access & Live Worker Trigger
- **FR-01:** `server/api/` on Vercel remains strictly read-only (`GET` only) for browsing, filtering, searching, viewing reports, and exporting data. Live search-triggered discovery (`"Audit websites"` search bar) and `"Force Refresh"` re-auditing call the separate `server/worker/` HTTP trigger service (`POST /api/worker/search-audit`, `POST /api/worker/refresh`) running on the company server / local dev machine.

### 3.2 Company Discovery (Google Places API via Server Script or Live Search)
- **FR-02:** Team operator can trigger discovery via CLI (`npm run discover -- --district "Tiruchirappalli" --category "Dental clinics"`) or from the Dashboard hero search bar (e.g., `"IT companies in trichy"` → `"Audit websites"`), which invokes the worker HTTP service.
- **FR-03:** System calls **Google Places API (New) — Text Search (Enterprise)** requesting `id`, `displayName`, `nationalPhoneNumber` / `internationalPhoneNumber`, `formattedAddress`, and `websiteUri`.
- **FR-04:** Because a single Places query returns up to 20 results per page (and ~60 total per query), the system must iterate through configured sub-areas/localities within the district until **100+ unique companies** are collected per category (or all sub-areas are exhausted).
- **FR-05:** Deduplicate companies using Google `placeId`.
- **FR-06:** Segment companies immediately:
  - If `websiteUri` is missing/empty → Status = `No website`.
  - If `websiteUri` is present → Status = `Pending audit` (labeled `"Not audited yet"`), eligible for the audit queue (`npm run audit -- --pending`).

### 3.3 Website Audit Engine (Server-Side Background Queue)
All checks run on our company server against the **home page** (MVP & v1). No AI/LLM is used; all explanations are generated via deterministic plain-text templates.

- **FR-07 (Retry & Bot-Block Protection):** If an initial HTTP/browser request fails with timeout, connection reset, or suspected anti-bot block (e.g., 403/429), retry up to 2 times with short backoff before marking the site as broken.
- **FR-08 (Error Pages & Reachability):**
  - Record HTTP status codes (`404`, `502`, other `4xx`/`5xx`), DNS lookup failures, connection timeouts, and expired/invalid SSL certificates.
  - Template example: *"The page shows a 502 error. Customers cannot open the site."*
- **FR-09 (Incomplete Loading):**
  - Open the home page in headless Chrome. Record failed network requests (images, scripts, CSS/assets returning 4xx/5xx or timing out) and runtime page/console errors.
  - Template example: *"The page does not load fully. Parts of the site are missing."*
- **FR-10 (Slow Loading):**
  - Measure server response time (TTFB) and total page load time in headless Chrome, plus Lighthouse performance score (run locally on our server).
  - Flag as `Slow loading` (`Has issues`) if total load time exceeds 3 seconds. If total load time exceeds 6 seconds, note it as severe in the explanation text only (status stays `Has issues`).
  - Template example: *"The site takes {X} seconds to load. Most visitors leave after 3."*
- **FR-11 (Broken Links & Link SSL on Home Page):**
  - Extract `<a href>` links on the home page and issue lightweight HTTP HEAD/GET requests to detect broken internal/external links (404/5xx/timeout) and HTTPS links with expired, invalid, self-signed, or mismatched SSL certificates (`link_ssl`, `Has issues`).
  - Link SSL template example: *"{N} links on this page point to sites with a security certificate problem."*
- **FR-12 (Copyright Year):**
  - Inspect page footer text for a copyright notice (`©` or `Copyright` + 4-digit year). Compare against current year (`2026`). Flag if older than current year.
  - Template example: *"Footer says {YEAR}. The site looks out of date."*
  - If no copyright year is found, record as `Not found` (do not mark as an error).
- **FR-13 (Load Balancer Need — Estimate Only):**
  - Inspect response headers and DNS records for existing CDN/load balancer indicators (e.g., Cloudflare, AWS CloudFront/ELB, Nginx proxy headers).
  - Send a burst of 10 parallel requests to the home page and measure response time degradation and 5xx error rate.
  - Compute a scoring estimate; label result strictly as **"Likely needs a load balancer"** (never stated as a certainty).
  - Template example: *"The server slows down under traffic. A load balancer would help."*
- **FR-14 (Malware & Unsafe Links):**
  - **Step 1 (Local Scan):** Compare links on the home page against locally cached free public blocklists and scan DOM for warning signs (hidden iframes, heavily obfuscated scripts, suspicious unrelated redirects). Mark as `Suspected`.
  - **Step 2 (Confirmation):** Only for sites flagged as `Suspected`, call **Google Web Risk Lookup API** to confirm. If confirmed, mark as `Confirmed Malware`.
  - Template example: *"This website contains links flagged as dangerous. Visitors may be at risk."*
- **FR-14b (Developer Credit & Generic Platform — Information Only):**
  - Detect footer developer/agency credits (`Designed by`, `Developed by`, `Website by`, `Created by`, `Built by`, `Powered by`) and store `developerName` / `developerUrl` (excluding generic platforms like WordPress, Shopify, Wix).
  - Detect generic platforms (`WordPress`, `Shopify`, `Wix`, `Squarespace`, `Weebly`, `Webflow`, `Blogger`, etc.) from meta generator, headers, and asset paths (`platform`, `isGenericPlatform`). Information only; never affects status.

### 3.4 Status Classification & Plain-English Summary
- **FR-15:** Assign each company an overall status:
  - `No website`: No website URL found in Google Places.
  - `Not audited yet` (`pending_audit`): Website URL found, awaiting server audit.
  - `Checking...` (`checking`, derived by API): Website is currently claimed and being audited; never counted as an error or `Couldn't check`.
  - `Critical`: Confirmed malware, site unreachable / 5xx / 404 on home page, or expired SSL.
  - `Has issues`: Incomplete loading, slow loading, broken links, link SSL issues, likely needs load balancer, suspected malware (unconfirmed), or outdated copyright year.
  - `Healthy`: No issues detected.
  - `Couldn't check` (`audit_failed`): Audit failed after maximum attempts.
- **FR-16:** Store a `mainIssue` short label (e.g., `Malware link found`, `Loads in 9 sec`, `502 error on page`, `Copyright 2019`, `Needs load balancer`, `No website`, `No issues`) for table display, plus full plain-English explanations for every failed check. Display `"Last audited: <date>"` on every table row of audited companies and on every Company Audit Detail view.

### 3.5 Dashboard, Filtering & Export
- **FR-17:** Display 4 KPI summary cards matching current filters: `Companies found`, `No website`, `Has issues`, `Critical`.
- **FR-18:** Provide filter controls for: `District`, `Category`, `Status` (`No website`, `Not audited yet`, `Checking...`, `Healthy`, `Has issues`, `Critical`, `Couldn't check`), `Issue Type` (including `Link SSL issues`), `Developer` (dropdown + search), `Hide generic platforms` toggle, and text search by company name.
- **FR-19:** **CSV Export (MVP)** and **Excel `.xlsx` Export (v1)**: Export records matching the current active filters (up to the configured maximum export row count) with columns: Company Name, District, Category, Phone, Address, Website, Status, Main Issue, Developer, Platform, and Last Audited.

---

## 4. Non-Functional Requirements

- **NFR-01 (Server Capacity & Performance):** Audit workers must run on a company server (or developer machine during the pilot) with ~4 CPU cores, 8 GB RAM, stable internet, and headless Chrome + Lighthouse installed.
- **NFR-02 (Concurrency & Gentleness):** Run up to ~8 website audits in parallel across *different* domains. Keep requests gentle per target site (sequential checks per site with short delays, except the brief 10 parallel-request test) so target sites are not overloaded.
- **NFR-03 (Audit Duration):** Target 10–40 seconds per website audit.
- **NFR-04 (Reliability & Job Persistence):** Audits must run in a persistent background job queue so server restarts do not lose pending audits. Failed jobs should log errors and not crash the worker pool.
- **NFR-05 (API Rate Limits & Quotas):**
  - Respect Google Web Risk API free tier (100,000 calls/month) by only calling it on locally flagged sites.
  - Track Google Places API request counts in the database (`discovery_jobs`) so the team can monitor usage against the 7,000/month free tier via server logs/CLI only (not exposed on the internal site).
- **NFR-06 (Link-Only Access Hardening):**
  - Only read (`GET`) endpoints are exposed. Nothing on the site can write data or start jobs.
  - Add `noindex` (`robots.txt`, `X-Robots-Tag: noindex` header, and `<meta name="robots" content="noindex">` tag) so search engines do not list the site.
  - Rate limiting on all API endpoints, with a stricter limit on CSV export.
  - Maximum page size and maximum export row count enforced by the API.
  - Strict input validation and sanitization on all filters and query parameters.
  - Google API keys and database credentials stored only in server environment variables, never sent to the browser.
  - Caching for dashboard count queries to keep responses fast and protect MongoDB Atlas.
  - HTTPS only.
  - *Accepted limitation:* Anyone with the Vercel link can open the site without a login.

---

## 5. Pages / Screens

| Screen | Route | Purpose & Key Elements |
| :--- | :--- | :--- |
| **Dashboard** | `/` | Home page with the motto (*"Find the companies whose websites need help, and help them."*) in the header. Sidebar nav (`Dashboard`, `Companies`, `No Website`, `Audit Reports`, `Export`). Top filters (`District`, `Category`, `Status` including `Not audited yet`, `Issue`, company name search). 4 KPI cards (`Companies found`, `No website`, `Has issues`, `Critical`). Paginated table (`Company`, `Category`, `Website`, `Status` badge including `Not audited yet`, `Main issue`, and `"Last audited: <date>"` on every row of audited companies). |
| **Companies** | `/companies` | Full searchable/filterable directory of all discovered companies with phone, address, website, quick status, and `"Last audited: <date>"` for audited companies. |
| **No Website** | `/no-website` | Pre-filtered view of companies without a website (name, phone, address, district, category) with export option. |
| **Audit Reports** | `/reports` | List of audited websites showing `"Last audited: <date>"`; clicking a row opens the **Company Audit Detail** view/drawer showing `"Last audited: <date>"`, all 7 checks, pass/fail badges, metrics (load time, HTTP code, copyright year), and plain-English explanations. |
| **Export** | `/export` | Dedicated export builder: choose District, Category, Status, Issue Type, preview matching count, and download CSV (MVP) or Excel `.xlsx` (v1). |

---

## 6. Data Requirements

### 6.1 Core Collections (MongoDB Atlas)

1. **`districts`**
   - `_id`, `name` (e.g., `"Tiruchirappalli"`), `state` (e.g., `"Tamil Nadu"`), `subAreas` (`[String]` for sub-area search pagination), `isActive`
2. **`categories`**
   - `_id`, `name` (e.g., `"Dental clinics"`), `group` (e.g., `"Health"`), `isActive`
3. **`companies`**
   - `_id`, `placeId` (unique index, from Google Places), `name`, `phone`, `address`, `websiteUrl` (nullable), `hasWebsite` (boolean), `districtId`, `categoryId`, `status` (`no_website` | `pending_audit` | `healthy` | `has_issues` | `critical`), `mainIssue` (string), `issueTypes` (`[String]`, e.g., `"malware"`, `"http_502"`, `"slow_loading"`, `"outdated_copyright"`, `"needs_load_balancer"`, `"broken_links"`, `"incomplete_loading"`), `lastAuditedAt`, `createdAt`, `updatedAt`
   - Indexes: `(districtId, categoryId, status)`, `placeId` (unique), `issueTypes` (supporting the Issue Type filter without reading `audit_reports`), and a text index on `name` for company name search.
4. **`audit_reports`**
   - `_id`, `companyId` (indexed), `auditedUrl`, `overallStatus` (`healthy` | `has_issues` | `critical`), `mainIssue`, `durationMs`
   - `checks`:
     - `reachability`: `{ status, httpCode, sslValid, sslExpiry, errorType, explanation }`
     - `incompleteLoading`: `{ status, failedAssetsCount, consoleErrorsCount, failedUrlsSample, explanation }`
     - `slowLoading`: `{ status, ttfbMs, totalLoadTimeMs, lighthouseScore, explanation }`
     - `brokenLinks`: `{ status, checkedCount, brokenCount, brokenUrlsSample, explanation }`
     - `copyright`: `{ status, detectedYear, explanation }`
     - `loadBalancer`: `{ status, isLikelyNeeded, cdnOrLbDetected, parallelTestErrorRate, parallelTestSlowdownRatio, explanation }`
     - `malware`: `{ status, localFlagged, webRiskConfirmed, threatTypes, explanation }`
   - `createdAt`
5. **`discovery_jobs`** (Server CLI/log record only; not exposed on the internal site)
   - `_id`, `districtId`, `categoryId`, `status` (`queued` | `running` | `completed` | `failed`), `placesRequestsUsed`, `companiesFound`, `newCompaniesAdded`, `errorMessage`, `startedAt`, `completedAt`

---

## 7. Integrations

| Integration | Purpose | Tier & Cost (INR) | Notes |
| :--- | :--- | :--- | :--- |
| **Google Places API (New) — Text Search (Enterprise)** | Discover businesses with name, phone, address, and `websiteUri` | 7,000 requests/month free; ~₹1,000 per 1,000 requests after (at ₹95/USD1, excl. GST) | Enterprise tier required for `websiteUri`. Pilot (~15 requests) = ₹0. 1 district × 50 categories (~250 requests) = ₹0. |
| **Google Web Risk API (Lookup)** | Confirm malware/unsafe links on locally flagged sites | 100,000 calls/month free; ~₹48 per 1,000 calls after | Called **only** when local blocklist/heuristic scan flags a site. |
| **Headless Chrome + Lighthouse (Self-Hosted)** | Page load, failed assets, console errors, speed/TTFB, performance score | ₹0 (server cost only) | Replaces paid PageSpeed API calls for full control and zero API quota bottlenecks. |
| **Free Public Malware Blocklists (Self-Hosted)** | Initial malware/unsafe-link screening | ₹0 | Synced periodically to local server (e.g., URLhaus / PhishTank / OpenPhish). |

---

## 8. Deployment

- **Frontend & Read-Only API (Vercel):** The React dashboard and read-only Express `GET` API endpoints are deployed on Vercel.
- **Database (MongoDB Atlas):** Shared cloud database storing `districts`, `categories`, `companies`, `audit_reports`, and `discovery_jobs`.
- **Discovery & Audit Workers (Company Server / Local Machine):** Discovery scripts (`npm run discover`), audit scripts (`npm run audit`), headless Chrome, Lighthouse, and the background job queue run on a company server (or a developer machine during the pilot)—**not** on Vercel—and write results directly to the same MongoDB Atlas database.
- **Vercel Serverless Limits:** Because Vercel serverless functions have short execution timeouts, CSV/Excel exports are capped at a maximum row count and dashboard queries (especially KPI counts) must be indexed and cached for fast execution.

---

## 9. Loading, Empty & Error States

- **Loading States:**
  - Dashboard/Tables: Skeleton rows or spinner while fetching filtered results; disable filter inputs briefly or debounce search (300ms).
  - Export: Show `"Preparing export..."` button state until file download starts.
- **Empty States:**
  - No companies match filters: *"No companies match your selected filters. Try clearing one or more filters."* with a `Reset Filters` button.
  - Fresh database (no discovery run yet): *"No companies discovered yet. Check back once data collection runs have completed."*
  - No Website tab empty: *"All discovered companies in this selection have a website."*
- **Error States:**
  - API/Network failure or rate limit hit: Non-blocking toast/banner with retry button (*"Could not load companies. Please try again."* or *"Too many requests. Please wait a moment."*).
  - Places API quota/billing error in Discovery CLI Job: Mark job `Failed` in `discovery_jobs`, log clear error reason to CLI/logs, and halt further Places calls.
  - Website audit timeout/block: Record in `audit_reports` after retries as unreachable/blocked rather than crashing the worker.

---

## 10. MVP Scope, Out-of-Scope Items & Success Criteria

### 10.1 MVP Scope (Pilot)
- **Data Volume:** **1 district × 3 categories** (~300 companies, ~15 Places API requests = **₹0 API cost**).
- **Audit Depth:** **Home page audit only** (plus home page links & footer).
- **Core Features:**
  - Server-side CLI scripts for Places discovery (`npm run discover`) + deduplication + split (`No website` vs `Has website`).
  - Background audit queue (`npm run audit -- --pending`) running all 7 server-side checks + Web Risk confirmation + plain-English templates.
  - Internal, read-only Dashboard hosted on Vercel with filters (District, Category, Status, Issue Type, company name search) + Company Audit Detail view + No Website view.
  - **CSV Export** of filtered results (with rate limiting and max row cap).

### 10.2 Post-MVP (v1 Full Target)
- Scale to 50+ categories and additional districts (e.g., all 38 Tamil Nadu districts).
- Excel (`.xlsx`) export alongside CSV.

### 10.3 Explicitly Out of Scope for v1
- Social media link extraction or auditing.
- Sales / CRM features (lead assignment, call logs, email outreach, deal pipelines).
- Full-site multi-page crawl (crawling beyond the home page).
- Automated monthly/recurring re-scans.
- AI-generated summaries or LLM integrations.
- User accounts, logins, roles, or web-based job-triggering controls.

### 10.4 Success Criteria
1. **Pilot Completeness:** Successfully discover 100+ unique companies per category across 1 district × 3 categories (~300+ total) with 0 duplicate `placeId`s.
2. **Audit Reliability:** ≥ 95% of companies with websites complete auditing without worker crashes; false-positive error rate from bot-blocks minimized via retries.
3. **Budget Compliance:** Pilot completes at **₹0** Google Cloud API cost.
4. **Usability & Safety:** Any internal viewer can filter by district, category, status, and issue type and export a clean CSV with plain-English explanations in under 30 seconds, while all write operations remain strictly inaccessible from the internal site.

---

## 11. Assumptions & Decisions Requiring Approval

### 11.1 Assumptions (Labeled for Review)
- **A-01 (Slow Loading Threshold):** Assumed total load time `> 3.0s` triggers `Slow loading` (`Has issues`), and `> 6.0s` is noted as severe in the explanation text only (status stays `Has issues`), matching the project plan example (*"Most visitors leave after 3"*).
- **A-02 (Copyright Outdated Threshold):** Assumed any copyright year strictly less than the current year (`< 2026`) is flagged as outdated.
- **A-03 (Load Balancer Parallel Test):** Assumed 10 parallel HTTP GET requests per site is safe and sufficient to detect server slowdown/5xx degradation without harming small business sites.
- **A-04 (Background Queue):** Assumed Redis + BullMQ (or Mongo-backed Agenda if avoiding Redis) will be used for the Node.js background job queue on the company server.
- **A-05 (Currency & Pricing):** API cost estimates use ₹95 per USD1 (excl. GST) from the project plan.

### 11.2 Decisions Requiring Your Approval
1. **Google Places Data for Internal Use:** Confirm that Google's terms allow storing and displaying Places data (names, phones, addresses, websites) on an internal link-only site.
2. **Link-Only Access:** Confirm that no login is acceptable for the internal site, and whether to add a shared password later (for example, Vercel password protection).
3. **Internal Phone/Address Data & CSV Export:** Confirm company policy on displaying business phone/address data and allowing bulk CSV downloads on the internal site.
4. **Geographic Scope After Pilot:** Confirm whether post-pilot scaling targets **Tamil Nadu only (38 districts)** (~₹2,500–₹21,400 Places API) or **all of India**.
5. **Google Cloud Billing & Budget:** Approve setting up the Google Cloud account with billing enabled (Pilot = ₹0; full Tamil Nadu budget approval needed before scaling).
6. **Districts & 50+ Categories List:** Provide or approve the exact list of districts, sub-areas, and 50+ category names.
7. **Excel Export Timing:** Confirm if **CSV only** is sufficient for MVP and `.xlsx` comes in v1, or if `.xlsx` is required in MVP.
8. **Slow Loading & Load Balancer Thresholds:** Confirm exact load-time threshold (e.g., 3s vs 5s) and whether 10 parallel requests for the load-balancer estimate is approved against external business sites.
