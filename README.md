# SecRota — Relative Cycle Graph (RRG)

A production-ready, free-tier **Relative Cycle Graph / Relative Rotation Graph (RRG)** web app for Indian NSE sectoral, thematic, broad, and factor indices — powered by **official NSE India End-of-Day archives** with **zero paid APIs**.

## Primary Data Source (Authoritative & Free)
- **Official NSE India daily index close archives**:
  `https://nsearchives.nseindia.com/content/indices/ind_close_all_DDMMYYYY.csv`
- Includes official closing prices, P/E, P/B, and Dividend Yield for 38 curated indices (Nifty 500, Nifty 50, all 17 core sectoral/thematic indices, plus factor & broad-market indices).
- **One-time backfill** downloads historical trading days (`2022-01-03` onward) into a compact columnar JSON snapshot (~392 KB raw / ~100 KB gzipped) and optionally into **Supabase Postgres**.
- Optional **individual NSE stock comparison** (`/api/stock-eod`) uses Yahoo Finance EOD via a serverless proxy and is clearly tagged `Yahoo EOD`.

## Free-Tier Backend Architecture ($0/month)
| Layer | Service | Free Tier Limit | Usage |
| --- | --- | --- | --- |
| **Database** | Supabase PostgreSQL | 500 MB forever | ~8 MB for 5 yrs of 38 indices |
| **Daily EOD Cron** | GitHub Actions | 2,000 min/month | ~1 min/month (Mon–Fri 18:45 IST) |
| **Frontend + Proxy** | Vercel / Cloudflare Pages | Unlimited static | Static SPA + optional `/api/stock-eod` |

The app works **immediately out of the box** using the bundled official NSE EOD snapshot (`public/data/indices-eod.json`). When `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured, it seamlessly reads from live **Supabase PostgreSQL**.

## Quick Start
```bash
npm install
npm run dev
```

### Data Commands
```bash
# One-time historical backfill from official NSE archives (2022 to present)
npm run data:backfill

# Daily incremental sync (only fetches missing trading days)
npm run data:sync

# Incremental sync + upload to Supabase Postgres
npm run data:supabase-sync
```

## Deploying Free Tier (Supabase + GitHub Actions + Vercel)
1. Create a free Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in the SQL Editor.
2. Add GitHub repo secrets: `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
3. Enable GitHub Actions — [`.github/workflows/eod-sync.yml`](.github/workflows/eod-sync.yml) runs automatically Mon–Fri at **18:45 IST** after NSE publishes EOD CSVs.
4. Deploy the repo to Vercel (free tier) with optional env vars `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## RRG Methodology
- **Default (`EMA Ratio`)**:
  - `Strength Trend (RS-Ratio) = 100 × EMA(RS, fast) / EMA(RS, slow)`
  - `Strength Momentum = 100 + (EMA(Trend, smooth) / EMA(Trend, base) - 1) × 150`
  - Weekly defaults: `fast=5, slow=30, base=12, smooth=2` (calibrated to NSE sectoral rotation vs Nifty 500).
- **Optional (`JdK Z-Score`)**: Standardized rolling z-score around `(100, 100)`, configurable via the **Model** popover in the toolbar.
- **Quadrants**:
  - **Recovering** (`Trend < 100, Momentum ≥ 100`)
  - **Accelerating** (`Trend ≥ 100, Momentum ≥ 100`)
  - **Decelerating** (`Trend ≥ 100, Momentum < 100`)
  - **Underperforming** (`Trend < 100, Momentum < 100`)

## Keyboard Shortcuts
- `Space` — Play / Pause cycle animation
- `←` / `→` — Step backward / forward one period
- `Esc` — Clear pinned symbol / close popover
