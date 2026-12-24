# SecRota — Step-by-Step Free-Tier Setup & Deployment Guide

This guide walks you through setting up **SecRota** end-to-end on the **best $0/month free-tier platforms**, with **automatic daily NSE End-of-Day (EOD) updates** every weekday after market close.

---

## Overview: Free-Tier Stack ($0/month, no credit card)

| Layer | Platform | Why It's the Best Free Choice | Free Tier Limits | Estimated Usage |
| --- | --- | --- | --- | --- |
| **Code & Daily Cron** | **GitHub** + **GitHub Actions** | Runs automatically even when your PC is off; supports 2× daily catch-up | 2,000 min/month (public repos: unlimited) | ~2 min/month |
| **Database** *(recommended)* | **Supabase** (PostgreSQL) | Managed Postgres with instant REST API & Row Level Security | 500 MB database, 50k MAU | ~8 MB for 5 yrs (38 indices) |
| **Web Hosting + API** | **Vercel** (Hobby) | Fast global CDN, instant deploys on `git push`, serverless `/api/*` proxies | 100 GB bandwidth/month | < 1 GB/month |
| **Alternative Hosts** | **Cloudflare Pages** / **Netlify** | Great static SPA alternatives (note: `/api/stock-eod` needs Vercel) | Unlimited static bandwidth | < 1 GB/month |

> **Important:** You can start with **just GitHub + Vercel (Option 1)** in ~5 minutes using the bundled official NSE EOD snapshot (`public/data/indices-eod.json`). Add **Supabase (Option 2)** when you want a live PostgreSQL database backing the app.

---

## Step 1: Push the Project to GitHub

1. Create a free account at [github.com](https://github.com) (if you don't have one).
2. Click **New repository**:
   - Name: `secrota` (or any name you like)
   - Visibility: **Private** or **Public** (Public gives unlimited GitHub Actions minutes)
   - Do **not** initialize with README or `.gitignore` (this repo already has both).
3. In PowerShell inside `d:\Startup_2026\SecRota`, run:
   ```powershell
   git init
   git add .
   git commit -m "feat: initial SecRota Relative Cycle Graph app"
   git branch -M main
   git remote add origin https://github.com/<YOUR-USERNAME>/secrota.git
   git push -u origin main
   ```

> **Note on `.env`:** `.gitignore` already excludes `.env` and `.env.local`, so secrets will never be committed.

---

## Step 2: Turn On Automatic Daily EOD Updates (GitHub Actions)

The workflow file [`.github/workflows/eod-sync.yml`](.github/workflows/eod-sync.yml) is already configured to run every **Monday–Friday**:
- **18:45 IST** (`13:15 UTC`) — primary run after NSE publishes `ind_close_all_DDMMYYYY.csv`
- **20:30 IST** (`15:00 UTC`) — safety catch-up run in case NSE posts late

To verify and enable it:
1. Open your repository on GitHub → go to **Settings → Actions → General**.
2. Under **Workflow permissions**, select **Read and write permissions** → click **Save**.
   *(Required so the bot can commit the refreshed `public/data/indices-eod.json` snapshot.)*
3. Go to the **Actions** tab → click **Daily NSE EOD Sync** → click **Run workflow** once to test.
4. You should see a green checkmark within ~30 seconds.

**That's it for Option 1 (Snapshot mode)!** Skip to **Step 4 (Vercel)** if you don't need a database yet.

---

## Step 3: Set Up Supabase Free-Tier PostgreSQL *(Recommended)*

### 3.1 Create Project & Tables
1. Sign up at [supabase.com](https://supabase.com) → **New project**.
   - Choose a nearby region (e.g., **Mumbai `ap-south-1`** for lowest latency in India).
   - Save your database password somewhere safe.
2. Once the project is ready, open **SQL Editor → New Query**.
3. Copy the entire contents of [`supabase/schema.sql`](supabase/schema.sql), paste it in, and click **Run**.
   This creates:
   - `public.indices` (38 official NSE index metadata rows)
   - `public.index_eod_prices` (daily OHLC, Close, P/E, P/B, Div Yield)
   - `public.sync_logs` (audit trail of every daily sync)
   - Read-only public Row Level Security (only the private service role key can write).

### 3.2 Grab Your API Keys
Go to **Project Settings → API** and copy these 3 values:
- **Project URL** (`https://<project-ref>.supabase.co`)
- **`anon` `public` key** (safe for browser / frontend)
- **`service_role` `secret` key** (PRIVATE — backend/GitHub Actions only, never expose in frontend!)

### 3.3 Seed the Existing 5-Year History Once (Locally)
1. Copy `.env.example` to `.env` in `d:\Startup_2026\SecRota`:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Fill in `.env`:
   ```env
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<your-anon-key>

   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
   ```
3. Upload all existing historical trading days (`2022-01-03` → latest, ~46,000 rows, ~8 MB) once:
   ```powershell
   # Load .env variables into current PowerShell session and seed Supabase
   Get-Content .env | Where-Object { $_ -match '^[^#].*=' } | ForEach-Object {
     $k, $v = $_ -split '=', 2
     [Environment]::SetEnvironmentVariable($k.Trim(), $v.Trim(), 'Process')
   }
   npm run data:supabase-seed
   ```
4. Verify in Supabase → **Table Editor → `index_eod_prices`** (you should see ~46,000+ rows).

### 3.4 Connect GitHub Actions to Supabase
1. On GitHub, go to **Settings → Secrets and variables → Actions → New repository secret**.
2. Add these **two** secrets:
   - `SUPABASE_URL` → `https://<project-ref>.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY` → `<your-service-role-key>`
3. Now every weekday at **18:45 & 20:30 IST**, GitHub Actions automatically:
   - Fetches new official NSE EOD CSVs
   - Upserts them into Supabase Postgres
   - Updates the bundled JSON snapshot fallback

> **Keep-Alive Tip:** Supabase pauses free projects after 7 days of zero DB activity. Because GitHub Actions writes to your database **every weekday**, your free Supabase project stays active permanently!

---

## Step 4: Deploy the Web App on Vercel (Free Tier)

1. Go to [vercel.com](https://vercel.com) → sign in with **GitHub**.
2. Click **Add New → Project** → import your `secrota` repository.
3. Confirm settings (auto-detected from [`vercel.json`](vercel.json)):
   - Framework Preset: **Vite**
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. **Environment Variables** *(add only if using Supabase)*:
   - **Frontend (Required for Supabase UI):**
     - `VITE_SUPABASE_URL` = `https://<project-ref>.supabase.co`
     - `VITE_SUPABASE_ANON_KEY` = `<your-anon-key>`
   - **Optional Serverless Cron (`/api/sync`):**
     - `SUPABASE_URL` = `https://<project-ref>.supabase.co`
     - `SUPABASE_SERVICE_ROLE_KEY` = `<your-service-role-key>`
     - `SYNC_SECRET` = any long random string (protects `/api/sync`)
5. Click **Deploy**.
   - Within ~60 seconds, you get a live HTTPS URL like `https://secrota.vercel.app`.
   - Every time GitHub Actions pushes a new EOD snapshot or you push code, Vercel automatically redeploys!
   - The **individual NSE stock comparison proxy** ([`api/stock-eod.js`](api/stock-eod.js)) works automatically at `/api/stock-eod?symbol=RELIANCE`.

> **Note on Vercel Cron:** `vercel.json` includes a daily weekday cron targeting `/api/sync`. If you prefer **only** GitHub Actions to run daily sync (to avoid running both), you can remove the `"crons"` block from `vercel.json` — GitHub Actions already handles both Supabase upserts and snapshot commits.

---

## Optional: Local Windows Daily Auto-Sync (No Cloud Needed)

If you want to keep your local copy at `d:\Startup_2026\SecRota` automatically updated every evening without using GitHub:

```powershell
npm run data:schedule-windows
```

This runs [`scripts/register-daily-sync.ps1`](scripts/register-daily-sync.ps1) to register a Windows Task Scheduler job (`SecRota Daily NSE EOD Sync`) running Mon–Fri at **18:45** and **20:30** local time, with automatic catch-up when your PC wakes up.

To verify or remove it later:
```powershell
Get-ScheduledTask -TaskName "SecRota Daily NSE EOD Sync"
Unregister-ScheduledTask -TaskName "SecRota Daily NSE EOD Sync" -Confirm:$false
```

---

## Daily Maintenance & Useful Commands

| Task | Command |
| --- | --- |
| Run app locally (includes live **Sync Latest EOD** button) | `npm run dev` |
| Typecheck + production build | `npm run typecheck && npm run build` |
| Fetch only missing recent NSE trading days | `npm run data:sync` |
| Full historical backfill from official NSE archives | `npm run data:backfill` |
| One-time upload of entire JSON history to Supabase | `npm run data:supabase-seed` |
| Incremental sync + upload to Supabase | `npm run data:supabase-sync` |
| Register Windows Task Scheduler daily sync | `npm run data:schedule-windows` |

---

## Verification Checklist

- [ ] GitHub repo pushed & Actions **Read and write permissions** enabled.
- [ ] Manual **Daily NSE EOD Sync** workflow run passes with green checkmark.
- [ ] *(If using Supabase)* `public.indices` has `38` rows and `public.index_eod_prices` has `45,000+` rows.
- [ ] Live Vercel URL loads with green dot `NSE EOD · <latest date>` in top-right header.
- [ ] Badge shows **`Supabase DB`** (if connected to Supabase) or **`Static EOD`** (snapshot mode).
- [ ] Clicking **Search / Add** and entering an NSE stock like `RELIANCE` plots it via `/api/stock-eod` tagged `Yahoo EOD`.

---

## Troubleshooting

- **GitHub Actions fails with `403` on `git push`:**
  Enable **Settings → Actions → General → Workflow permissions → Read and write permissions**.
- **NSE archive returns HTTP `403` or `404`:**
  - `404` is normal on NSE market holidays and weekends — the script skips them automatically.
  - `403` usually means temporary rate limiting from running full backfills back-to-back. Wait a few minutes; daily incremental runs only make 1–5 requests and rarely hit limits.
- **App still shows `Static EOD` instead of `Supabase DB`:**
  Confirm both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set in Vercel → **Settings → Environment Variables**, then trigger a **Redeploy** (Vite reads `VITE_*` variables at build time).
- **Header pill turns amber:**
  That means the latest EOD date is more than 2 weekdays old. Check the GitHub Actions run log or run `npm run data:sync` locally.
- **Want to avoid `SYNC_SECRET` errors with Vercel Cron?**
  Either keep syncing via GitHub Actions (recommended) and delete `"crons"` from `vercel.json`, or use [cron-job.org](https://cron-job.org) (free) to send `GET https://<your-app>.vercel.app/api/sync` with header `Authorization: Bearer <SYNC_SECRET>` at `18:45 IST` and `20:30 IST` Mon–Fri.
