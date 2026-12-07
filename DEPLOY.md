# Deployment Guide (Vercel + MongoDB Atlas)

This project uses **two separate Vercel projects** from the same Git repository, plus your **company server (or local machine)** for running `server/worker/`. Nothing from `server/worker/` ever runs on Vercel.

---

## 1. MongoDB Atlas Setup (Prerequisite)

1. Create two database users on your `web_audit` database:
   - **`vercel_readonly`**: Built-in `read` role on `web_audit` only, with a strong generated password.
   - **`worker_readwrite`**: Built-in `readWrite` role on `web_audit` only, with a strong generated password.
2. **Network Access Note:** Because Vercel serverless functions use dynamic IPs, add `0.0.0.0/0` to Atlas Network Access (only acceptable because `vercel_readonly` has read-only permissions and a strong password).

---

## 2. Vercel Project 1: Read-Only API (`server/api`)

Deploy the API **first** so you have its URL for the frontend.

1. In Vercel, click **Add New → Project** and import this repository.
2. Set **Root Directory** to: `server/api`
3. Add **Environment Variables**:
   - `MONGODB_URI` = `mongodb+srv://vercel_readonly:<STRONG_PASSWORD>@<CLUSTER>.mongodb.net/web_audit?retryWrites=true&w=majority`
   - `MAX_PAGE_SIZE` = `50`
   - `MAX_EXPORT_ROWS` = `2000`
   - `ALLOWED_ORIGIN` = `https://<your-frontend-project>.vercel.app` *(update this immediately after Project 2 is created)*
4. Click **Deploy**.
5. Note the deployed API URL (e.g., `https://web-audit-api.vercel.app`).

---

## 3. Vercel Project 2: React Dashboard (`client`)

1. In Vercel, click **Add New → Project** and import the **same** repository again.
2. Set **Root Directory** to: `client`
3. Framework Preset: **Vite** (Build Command: `npm run build`, Output Directory: `dist`).
4. Add **Environment Variables**:
   - `VITE_API_BASE_URL` = `https://<your-api-project>.vercel.app` *(no trailing slash)*
5. Click **Deploy**.
6. Go back to **Project 1 (`server/api`) → Settings → Environment Variables**, set `ALLOWED_ORIGIN` to your exact frontend URL (`https://<your-frontend-project>.vercel.app`), and **Redeploy** Project 1.

---

## 4. Verify the Deployment

1. **API Health Check:**
   ```bash
   curl -i https://<your-api-project>.vercel.app/api/health
   ```
   Expected: `HTTP/2 200`, `x-robots-tag: noindex, nofollow`, and `{"data":{"status":"ok"},...}`.
2. **Read-Only Guard Check:**
   ```bash
   curl -i -X POST https://<your-api-project>.vercel.app/api/companies
   ```
   Expected: `HTTP/2 405` (`METHOD_NOT_ALLOWED`).
3. **Frontend Check:**
   - Open `https://<your-frontend-project>.vercel.app` in your browser.
   - Verify `/robots.txt` returns `Disallow: /`.
   - Verify the Dashboard loads KPIs and companies cleanly.
