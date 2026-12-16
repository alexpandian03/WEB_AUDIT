# Design System & UX Specification: Website Audit Software

**Product:** Website Audit Software (Internal Read-Only Tool)  
**Source of Truth:** `PRD.md`  
**Design Goal:** Clarity, scanability, and zero-friction filtering for non-technical internal viewers.

---

## 1. Visual Direction & Design Principles

### 1.1 Visual Direction
A restrained, high-clarity **operational directory** aesthetic inspired by classic editorial tables and utility dashboards.
- **Light-first canvas:** Crisp off-white page background with pure white surfaces (`#FFFFFF`) and subtle 1px borders (`#E2E8F0`) instead of heavy drop shadows.
- **Anchored navigation:** A dark navy sidebar (`#14284B`) provides constant spatial orientation and visual contrast against the light data canvas.
- **Semantic restraint:** Color is reserved almost exclusively for **status communication** (`Critical`, `Has issues`, `No website`, `Healthy`, `Not audited yet`) and the primary interactive accent (teal `#0D9488`).
- **No decorative clutter:** No gradients, glassmorphism, hero illustrations, or unnecessary card chrome. Every pixel must help an internal viewer scan, filter, understand an issue, or export data.

### 1.2 Core Design Principles
1. **Plain-English First:** Technical metrics (TTFB, HTTP codes, Lighthouse scores) are secondary to plain-English explanations.
2. **Instant Scanability:** Table rows, KPI numbers, and status badges must be readable at a glance with consistent alignment and generous cell padding.
3. **Predictable Filtering:** Filters stay pinned above the table, reflect active state clearly, and always offer a one-click reset.
4. **Honest Feedback:** Clearly distinguish `"Not audited yet"` from `"Healthy"`, `"No website"` from `"Critical"`, and `"Likely needs a load balancer"` (estimate) from confirmed errors.

---

## 2. Colors & Typography

### 2.1 Color Tokens

| Token | Hex | Usage |
| :--- | :--- | :--- |
| **Brand & Surface** | | |
| `--bg-sidebar` | `#14284B` | Left navigation sidebar background |
| `--bg-sidebar-active` | `#0D9488` | Active navigation item background |
| `--bg-canvas` | `#F8FAFC` | Main page background |
| `--bg-surface` | `#FFFFFF` | Cards, tables, filter bar, drawers |
| `--bg-surface-subtle` | `#F1F5F9` | Table header background, hover rows, skeleton placeholders |
| `--border-default` | `#E2E8F0` | Card, table, and input borders |
| `--border-strong` | `#CBD5E1` | Input focus-adjacent or divider emphasis |
| **Text** | | |
| `--text-primary` | `#0F172A` | Headings, company names, KPI numbers |
| `--text-secondary` | `#475569` | Table secondary text, labels, explanations |
| `--text-muted` | `#64748B` | Captions, `"Last audited: <date>"`, empty values (`—`) |
| `--text-on-dark` | `#FFFFFF` | Sidebar title and active nav text |
| `--text-on-dark-muted` | `#CBD5E1` | Inactive sidebar nav items |
| **Interactive** | | |
| `--accent-primary` | `#0D9488` | Primary buttons (Export CSV), active links, focus rings |
| `--accent-primary-hover` | `#0F766E` | Hover state for primary buttons |
| **Semantic Status** | | |
| `--status-critical-bg` | `#FEE2E2` | `Critical` badge background |
| `--status-critical-text` | `#B91C1C` | `Critical` badge & KPI accent |
| `--status-issues-bg` | `#FEF3C7` | `Has issues` badge background |
| `--status-issues-text` | `#B45309` | `Has issues` badge & KPI accent |
| `--status-noweb-bg` | `#DBEAFE` | `No website` badge background |
| `--status-noweb-text` | `#1D4ED8` | `No website` badge & KPI accent |
| `--status-healthy-bg` | `#DCFCE7` | `Healthy` badge background |
| `--status-healthy-text` | `#15803D` | `Healthy` badge & check pass state |
| `--status-pending-bg` | `#F1F5F9` | `Not audited yet` badge background |
| `--status-pending-text` | `#475569` | `Not audited yet` badge text |
| `--status-checking-bg` | `#E0F2FE` | `Checking...` badge background (paired with animated spinner) |
| `--status-checking-text` | `#0369A1` | `Checking...` badge text & spinner |

### 2.2 Typography
- **Font Family:** `Inter`, system-ui, `-apple-system`, `Segoe UI`, `Roboto`, sans-serif.
- **Monospace Family (URLs / HTTP codes / metrics):** `ui-monospace`, `SFMono-Regular`, `Menlo`, monospace (used sparingly for raw URLs or status codes inside the Audit Detail view).
- **Numeric Alignment:** Enable `font-variant-numeric: tabular-nums` on all KPI counts, dates, load times, and pagination numbers.

| Role | Size / Line-Height | Weight | Usage |
| :--- | :--- | :--- | :--- |
| **Page Title** | `24px / 32px` | `700` (Bold) | Top of each screen (`Dashboard`, `Companies`, etc.) |
| **Motto / Subtitle** | `14px / 20px` | `400` (Regular) | Header motto on Dashboard |
| **KPI Value** | `28px / 36px` | `700` (Bold) | 4 summary cards on Dashboard |
| **Section Heading** | `16px / 24px` | `600` (Semibold) | Audit Detail sections, Export card title |
| **Body / Table Cell** | `14px / 20px` | `400` / `500` | Company names (`500`), explanations (`400`) |
| **Table Header / Label** | `12px / 16px` | `600` (Semibold) | Column headers, filter labels |
| **Badge / Meta** | `12px / 16px` | `500` / `600` | Status pills, `"Last audited: <date>"` |

---

## 3. Spacing & Layout System

### 3.1 Base Unit & Scale
Use a **4px base unit** with standard spacing steps:
- `4px` (`xs`): Tight icon-to-text gaps
- `8px` (`sm`): Badge padding, compact element gaps
- `12px` (`md`): Form label-to-input spacing, table cell vertical padding
- `16px` (`lg`): Grid gutter between KPI cards and filter controls
- `24px` (`xl`): Section spacing, card internal padding
- `32px` (`2xl`): Main content outer padding on desktop

### 3.2 Application Shell
- **Sidebar:** Fixed `240px` width on desktop (`>= 1024px`), collapsible drawer on tablet/mobile.
- **Main Content Area:** Fluid width with `max-width: 1440px` centered inside the remaining viewport, `24px`–`32px` padding.
- **Border Radius:**
  - Cards, tables, drawers: `8px`
  - Inputs, buttons, select dropdowns: `6px`
  - Status badges: `9999px` (pill)

---

## 4. Reusable Components

### 4.1 Status Badge
- **Rule:** Every status uses a single pill component with fixed text and semantic color pair (see Section 2.1). Never truncate status text.
- **Supported Labels:**
  - `Critical` (Red)
  - `Has issues` (Amber)
  - `No website` (Blue)
  - `Healthy` (Green)
  - `Not audited yet` (Neutral Slate — maps to `pending_audit`)
  - `Checking...` (Sky Blue `#E0F2FE` / `#0369A1` with animated spinner — derived when `pending_audit` is actively claimed)
  - `Couldn't check` (Red — maps to `audit_failed` after max attempts)

### 4.2 KPI Summary Card
- **Structure:** White card (`#FFFFFF`), `1px` border (`#E2E8F0`), `8px` radius, `16px 20px` padding.
- **Content:** Muted label (`13px`) above bold tabular number (`28px`).
- **Semantic Accent:** `Companies found` uses `--text-primary`; `No website` uses `--status-noweb-text`; `Has issues` uses `--status-issues-text`; `Critical` uses `--status-critical-text`.
- **Behavior:** Clicking a status KPI card may optionally apply that Status filter (except `Companies found`, which resets Status to `All`).

### 4.3 Data Table
- **Header:** Sticky or top-aligned `#F1F5F9` row, `12px` semibold `#475569` text, `12px 16px` cell padding.
- **Rows:** `1px` bottom border (`#E2E8F0`), `14px 16px` cell padding, subtle `#F8FAFC` hover state on clickable rows.
- **Audited Date Rule:** Every row for an audited company (`Healthy`, `Has issues`, `Critical`) must display `"Last audited: <date>"` (e.g., `Last audited: 03 Dec 2026`) in muted `12px` text beneath the `Main issue` or in a dedicated subtle line. Companies with `No website` or `Not audited yet` omit this line.
- **Pagination Bar:** Bottom of table showing `Showing X–Y of Z companies`, page size indicator (capped by API max page size), and `Previous` / `Next` buttons.

### 4.4 Company Audit Detail Drawer / View
- **Trigger:** Clicking any audited company row on Dashboard, Companies, or Audit Reports.
- **Header:** Company Name, District & Category breadcrumb, clickable external Website link (opens in new tab with `rel="noopener noreferrer"`), overall **Status Badge**, and `"Last audited: <date>"`.
- **Check List (7 Standardized Cards/Rows):**
  1. Malware & Unsafe Links
  2. Error Pages & Reachability
  3. Incomplete Loading
  4. Slow Loading
  5. Broken Links (Home Page)
  6. Load Balancer Need *(explicitly labeled as an estimate)*
  7. Copyright Year
- **Each Check Item Displays:** Check name, Pass/Fail/Warning/Not Found pill, plain-English explanation (prominent, `14px`), and compact supporting metric (e.g., `Load time: 9.2s` or `HTTP 502`) underneath in muted text.

### 4.5 Buttons
- **Primary (`Export CSV`):** `#0D9488` fill, `#FFFFFF` text, `6px` radius, `38px` height.
- **Secondary (`Reset Filters`, `Previous`/`Next`):** `#FFFFFF` fill, `1px` `#CBD5E1` border, `#0F172A` text.
- **Disabled State:** `50%` opacity, `not-allowed` cursor (e.g., while export is generating or on first/last page).

---

## 5. Navigation & Forms

### 5.1 Navigation
- **Sidebar Items (6 items, exact order):**
  1. `Dashboard` (`/`)
  2. `Categories` (`/categories`)
  3. `Companies` (`/companies`)
  4. `No Website` (`/no-website`)
  5. `Audit Reports` (`/reports`)
  6. `Export` (`/export`)
- **Active State:** `#0D9488` background pill with `#FFFFFF` text and icon.
- **Worker Trigger Controls:** The Dashboard hero search bar (`"Audit websites"`) and `"Force Refresh"` / `"Auditing: X/Y"` progress badge communicate with `server/worker/` (`VITE_WORKER_API_URL` / `/worker-api`), while `server/api/` remains read-only. No login or user profile menu.

### 5.2 Filter Bar & Search Form
- **Hero Search Bar (Dashboard):** Clean search prompt (`"Find what's holding a website back."`, input + `"Audit websites"` primary button, quick example chips) to trigger live discovery + auditing via `server/worker/`.
- **Pill Filter Panel & Results Bar:**
  - Results header with live count (`Results X of Y`), summary badges (`Broken Links`, `Outdated`, `SSL Issues`), `Search results...`, sort select (`Most broken links`, `Name A–Z`, `Last audited`), collapsible `Filters` button, and `Export CSV` button.
  - Collapsible 3-column pill filter panel: `COPYRIGHT STATUS` (`All`, `Current`, `Outdated`, `No Year`, `Missing`, `Couldn't Check`), `BROKEN LINKS & SSL` (`All`, `Has broken`, `None found`, `Has SSL issues`), and `DEVELOPER ATTRIBUTION` (`All developers` select, `Filter by agency or developer name...`, `Hide generic platforms` toggle), alongside District/Category/Status dropdowns when browsing all records.
- **Data Table (Website Audit View):**
  - Default Dashboard & Audit Reports views focus on companies with websites (`hasWebsite: true`; companies without websites remain in the dedicated `No Website` view).
  - Columns: `WEBSITE` (letter avatar + company name + clickable domain URL), `COPYRIGHT` (status pill `Current` / `Outdated` / `No year` / `Unknown` + year or `Checking...` / `In queue`), `DEVELOPER` (agency name + `Agency` or `None found`), `BROKEN LINKS` (`X / Y` ratio or `Scanning...` / `Queued`), `LINK SSL ISSUES` (`None found` / issue count / `—`), `AUDIT LOGS` (`View Logs ->` button, `Auditing now`, or `In queue`).
- **Reset Action:** Show a `Reset Filters` link/button whenever any filter is non-default.
- **URL Sync:** Sync active filters to URL query parameters so views can be bookmarked or shared with the manager.

---

## 6. Loading, Empty & Error States

| State | Visual Treatment | Copy & Action |
| :--- | :--- | :--- |
| **Loading (Table/KPIs)** | Animated pulse skeleton bars matching 4 KPI cards and 8 table rows (`#E2E8F0` / `#F1F5F9`). | No blocking full-page spinner. Keep sidebar and filter bar visible. |
| **Loading (Export)** | Button shows inline spinner + `"Preparing export..."` and is disabled until download starts. | Prevents duplicate clicks against rate-limited export endpoint. |
| **Empty (Filtered)** | Centered clean card inside table area with subtle icon. | *"No companies match your selected filters. Try clearing one or more filters."* + `Reset Filters` button. |
| **Empty (No Data Yet)** | Centered clean card inside table area. | *"No companies discovered yet. Check back once data collection runs have completed."* |
| **Empty (No Website)** | Centered clean card inside `/no-website`. | *"All discovered companies in this selection have a website."* |
| **Error (API / Network)** | Top-of-content dismissible alert banner (`#FEE2E2` background, `#B91C1C` border/text). | *"Could not load companies. Please try again."* + `Retry` button. |
| **Error (Rate Limit 429)** | Inline warning banner (`#FEF3C7` background, `#B45309` text). | *"Too many requests. Please wait a moment before trying again."* |
| **Error (Export Cap)** | Inline helper note on `/export` and toast if limit exceeded. | Inform viewer of the maximum export row limit and suggest narrowing filters. |

---

## 7. Interactions & Animations

- **Restrained Motion:** Use fast, subtle CSS transitions (`150ms ease-out`) only for hover states, drawer slide-in, and focus rings. No decorative bounce or parallax animations.
- **Table Row Click:** Clicking an audited company row opens the Audit Detail Drawer smoothly from the right (`200ms ease-out`) without losing current filter or scroll position.
- **URL Link Safety:** External website URLs open in a new tab (`target="_blank" rel="noopener noreferrer"`) with a small external-link icon so viewers know they are leaving the internal tool.
- **Debounce:** Company name search waits `300ms` after typing stops before calling the API.

---

## 8. Responsive Behavior

| Breakpoint | Layout Behavior |
| :--- | :--- |
| **Desktop (`>= 1024px`)** | Fixed `240px` left sidebar; 4-column KPI grid; 5-column filter bar; full data table. |
| **Tablet (`768px – 1023px`)** | Collapsible sidebar (hamburger button in top header); 2×2 KPI grid; 2–3 column wrapping filter bar; horizontally scrollable table container. |
| **Mobile (`< 768px`)** | Slide-over sidebar drawer; 2×2 KPI grid; stacked filter controls; table switches to compact stacked company cards (Company Name, Status Badge, Main Issue, Last Audited date) for readability without horizontal scrolling. |

---

## 9. Accessibility Requirements

- **Contrast:** All text and status badge combinations must meet **WCAG 2.1 AA** (`>= 4.5:1` for normal text, `>= 3:1` for large text/UI borders).
- **Keyboard Navigation:** Full `Tab` order across sidebar links, filter selects, search input, table rows, drawer close button (`Escape` closes drawer), and pagination.
- **Focus Indicators:** Visible `2px` `#0D9488` focus ring (`outline-offset: 2px`) on all interactive elements; never remove browser focus outlines.
- **Semantic HTML & ARIA:**
  - Use `<nav>`, `<main>`, `<header>`, `<table>`, `<thead>`, `<tbody>` properly.
  - Status badges must convey status via text, never color alone.
  - Drawers must trap focus when open and restore focus to the triggering row when closed.
  - Live regions (`aria-live="polite"`) announce filter result counts and error banners.

---

## 10. Page-Level Layout Guidance

### 10.1 Dashboard (`/`)
1. **Header:** Page title `Dashboard` + Motto subtitle: *"Find the companies whose websites need help, and help them."*
2. **Filter Bar:** `District`, `Category`, `Status` (including `Not audited yet`), `Issue Type`, `Search` input, and `Export CSV` quick button on the right.
3. **KPI Row:** 4 equal-width cards (`Companies found`, `No website`, `Has issues`, `Critical`).
4. **Main Table:** Columns: `Company`, `Category`, `Website`, `Status` (badge), `Main issue` (with `"Last audited: <date>"` shown on every row of audited companies). Clicking an audited row opens the Audit Detail Drawer.

### 10.2 Companies (`/companies`)
1. **Header:** Page title `Companies` + brief subtitle explaining this is the full discovered directory.
2. **Filter Bar:** Same shared filter bar component.
3. **Directory Table:** Columns: `Company` (with address below in muted text), `Phone`, `District / Category`, `Website`, `Status` (badge), and `"Last audited: <date>"` for audited companies.

### 10.3 No Website (`/no-website`)
1. **Header:** Page title `No Website` + subtitle (*"Companies with no website listed on Google Places"*).
2. **Filter Bar:** `District`, `Category`, `Search` (`Status` locked/hidden since all rows are `No website`) + `Export CSV` button.
3. **Table:** Columns: `Company`, `Category`, `District`, `Phone`, `Address`, `Status` (`No website` badge).

### 10.4 Audit Reports (`/reports`)
1. **Header:** Page title `Audit Reports`.
2. **Filter Bar:** `District`, `Category`, `Status` (`Healthy`, `Has issues`, `Critical`), `Issue Type`, `Search`.
3. **Table:** Columns: `Company`, `Website`, `Status` (badge), `Main issue`, `Last audited: <date>`.
4. **Detail View / Drawer:** Opens on row click; displays `"Last audited: <date>"`, company info, overall status, and all 7 plain-English check results.

### 10.5 Export (`/export`)
1. **Header:** Page title `Export`.
2. **Centered Configuration Card (`max-width: 640px`):**
   - Filter selectors (`District`, `Category`, `Status`, `Issue Type`).
   - Live matching record count preview (e.g., `"1,240 companies match your selection"`).
   - Clear notice of maximum export row cap (due to serverless limits).
   - Primary `Download CSV` button (MVP) and `Download Excel (.xlsx)` button (v1).
