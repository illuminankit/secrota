import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  QUADRANT_META,
  type IndexCatalogItem,
  type RrgTailSlice,
} from '../lib/types';

type SortKey = 'label' | 'quadrant' | 'trend' | 'momentum';
type SortDir = 'asc' | 'desc';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  benchmarks: IndexCatalogItem[];
  benchmarkId: string;
  onChangeBenchmark: (id: string) => void;
  catalog: IndexCatalogItem[];
  activeIds: string[]; // Symbols currently listed in the sidebar table
  visibleIds: Set<string>; // Symbols checked to display on the graph
  slicesById: Map<string, RrgTailSlice>;
  hoveredId: string | null;
  pinnedId: string | null;
  onHoverId: (id: string | null) => void;
  onTogglePin: (id: string) => void;
  onToggleVisible: (id: string) => void;
  onToggleAllVisible: (next: boolean) => void;
  onAddSymbol: (id: string) => void;
  onRemoveSymbol: (id: string) => void;
  onFetchStock: (ticker: string) => Promise<void>;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  benchmarks,
  benchmarkId,
  onChangeBenchmark,
  catalog,
  activeIds,
  visibleIds,
  slicesById,
  hoveredId,
  pinnedId,
  onHoverId,
  onTogglePin,
  onToggleVisible,
  onToggleAllVisible,
  onAddSymbol,
  onRemoveSymbol,
  onFetchStock,
}: SidebarProps) {
  const [compareFilter, setCompareFilter] = useState<'all' | 'sectoral' | 'thematic' | 'broad' | 'factor'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [stockLoading, setStockLoading] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);

  const activeSet = useMemo(() => new Set(activeIds), [activeIds]);

  const availableToAdd = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((item) => {
      if (item.id === benchmarkId) return false;
      if (compareFilter !== 'all' && item.category !== compareFilter) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.shortName.toLowerCase().includes(q) ||
        item.nseName.toLowerCase().includes(q)
      );
    });
  }, [catalog, benchmarkId, compareFilter, searchQuery]);

  const rows = useMemo(() => {
    const items = activeIds
      .map((id) => ({
        id,
        item: catalog.find((c) => c.id === id),
        slice: slicesById.get(id),
      }))
      .filter((r): r is { id: string; item: IndexCatalogItem; slice: RrgTailSlice | undefined } =>
        Boolean(r.item),
      );

    if (!sortKey) return items;

    const quadOrder = {
      Accelerating: 4,
      Recovering: 3,
      Decelerating: 2,
      Underperforming: 1,
    };

    return [...items].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'label') cmp = a.item.label.localeCompare(b.item.label);
      else if (sortKey === 'quadrant') {
        cmp = (a.slice ? quadOrder[a.slice.quadrant] : 0) - (b.slice ? quadOrder[b.slice.quadrant] : 0);
      } else if (sortKey === 'trend') {
        cmp = (a.slice?.current.trend ?? -Infinity) - (b.slice?.current.trend ?? -Infinity);
      } else if (sortKey === 'momentum') {
        cmp = (a.slice?.current.momentum ?? -Infinity) - (b.slice?.current.momentum ?? -Infinity);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [activeIds, catalog, slicesById, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      if (sortDir === 'desc') setSortDir('asc');
      else {
        setSortKey(null);
        setSortDir('desc');
      }
    } else {
      setSortKey(key);
      setSortDir(key === 'label' ? 'asc' : 'desc');
    }
  };

  const allChecked = activeIds.length > 0 && activeIds.every((id) => visibleIds.has(id));

  const handleStockAdd = async () => {
    const ticker = searchQuery.trim().toUpperCase();
    if (!ticker) return;
    setStockLoading(true);
    setStockError(null);
    try {
      await onFetchStock(ticker);
      setSearchQuery('');
      setDropdownOpen(false);
    } catch (err) {
      setStockError(err instanceof Error ? err.message : 'Stock lookup unavailable');
    } finally {
      setStockLoading(false);
    }
  };

  if (collapsed) {
    return (
      <div className="relative flex w-8 shrink-0 flex-col items-center border-r border-white/[0.08] bg-[#121215] py-2">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex h-7 w-6 items-center justify-center rounded border border-white/[0.08] bg-[#18181c] text-[#9ca0a8] hover:text-white cursor-pointer"
          title="Expand sidebar"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <aside className="relative flex w-[348px] xl:w-[376px] max-w-full shrink-0 flex-col border-r border-white/[0.08] bg-[#121215] text-[12px]">
      {/* Collapse handle along divider */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className="hidden md:flex absolute -right-2.5 top-1/2 z-20 h-9 w-5 -translate-y-1/2 items-center justify-center rounded border border-white/[0.10] bg-[#1a1a1f] text-[#8c9099] hover:border-white/25 hover:text-white cursor-pointer"
        title="Collapse sidebar"
      >
        <ChevronLeft className="h-3 w-3" />
      </button>

      {/* Top controls: Benchmark + Add Comparison */}
      <div className="shrink-0 space-y-2.5 border-b border-white/[0.08] px-3 py-3">
        <div className="flex items-center gap-2">
          <label
            htmlFor="benchmark-select"
            className="w-[100px] shrink-0 text-[11.5px] font-medium text-[#8c9099]"
          >
            Benchmark
          </label>
          <div className="relative flex-1">
            <select
              id="benchmark-select"
              value={benchmarkId}
              onChange={(e) => onChangeBenchmark(e.target.value)}
              className="h-7 w-full rounded border border-white/[0.10] bg-[#18181c] px-2.5 text-[11.5px] font-medium text-white/95 outline-none transition-colors hover:border-white/20 focus:border-[#f5a524]/70 cursor-pointer"
            >
              {benchmarks.map((b) => (
                <option key={b.id} value={b.id} className="bg-[#18181c] text-white">
                  {b.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-[100px] shrink-0 text-[11.5px] font-medium text-[#8c9099]">
            Add Comparison
          </span>
          <div className="flex flex-1 items-center gap-1.5 min-w-0">
            <div className="relative w-[84px] shrink-0">
              <select
                value={compareFilter}
                onChange={(e) =>
                  setCompareFilter(
                    e.target.value as 'all' | 'sectoral' | 'thematic' | 'broad' | 'factor',
                  )
                }
                aria-label="Filter comparison indices"
                className="h-7 w-full rounded border border-white/[0.10] bg-[#18181c] px-2 text-[11px] text-white/90 outline-none hover:border-white/20 focus:border-[#f5a524]/70 cursor-pointer"
              >
                <option value="all" className="bg-[#18181c]">Indices</option>
                <option value="sectoral" className="bg-[#18181c]">Sectoral</option>
                <option value="thematic" className="bg-[#18181c]">Thematic</option>
                <option value="broad" className="bg-[#18181c]">Broad</option>
                <option value="factor" className="bg-[#18181c]">Factor</option>
              </select>
            </div>

            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#6e727c]" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setDropdownOpen(true)}
                onBlur={() => setTimeout(() => setDropdownOpen(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setDropdownOpen(true);
                  setStockError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setDropdownOpen(false);
                  if (e.key === 'Enter' && availableToAdd.length === 0 && searchQuery.trim()) {
                    e.preventDefault();
                    handleStockAdd();
                  }
                }}
                placeholder="Search / Add"
                className="h-7 w-full rounded border border-white/[0.10] bg-[#18181c] pl-6.5 pr-2 text-[11px] text-white placeholder-[#686d76] outline-none hover:border-white/20 focus:border-[#f5a524]/70"
              />

              {dropdownOpen && (
                <div className="absolute right-0 top-[calc(100%+4px)] z-40 max-h-64 w-64 overflow-y-auto rounded-md border border-white/[0.12] bg-[#18181d] p-1 shadow-2xl">
                  {availableToAdd.slice(0, 24).map((item) => {
                    const already = activeSet.has(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          onAddSymbol(item.id);
                          setSearchQuery('');
                          setDropdownOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[11px] hover:bg-white/[0.06] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-white/90">{item.label}</div>
                          <div className="text-[9.5px] uppercase tracking-wider text-[#6e727c]">
                            {item.category}
                          </div>
                        </div>
                        {already ? (
                          <span className="text-[9.5px] text-emerald-400">Added</span>
                        ) : (
                          <Plus className="h-3.5 w-3.5 shrink-0 text-[#f5a524]" />
                        )}
                      </button>
                    );
                  })}

                  {searchQuery.trim().length >= 2 && (
                    <div className="mt-1 border-t border-white/[0.08] pt-1">
                      <button
                        type="button"
                        disabled={stockLoading}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleStockAdd();
                        }}
                        className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[11px] text-[#f5a524] hover:bg-[#f5a524]/10 cursor-pointer disabled:opacity-50"
                      >
                        <span className="truncate">
                          Fetch NSE stock <strong>{searchQuery.trim().toUpperCase()}.NS</strong>
                        </span>
                        {stockLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                        ) : (
                          <Plus className="h-3.5 w-3.5 shrink-0" />
                        )}
                      </button>
                      <p className="px-2 pb-1 text-[9.5px] text-[#686d76]">
                        Via /api/stock-eod proxy (Yahoo Finance EOD)
                      </p>
                    </div>
                  )}

                  {availableToAdd.length === 0 && searchQuery.trim().length < 2 && (
                    <p className="px-2 py-2 text-[11px] text-[#7e828c]">No matching indices.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {stockError && (
          <p className="rounded border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[10.5px] text-rose-300">
            {stockError}
          </p>
        )}
      </div>

      {/* Column headers */}
      <div className="grid shrink-0 grid-cols-[22px_minmax(0,1fr)_96px_50px_50px_18px] items-center gap-1 border-b border-white/[0.08] bg-[#141418] px-2.5 py-2 text-[10.5px] font-medium text-[#7e828c] select-none">
        <button
          type="button"
          onClick={() => onToggleAllVisible(!allChecked)}
          className={`flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border transition-colors cursor-pointer ${
            allChecked
              ? 'border-[#f5a524] bg-[#f5a524] text-[#0e0e10]'
              : 'border-white/25 bg-transparent hover:border-white/50'
          }`}
          title={allChecked ? 'Hide all' : 'Show all'}
        >
          {allChecked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
        </button>

        <SortHeader label="Symbol" active={sortKey === 'label'} dir={sortDir} onClick={() => handleSort('label')} align="left" />
        <SortHeader label="Type" active={sortKey === 'quadrant'} dir={sortDir} onClick={() => handleSort('quadrant')} align="center" />
        <SortHeader label="Trend" title="Strength Trend (RS-Ratio)" active={sortKey === 'trend'} dir={sortDir} onClick={() => handleSort('trend')} align="right" />
        <SortHeader label="Mom." title="Strength Momentum" active={sortKey === 'momentum'} dir={sortDir} onClick={() => handleSort('momentum')} align="right" />
        <span />
      </div>

      {/* Rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04]">
        {rows.map(({ id, item, slice }) => {
          const checked = visibleIds.has(id);
          const isActive = hoveredId === id || pinnedId === id;
          const qMeta = slice ? QUADRANT_META[slice.quadrant] : null;

          return (
            <div
              key={id}
              onMouseEnter={() => onHoverId(id)}
              onMouseLeave={() => onHoverId(null)}
              onClick={() => {
                if (checked) onTogglePin(id);
                else onToggleVisible(id);
              }}
              className={`group grid grid-cols-[22px_minmax(0,1fr)_96px_50px_50px_18px] items-center gap-1 px-2.5 py-[7px] transition-colors cursor-pointer ${
                isActive ? 'bg-white/[0.065]' : 'hover:bg-white/[0.035]'
              } ${!checked ? 'opacity-50' : ''}`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleVisible(id);
                }}
                aria-label={`Toggle ${item.label}`}
                className={`flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border transition-colors cursor-pointer ${
                  checked
                    ? 'border-[#f5a524] bg-[#f5a524] text-[#0e0e10]'
                    : 'border-white/25 bg-transparent hover:border-white/50'
                }`}
              >
                {checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
              </button>

              <span
                className={`truncate text-[11.5px] font-medium ${
                  isActive ? 'text-white' : 'text-[#d9dbe0]'
                }`}
                title={item.label}
              >
                {item.label}
              </span>

              <div className="flex justify-center">
                {slice && qMeta ? (
                  <span
                    className="inline-flex w-[92px] items-center justify-center rounded-[4px] border px-1.5 py-[2px] text-[10px] font-medium leading-none tracking-tight"
                    style={{
                      backgroundColor: qMeta.badgeBg,
                      borderColor: qMeta.badgeBorder,
                      color: qMeta.badgeText,
                    }}
                  >
                    {slice.quadrant}
                  </span>
                ) : (
                  <span className="text-[10px] text-[#5e626a]">—</span>
                )}
              </div>

              <span className="text-right font-mono text-[11px] tabular-nums text-[#d6d8de]">
                {slice ? slice.current.trend.toFixed(2) : '—'}
              </span>

              <span className="text-right font-mono text-[11px] tabular-nums text-[#d6d8de]">
                {slice ? slice.current.momentum.toFixed(2) : '—'}
              </span>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveSymbol(id);
                }}
                aria-label={`Remove ${item.label}`}
                title="Remove from list"
                className="flex items-center justify-center text-[#5c6068] hover:text-white/90 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}

        {rows.length === 0 && (
          <div className="px-4 py-8 text-center text-[11.5px] text-[#7e828c]">
            Use &ldquo;Add Comparison&rdquo; above to add Nifty sectoral or thematic indices.
          </div>
        )}
      </div>

      {/* Footer count */}
      <div className="flex shrink-0 items-center justify-between border-t border-white/[0.08] bg-[#101013] px-3 py-1.5 text-[10px] text-[#6e727c]">
        <span>
          {visibleIds.size} of {activeIds.length} plotted
        </span>
        <span className="font-mono tabular-nums">Center: 100, 100</span>
      </div>
    </aside>
  );
}

function SortHeader({
  label,
  title,
  active,
  dir,
  onClick,
  align,
}: {
  label: string;
  title?: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
  align: 'left' | 'center' | 'right';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title ?? `Sort by ${label}`}
      className={`flex items-center gap-0.5 hover:text-white/90 transition-colors cursor-pointer ${
        align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start'
      } ${active ? 'text-[#f5a524]' : ''}`}
    >
      <span className="truncate">{label}</span>
      {active && (dir === 'asc' ? <ArrowUp className="h-2.5 w-2.5 shrink-0" /> : <ArrowDown className="h-2.5 w-2.5 shrink-0" />)}
    </button>
  );
}
