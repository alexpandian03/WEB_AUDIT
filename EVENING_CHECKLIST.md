# Evening Checklist (After Adding Your Keys)

Follow these steps in order once your MongoDB Atlas users and Google Cloud API keys are ready:

1. **Create your local `.env` files** (never commit these):
   - Copy `server/worker/.env.example` → `server/worker/.env` and fill in `MONGODB_URI` (`worker_readwrite`), `GOOGLE_PLACES_API_KEY`, and `GOOGLE_WEB_RISK_API_KEY`.
   - Copy `server/api/.env.example` → `server/api/.env` and fill in `MONGODB_URI` (`vercel_readonly`).

2. **Verify read-only API database user:**
   ```bash
   npm run db:check --workspace=server/api
   ```
   Confirm `READ: PASS` and `WRITE REJECTED: PASS`.

3. **Seed districts and categories (idempotent):**
   ```bash
   npm run seed
   ```

4. **Verify Atlas + Google API keys (1 minimal Places call + 1 harmless Web Risk call):**
   ```bash
   npm run keys:check
   ```
   Confirm all 3 checks print `PASS`.

5. **Download free public malware blocklists to local disk:**
   ```bash
   npm run blocklist:sync
   ```

6. **Run your first real discovery step-by-step:**
   - **Step A (Plan only, 0 API calls):**
     ```bash
     npm run discover -- --district "Tiruchirappalli" --category "Dental clinics" --dry-run
     ```
   - **Step B (1 API request on 1 sub-area):**
     ```bash
     npm run discover -- --district "Tiruchirappalli" --category "Dental clinics" --sub-area "Srirangam" --max-requests 1
     ```
   - **Step C (1 full sub-area):**
     ```bash
     npm run discover -- --district "Tiruchirappalli" --category "Dental clinics" --sub-area "Srirangam"
     ```
   - **Step D (1 full category):**
     ```bash
     npm run discover -- --district "Tiruchirappalli" --category "Dental clinics"
     ```

7. **Audit the first 5 pending websites:**
   ```bash
   npm run audit -- --pending --limit 5
   ```

8. **Remove any demo data before showing your manager:**
   ```bash
   npm run demo:clear
   ```
   *(Optional: run `npm run demo:seed` first if you want to preview all statuses including `"Checking..."`, `"Couldn't check"`, developer credits, generic platforms, and `Link SSL issues` in the dashboard before running real discovery, then clear with `npm run demo:clear`.)*
