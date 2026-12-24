import { useState } from 'react';
import { CheckCircle2, Cloud, Download, ExternalLink, Loader2, RefreshCw, Server, Terminal } from 'lucide-react';
import type { EodDataset, RrgTailSlice } from '../lib/types';

interface DataSourcesViewProps {
  dataset: EodDataset;
  slices: RrgTailSlice[];
  benchmarkLabel: string;
  onRefreshDataset: () => Promise<void>;
}

export function DataSourcesView({
  dataset,
  slices,
  benchmarkLabel,
  onRefreshDataset,
}: DataSourcesViewProps) {
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      // Try local dev sync middleware first, then reload dataset
      const res = await fetch('/api/sync-local', { method: 'POST' });
      if (res.ok) {
        const body = (await res.json()) as { output?: string };
        await onRefreshDataset();
        setSyncMsg({
          ok: true,
          text: body.output?.split('\n').pop() || 'Synced latest official NSE EOD data.',
        });
      } else {
        await onRefreshDataset();
        setSyncMsg({
          ok: true,
          text: 'Reloaded latest data. For automated daily EOD updates, enable GitHub Actions or Windows Task Scheduler below.',
        });
      }
    } catch {
      await onRefreshDataset();
      setSyncMsg({
        ok: false,
        text: 'Local auto-sync endpoint is only active during `npm run dev`. Run `npm run data:sync` in terminal or enable daily cron.',
      });
    } finally {
      setSyncing(false);
    }
  };
  const handleExportRrgCsv = () => {
    const header = [
      'Symbol',
      'Benchmark',
      'Date',
      'Quadrant',
      'Strength_Trend',
      'Strength_Momentum',
      'Delta_Trend',
      'Delta_Momentum',
      'Period_Return_Pct',
      'Benchmark_Return_Pct',
      'Alpha_Pct',
      'Close',
      'Source',
    ];
    const lines = [
      header.join(','),
      ...slices.map((s) =>
        [
          `"${s.label}"`,
          `"${benchmarkLabel}"`,
          s.current.date,
          s.quadrant,
          s.current.trend.toFixed(2),
          s.current.momentum.toFixed(2),
          s.deltaTrend.toFixed(2),
          s.deltaMomentum.toFixed(2),
          s.periodReturnPct.toFixed(2),
          s.benchmarkReturnPct.toFixed(2),
          s.relativeReturnPct.toFixed(2),
          s.current.close.toFixed(2),
          s.source,
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `secrota-rrg-${benchmarkLabel.toLowerCase().replace(/\s+/g, '-')}-${dataset.toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0e0e10] p-5">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-[18px] font-semibold text-white tracking-tight">
              Authoritative Data & Free-Tier Backend
            </h1>
            <p className="mt-1 text-[12px] text-[#8c9099]">
              Zero paid APIs. Official NSE India daily EOD archives ingested once for history, then synced incrementally on weekdays.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncNow}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 text-[12px] font-medium text-emerald-300 hover:bg-emerald-500/20 cursor-pointer disabled:opacity-50"
            >
              {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Sync Latest EOD
            </button>
            <button
              type="button"
              onClick={handleExportRrgCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#f5a524]/40 bg-[#f5a524]/15 px-3 py-1.5 text-[12px] font-medium text-[#f5b042] hover:bg-[#f5a524]/25 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {syncMsg && (
          <div
            className={`rounded border px-3 py-2 text-[11.5px] ${
              syncMsg.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            {syncMsg.text}
          </div>
        )}

        {/* Live metrics cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Trading Days" value={dataset.tradingDays.toLocaleString('en-IN')} />
          <StatCard label="Official Indices" value={String(dataset.catalog.filter((c) => c.source !== 'YAHOO_EOD').length)} />
          <StatCard label="History Start" value={dataset.fromDate} mono />
          <StatCard label="Latest EOD" value={dataset.toDate} mono highlight />
        </div>

        {/* Active primary source */}
        <section className="rounded-lg border border-white/[0.08] bg-[#131316] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <h2 className="text-[13.5px] font-semibold text-white">
                Primary Source: NSE India Official Index Archives
              </h2>
            </div>
            <a
              href="https://www.niftyindices.com/reports/historical-data"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-[#f5a524] hover:underline"
            >
              niftyindices.com <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <p className="text-[12px] leading-relaxed text-[#a0a4ad]">
            Historical and daily EOD closes (plus P/E, P/B, and Dividend Yield) are fetched directly from
            NSE&rsquo;s public archive endpoint:
          </p>
          <pre className="overflow-x-auto rounded border border-white/[0.06] bg-[#0e0e10] px-3 py-2 font-mono text-[11px] text-[#d6d8de]">
            https://nsearchives.nseindia.com/content/indices/ind_close_all_DDMMYYYY.csv
          </pre>
          <p className="text-[11px] text-[#7e828c]">
            Active backend mode:{' '}
            <span className="font-medium text-white">
              {dataset.backendMode === 'supabase'
                ? 'Live Supabase PostgreSQL (free tier)'
                : 'Bundled Official EOD Snapshot (auto-updated via GitHub Actions)'}
            </span>
          </p>
        </section>

        {/* Free tier architecture */}
        <section className="rounded-lg border border-white/[0.08] bg-[#131316] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[#818cf8]" />
            <h2 className="text-[13.5px] font-semibold text-white">
              Zero-Cost Production Architecture ($0/month)
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 text-[11.5px]">
            <div className="rounded border border-white/[0.06] bg-[#0f0f13] p-3">
              <div className="font-semibold text-white">1. Supabase Postgres</div>
              <p className="mt-1 text-[#8c9099] leading-relaxed">
                500 MB free tier forever. 5 years of 38 indices uses only ~8 MB. Run{' '}
                <code className="font-mono text-[10.5px] text-[#f5b042]">supabase/schema.sql</code> once.
              </p>
            </div>
            <div className="rounded border border-white/[0.06] bg-[#0f0f13] p-3">
              <div className="font-semibold text-white">2. GitHub Actions Cron</div>
              <p className="mt-1 text-[#8c9099] leading-relaxed">
                Runs Mon–Fri at 18:45 IST via{' '}
                <code className="font-mono text-[10.5px] text-[#f5b042]">.github/workflows/eod-sync.yml</code>.
                Upserts new EOD rows to Supabase and commits the fresh snapshot.
              </p>
            </div>
            <div className="rounded border border-white/[0.06] bg-[#0f0f13] p-3">
              <div className="font-semibold text-white">3. Vercel / Pages Host</div>
              <p className="mt-1 text-[#8c9099] leading-relaxed">
                Free static CDN + optional serverless{' '}
                <code className="font-mono text-[10.5px] text-[#f5b042]">/api/stock-eod</code> proxy for adding individual NSE stocks.
              </p>
            </div>
          </div>
        </section>

        {/* Commands */}
        <section className="rounded-lg border border-white/[0.08] bg-[#131316] p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[#4ade80]" />
            <h2 className="text-[13.5px] font-semibold text-white">Data Sync Commands</h2>
          </div>
          <div className="space-y-2 font-mono text-[11px]">
            <CmdRow desc="One-time historical backfill (2022–present)" cmd="npm run data:backfill" />
            <CmdRow desc="Incremental daily update (only new trading days)" cmd="npm run data:sync" />
            <CmdRow desc="Register automatic daily Windows sync (18:45 & 20:30 IST)" cmd="npm run data:schedule-windows" />
            <CmdRow desc="One-time upload of full history to Supabase Postgres" cmd="npm run data:supabase-seed" />
            <CmdRow desc="Incremental update + upload to Supabase Postgres" cmd="npm run data:supabase-sync" />
          </div>
        </section>

        <div className="flex items-center gap-2 rounded border border-white/[0.06] bg-[#111115] px-3.5 py-2.5 text-[11px] text-[#8c9099]">
          <Server className="h-3.5 w-3.5 shrink-0 text-[#f5a524]" />
          Individual equity lookups (via &ldquo;Add Index / Stock&rdquo;) are clearly tagged as{' '}
          <span className="text-white font-medium">Yahoo EOD</span> and kept separate from official NSE index archive rows.
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  mono,
  highlight,
}: {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
}) {
  return (
    <div className="rounded-lg border border-white/[0.08] bg-[#131316] px-3.5 py-3">
      <div className="text-[10.5px] uppercase tracking-wider text-[#7e828c]">{label}</div>
      <div
        className={`mt-1 text-[17px] font-semibold tabular-nums ${mono ? 'font-mono text-[14px]' : ''} ${
          highlight ? 'text-[#f5a524]' : 'text-white'
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function CmdRow({ desc, cmd }: { desc: string; cmd: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/[0.06] bg-[#0e0e10] px-3 py-2">
      <span className="font-sans text-[11px] text-[#8c9099]">{desc}</span>
      <code className="text-[#f5b042]">{cmd}</code>
    </div>
  );
}
