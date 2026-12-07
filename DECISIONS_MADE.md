# Decisions Made During Implementation

This file records safe, document-aligned decisions made where specifications were open or unspecified.

| # | Decision | Reason | Files Affected |
| :--- | :--- | :--- | :--- |
| 1 | **Web Risk Monthly Usage Counter Storage:** Store the monthly Google Web Risk Lookup call counter (`YYYY-MM` + `callsUsed`) in `server/worker/data/webrisk-usage.json` (git-ignored) alongside the local blocklist cache, rather than adding a new MongoDB collection. | Keeps the 5-collection schema in `DATABASE.md` unchanged while persistently enforcing `WEB_RISK_MONTHLY_CALL_CAP` (`90000`) across worker runs. | `server/worker/src/services/webRiskClient.ts`, `server/worker/.env.example`, `.gitignore` |
| 2 | **Public Malware Blocklist Feeds:** `npm run blocklist:sync` syncs URLhaus (`text_online`) and OpenPhish (`feed.txt`) by default, skipping feeds that require paid/registered keys (e.g., PhishTank API key). | Both feeds are free, unauthenticated, and reliable; failed feed fetches fall back gracefully to any existing local cache. | `server/worker/src/services/blocklistSync.ts` |
