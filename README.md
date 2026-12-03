# Website Audit Software

**Motto:** Find the companies whose websites need help, and help them.

## Folder Structure

- **`client/`** — What the manager sees (the React dashboard and audit report viewer, hosted on Vercel).
- **`server/api/`** — Gives data to the dashboard (read-only `GET` API hosted on Vercel).
- **`server/worker/`** — Finds companies and checks their websites (CLI scripts, headless Chrome, Lighthouse, and audit queue running on the company server).
- **`shared/`** — Common rules used by both sides (status labels, issue types, Mongoose models, classification rules, and plain-English templates).
