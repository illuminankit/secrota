import { Activity, Database, LayoutGrid } from 'lucide-react';

export type ActiveTab = 'rrg' | 'matrix' | 'data';

interface TopTabsProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  latestDate: string | null;
  backendMode: 'supabase' | 'snapshot';
  onOpenMenu?: () => void;
}

function isDataStale(latestDate: string | null): boolean {
  if (!latestDate) return true;
  const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const latest = new Date(`${latestDate}T00:00:00Z`);
  let weekdaysBehind = 0;
  const cursor = new Date(latest);
  cursor.setUTCDate(cursor.getUTCDate() + 1);
  while (cursor <= nowIst) {
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) weekdaysBehind++;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  // Consider stale if more than 1 trading weekday behind (accounts for NSE holidays / pre-close hours)
  return weekdaysBehind > 2;
}

export function TopTabs({ activeTab, onChangeTab, latestDate, backendMode }: TopTabsProps) {
  const stale = isDataStale(latestDate);
  const formattedLatest = latestDate
    ? new Date(`${latestDate}T00:00:00Z`).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '—';

  const tabs: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'rrg', label: 'Relative Cycle Graph', icon: <Activity className="h-3.5 w-3.5" /> },
    { id: 'matrix', label: 'Sector Matrix', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
    { id: 'data', label: 'Data & Backend', icon: <Database className="h-3.5 w-3.5" /> },
  ];

  return (
    <header className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#121215] px-2.5 select-none">
      <div className="flex items-center gap-1 overflow-x-auto">
        <div className="mr-2 flex items-center gap-1.5 pr-2.5 border-r border-white/[0.08]">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#f59e0b]/15 text-[#f5a524] font-bold text-[11px] ring-1 ring-[#f59e0b]/30">
            S
          </span>
          <span className="text-[12.5px] font-semibold tracking-tight text-white/95">
            SecRota
          </span>
        </div>

        <nav className="flex items-center gap-0.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`group relative flex items-center gap-1.5 rounded-t px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#1a1a1f] text-[#f5a524]'
                    : 'text-[#8c9099] hover:bg-white/[0.03] hover:text-[#e5e5e7]'
                }`}
              >
                <span className={active ? 'text-[#f5a524]' : 'text-[#6c7078] group-hover:text-[#b4b8c0]'}>
                  {tab.icon}
                </span>
                {tab.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#f5a524]" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="hidden sm:flex items-center gap-2 text-[11px]">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 ${
            stale
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
              : 'border-white/[0.08] bg-white/[0.03] text-[#a2a6ae]'
          }`}
          title={
            stale
              ? 'Data may be behind the latest NSE trading day — run Sync in Data & Backend tab'
              : 'Authoritative end-of-day source: Official NSE India Index Close Archives'
          }
        >
          <span className={`h-1.5 w-1.5 rounded-full ${stale ? 'bg-amber-400' : 'bg-emerald-400'}`} />
          NSE EOD · <span className="tabular-nums text-white/85">{formattedLatest}</span>
        </span>
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 font-medium ${
            backendMode === 'supabase'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/25 bg-amber-500/10 text-amber-300/90'
          }`}
          title={
            backendMode === 'supabase'
              ? 'Connected to Supabase free-tier PostgreSQL backend'
              : 'Serving official NSE EOD snapshot (configure Supabase env vars to switch to live DB)'
          }
        >
          {backendMode === 'supabase' ? 'Supabase DB' : 'Static EOD'}
        </span>
      </div>
    </header>
  );
}
