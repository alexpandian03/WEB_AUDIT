# Coding Agent Rules: Website Audit Software

**Sources of Truth:** `PRD.md`, `DESIGN.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`  
Every implementation task must follow these rules strictly.

---

## 1. General Discipline & Pre-Flight Checks

- **Inspect First:** Always read the relevant files in `shared/`, `client/`, `server/api/`, or `server/worker/` and the corresponding `.md` specification before writing or modifying code.
- **Follow Project Documents:** Treat `PRD.md`, `DESIGN.md`, `ARCHITECTURE.md`, `DATABASE.md`, and `API.md` as authoritative.
- **Flag Conflicts:** If you discover any conflict or ambiguity between documents (or between a document and existing code), **stop and inform the user** instead of silently choosing.
- **No Unrelated Changes:** Keep changes tightly scoped to the requested task. Avoid refactoring unrelated code or making unrequested style/architecture changes.

---

## 2. Project & Folder Structure (Two-Runtime Boundary)

- **Strict Runtime Isolation:**
  - `client/` and `server/api/` run on **Vercel**. They must **never** import from `server/worker/`, and must **never** use Playwright, Puppeteer, Lighthouse, or Google API keys.
  - `server/worker/` runs on the **company server** (or developer machine during the pilot). It **never** runs on Vercel.
  - `shared/` holds code shared across runtimes (constants, Mongoose models, status classification rules, plain-English templates, filter validation) and must have **zero runtime-specific dependencies** (no React, no Express, no Playwright/Lighthouse).
- **Follow `ARCHITECTURE.md` Folder Layout:** Place new files in their designated module (`shared/`, `client/`, `server/api/`, `server/worker/`).

---

## 3. Code Quality, Naming & Component Reuse

- **Reuse Existing Patterns:** Reuse shared helpers, constants, Mongoose models, UI components (`StatusBadge`, `KpiCard`, `FilterBar`, `DataTable`, `AuditDrawer`), and API middleware rather than duplicating logic.
- **One Source of Truth:**
  - Status keys, UI labels, issue type keys, status classification rules, and plain-English templates live **only** in `shared/`.
  - Visual tokens and status colors live **only** in `DESIGN.md` / the shared theme config. Never hardcode or duplicate them inside individual components.
- **No AI / LLM Calls:** Never add AI or LLM calls anywhere in v1. All audit explanations must come exclusively from the deterministic template functions in `shared/rules/templates.ts`.
- **Small, Clear Functions:** Keep functions single-purpose with shallow nesting and early returns. Use consistent `camelCase` for variables/functions, `PascalCase` for React components/types, and `UPPER_SNAKE_CASE` for constants/env keys.

---

## 4. Business Rules (Keep Consistent Everywhere)

- **Slow Loading:** Total load time `> 3` seconds = `"Slow loading"` (`has_issues`). Total load time `> 6` seconds is noted as `"severe"` in the explanation text only; overall status stays `has_issues`.
- **Load Balancer Estimate:** The parallel-request test uses **10 parallel requests**. Results must always be worded as **"likely needs"** a load balancer—never stated as a certainty.
- **Pending Audit Label:** `pending_audit` must always be displayed in the UI as **`"Not audited yet"`**.
- **Last Audited Date:** Display `"Last audited: <date>"` on every table row of audited companies and on every Company Audit Detail view.

---

## 5. Type Safety & Dependency Management

- **Strict TypeScript:** Avoid `any`; type all API payloads, Mongoose documents, and component props using shared types from `shared/`.
- **Minimal Dependencies:** Do not add new npm packages without a clear need already justified by `ARCHITECTURE.md`. Never add Redis, BullMQ, Agenda, or auth/ORM libraries unless approved.

---

## 6. Database & API Access Rules

- **Read-Only API (`server/api/`):**
  - Never add `POST`, `PUT`, `PATCH`, or `DELETE` routes to `server/api/`. Non-`GET` requests must return `405 Method Not Allowed`.
  - Never use the `worker_readwrite` database user in `server/api/`; `server/api/` must only use `vercel_readonly`.
  - Never expose `discovery_jobs` on the public/internal API.
  - Reuse the MongoDB connection across serverless invocations (`globalThis` cache) and follow the exact response `{ data, meta }` and error `{ error: { code, message } }` shapes in `API.md`.
- **Worker Trigger API (`server/worker/`):**
  - Live `"Audit websites"` search and `"Force Refresh"` triggers (`POST /api/worker/search-audit`, `POST /api/worker/refresh`, `GET /api/worker/status`) live exclusively in `server/worker/` (company server / local dev), never in `server/api/`.
- **Database Changes (`DATABASE.md`):**
  - Follow `DATABASE.md` exactly. Any new collection, field, or index must be added to `DATABASE.md` first (or in the same change) with approval.
  - Keep `companies` self-sufficient for list/filter views (`status`, `mainIssue`, `issueTypes[]`, `lastAuditedAt`, `claimedAt`, `auditAttempts`) so list/filter queries never read `audit_reports`.
  - Keep `npm run seed` idempotent (safe to run multiple times without duplicating districts or categories).

---

## 7. Security, Secrets & Untrusted Data

- **Secrets:** Never hardcode or print secrets (MongoDB URIs, Google Places/Web Risk API keys). Read them from environment variables only. Never commit `.env` files; maintain `.env.example` files with placeholder values for both runtimes.
- **Treat All Third-Party Data as Untrusted:**
  - Escape/sanitize company names, addresses, website text, and URLs in the React UI (never use `dangerouslySetInnerHTML`).
  - Neutralize CSV formula injection (prefix cells starting with `=`, `+`, `-`, `@`, `\t`, `\r`) in `/api/export/csv` and `/api/export/xlsx`.
  - Validate and sanitize every query parameter (`districtId`, `categoryId`, `status`, `issueType`, `q`, `page`, `limit`) on the server before querying MongoDB.
- **Noindex & Limits:** Preserve `noindex` (`robots.txt`, `X-Robots-Tag`, meta tag), rate limiting, max page size (`50`), and max export row cap (`2000`).

---

## 8. Error Handling & Audit Worker Safety

- **Error Handling:** Never swallow errors silently or leak stack traces/DB internals in API responses. Return standard `400`, `404`, `405`, `429`, and `503` responses in `server/api/`.
- **Gentle Website Visits (`server/worker/`):**
  - Visit one page at a time per target site (except the single configured 10-parallel-request load balancer check).
  - Put explicit timeouts on every HTTP and browser request.
  - Always close every Playwright/Puppeteer browser context/page inside a `finally` block.
  - Never exceed the configured worker concurrency (`AUDIT_CONCURRENCY`, default `8`) or `LOAD_BALANCER_PARALLEL_REQUESTS` (`10`).
- **Quota Tracking:** Every Google Places and Web Risk API call must go through the project's tracking counters (`discovery_jobs` / logs). Never call live Google APIs in automated tests—always use mocks.

---

## 9. Testing

- **Required Test Coverage:**
  - Unit tests for status classification rules (`shared/rules/statusClassifier.ts`) and plain-English templates (`shared/rules/templates.ts`).
  - API integration tests for `GET`-only enforcement (`405`), query validation (`400`), pagination limits, and export row caps.
  - Mocked unit/integration tests for every auditor in `server/worker/src/auditors/` (no live network or Google API calls).
- **Verify Before Reporting Done:** Run the relevant test suite after your final edit and report the exact results.

---

## 10. Documentation & Git / Change Discipline

- **One Feature Per Task:** Make small, focused changes. Do not bundle unrelated features or cleanups.
- **Keep Docs in Sync:** Whenever implemented behavior, schemas, or endpoints change, update the matching `.md` file (`PRD.md`, `DESIGN.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`) in the same change.
- **End-of-Task Report:** Finish every task with a concise report containing:
  1. **Changed files**
  2. **Tests run** (exact command and pass/fail scope)
  3. **Items needing user approval** (if any)
