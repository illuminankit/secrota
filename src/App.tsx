import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { TopTabs, type ActiveTab } from './components/TopTabs';
import { Sidebar } from './components/Sidebar';
import { TimelineBrush } from './components/TimelineBrush';
import { RrgCanvas } from './components/RrgCanvas';
import { SectorHeatmapView } from './components/SectorHeatmapView';
import { DataSourcesView } from './components/DataSourcesView';
import { fetchStockComparison, loadEodDataset } from './lib/dataLoader';
import {
  computeSymbolRrg,
  formatReadableDate,
  resampleDataset,
  sliceRrgTail,
} from './lib/rrg';
import {
  DEFAULT_PARAMS_BY_INTERVAL,
  type EodDataset,
  type IntervalMode,
  type RrgParams,
} from './lib/types';

const PREFS_KEY = 'secrota_prefs_v1';

interface SavedPrefs {
  benchmarkId?: string;
  interval?: IntervalMode;
  tailLength?: number;
  hideTail?: boolean;
  activeIds?: string[];
  visibleIds?: string[];
}

function loadPrefs(): SavedPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? (JSON.parse(raw) as SavedPrefs) : {};
  } catch {
    return {};
  }
}

export default function App() {
  const saved = useMemo(() => loadPrefs(), []);

  const [dataset, setDataset] = useState<EodDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('rrg');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [benchmarkId, setBenchmarkId] = useState<string>(saved.benchmarkId ?? 'nifty-500');
  const [interval, setIntervalMode] = useState<IntervalMode>(saved.interval ?? 'weekly');
  const [tailLength, setTailLength] = useState<number>(saved.tailLength ?? 30);
  const [hideTail, setHideTail] = useState<boolean>(saved.hideTail ?? false);
  const [params, setParams] = useState<RrgParams>(DEFAULT_PARAMS_BY_INTERVAL[saved.interval ?? 'weekly']);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [activeIds, setActiveIds] = useState<string[]>([]);
  const [visibleIds, setVisibleIds] = useState<Set<string>>(new Set());

  const [endIdx, setEndIdx] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState<1 | 2 | 4>(1);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);

  const initializedRef = useRef(false);

  // Load official NSE EOD dataset once on mount
  useEffect(() => {
    let alive = true;
    loadEodDataset()
      .then((data) => {
        if (!alive) return;
        setDataset(data);
        const validSet = new Set(data.catalog.map((c) => c.id));
        const defaultIds = data.catalog.filter((c) => c.defaultSelected).map((c) => c.id);

        const initialActive =
          saved.activeIds && saved.activeIds.filter((id) => validSet.has(id)).length > 0
            ? saved.activeIds.filter((id) => validSet.has(id))
            : defaultIds;

        const initialVisible =
          saved.visibleIds && saved.visibleIds.filter((id) => validSet.has(id)).length > 0
            ? saved.visibleIds.filter((id) => validSet.has(id))
            : initialActive;

        setActiveIds(initialActive);
        setVisibleIds(new Set(initialVisible));
        if (saved.benchmarkId && validSet.has(saved.benchmarkId)) {
          setBenchmarkId(saved.benchmarkId);
        }
        initializedRef.current = true;
      })
      .catch((err) => {
        if (!alive) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load NSE EOD data');
      });
    return () => {
      alive = false;
    };
  }, []);

  // Persist preferences locally
  useEffect(() => {
    if (!initializedRef.current) return;
    const prefs: SavedPrefs = {
      benchmarkId,
      interval,
      tailLength,
      hideTail,
      activeIds: activeIds.filter((id) => !id.startsWith('stock-')),
      visibleIds: [...visibleIds].filter((id) => !id.startsWith('stock-')),
    };
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore quota errors
    }
  }, [benchmarkId, interval, tailLength, hideTail, activeIds, visibleIds]);

  const catalogById = useMemo(() => {
    const map = new Map<string, NonNullable<typeof dataset>['catalog'][number]>();
    if (dataset) {
      for (const c of dataset.catalog) map.set(c.id, c);
    }
    return map;
  }, [dataset]);

  const benchmarks = useMemo(() => {
    if (!dataset) return [];
    return dataset.catalog.filter((c) => c.isBenchmark);
  }, [dataset]);

  // Resample full daily dataset into Daily / Weekly / Monthly bars
  const resampled = useMemo(() => {
    if (!dataset) return null;
    return resampleDataset(dataset.dates, dataset.series, interval);
  }, [dataset, interval]);

  // Compute full RRG history for all active symbols against current benchmark
  const allSymbolSeries = useMemo(() => {
    if (!dataset || !resampled) return [];
    const benchClose = resampled.series[benchmarkId];
    if (!benchClose) return [];
    return activeIds
      .filter((id) => id !== benchmarkId && catalogById.has(id) && resampled.series[id])
      .map((id) =>
        computeSymbolRrg(
          catalogById.get(id)!,
          resampled.series[id],
          benchClose,
          resampled.dates,
          params,
        ),
      );
  }, [dataset, resampled, benchmarkId, activeIds, catalogById, params]);

  const minValidIdx = useMemo(() => {
    let min = Infinity;
    for (const s of allSymbolSeries) {
      if (s.validStartIdx >= 0 && s.validStartIdx < min) {
        min = s.validStartIdx;
      }
    }
    return Number.isFinite(min) ? min : 30;
  }, [allSymbolSeries]);

  const maxIdx = resampled ? Math.max(0, resampled.dates.length - 1) : 0;

  // Keep endIdx valid when switching intervals
  useEffect(() => {
    if (!resampled) return;
    setEndIdx(resampled.dates.length - 1);
    setIsPlaying(false);
  }, [interval, resampled?.dates.length]);

  const clampedEndIdx = Math.max(
    Math.min(maxIdx, minValidIdx + 1),
    Math.min(maxIdx, endIdx),
  );
  const startIdx = Math.max(minValidIdx, clampedEndIdx - Math.max(1, tailLength - 1));

  // Slices for all active rows (table shows latest values even if unchecked)
  const allTailSlices = useMemo(
    () => sliceRrgTail(allSymbolSeries, startIdx, clampedEndIdx),
    [allSymbolSeries, startIdx, clampedEndIdx],
  );

  const slicesById = useMemo(() => {
    const m = new Map<string, (typeof allTailSlices)[number]>();
    for (const s of allTailSlices) m.set(s.id, s);
    return m;
  }, [allTailSlices]);

  // Visible slices plotted on the RRG canvas
  const visibleSlices = useMemo(
    () => allTailSlices.filter((s) => visibleIds.has(s.id)),
    [allTailSlices, visibleIds],
  );

  // Playback animation loop
  useEffect(() => {
    if (!isPlaying || !resampled) return;
    const stepMs = playSpeed === 4 ? 110 : playSpeed === 2 ? 220 : 420;
    const timer = window.setInterval(() => {
      setEndIdx((prev) => {
        if (prev >= maxIdx) {
          setIsPlaying(false);
          return maxIdx;
        }
        return prev + 1;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, playSpeed, maxIdx, resampled]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.code === 'Space' && activeTab === 'rrg') {
        e.preventDefault();
        if (clampedEndIdx >= maxIdx) {
          setEndIdx(Math.min(maxIdx, minValidIdx + tailLength));
          setIsPlaying(true);
        } else {
          setIsPlaying((p) => !p);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        setEndIdx((prev) => Math.max(minValidIdx + 1, prev - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        setEndIdx((prev) => Math.min(maxIdx, prev + 1));
      } else if (e.key === 'Escape') {
        setPinnedId(null);
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, clampedEndIdx, maxIdx, minValidIdx, tailLength]);

  const handleIntervalChange = (next: IntervalMode) => {
    setIntervalMode(next);
    setParams(DEFAULT_PARAMS_BY_INTERVAL[next]);
    if (next === 'daily') setTailLength(60);
    else if (next === 'weekly') setTailLength(30);
    else setTailLength(12);
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (clampedEndIdx >= maxIdx) {
      setEndIdx(Math.min(maxIdx, minValidIdx + tailLength));
    }
    setIsPlaying(true);
  };

  const handleWindowChange = useCallback(
    (nextStart: number, nextEnd: number) => {
      setIsPlaying(false);
      const len = Math.max(2, nextEnd - nextStart + 1);
      setTailLength(Math.min(180, len));
      setEndIdx(nextEnd);
    },
    [],
  );

  const handleToggleVisible = (id: string) => {
    setVisibleIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleAllVisible = (showAll: boolean) => {
    setVisibleIds(showAll ? new Set(activeIds) : new Set());
  };

  const handleAddSymbol = (id: string) => {
    setActiveIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setVisibleIds((prev) => new Set([...prev, id]));
  };

  const handleRemoveSymbol = (id: string) => {
    setActiveIds((prev) => prev.filter((x) => x !== id));
    setVisibleIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    if (pinnedId === id) setPinnedId(null);
    if (hoveredId === id) setHoveredId(null);
  };

  const handleTogglePin = (id: string) => {
    setPinnedId((prev) => (prev === id ? null : id));
  };

  const handleFetchStock = async (ticker: string) => {
    if (!dataset) return;
    const { item, alignedSeries } = await fetchStockComparison(ticker, dataset.dates);
    setDataset((prev) => {
      if (!prev) return prev;
      const already = prev.catalog.some((c) => c.id === item.id);
      return {
        ...prev,
        catalog: already ? prev.catalog : [...prev.catalog, item],
        series: { ...prev.series, [item.id]: alignedSeries },
      };
    });
    setActiveIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
    setVisibleIds((prev) => new Set([...prev, item.id]));
  };

  const intervalUnit =
    interval === 'weekly' ? 'week' : interval === 'monthly' ? 'month' : 'day';
  const startDateIso = resampled?.dates[startIdx];
  const endDateIso = resampled?.dates[clampedEndIdx];
  const actualLen = Math.max(1, clampedEndIdx - startIdx + 1);
  const rangeLabel =
    startDateIso && endDateIso
      ? `${actualLen} ${intervalUnit}, ${formatReadableDate(startDateIso)} - ${formatReadableDate(endDateIso)}`
      : '';

  const benchmarkLabel = catalogById.get(benchmarkId)?.label ?? 'Nifty 500';

  if (loadError) {
    return (
      <div className="flex h-full items-center justify-center bg-[#0e0e10] p-6">
        <div className="max-w-md rounded-lg border border-rose-500/30 bg-[#151519] p-5 text-center">
          <h1 className="text-[15px] font-semibold text-white">Could not load EOD data</h1>
          <p className="mt-2 text-[12px] text-[#9ca0a8]">{loadError}</p>
          <p className="mt-3 rounded bg-[#0e0e10] px-3 py-2 font-mono text-[11px] text-[#f5b042]">
            npm run data:backfill
          </p>
        </div>
      </div>
    );
  }

  if (!dataset || !resampled) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#0e0e10]">
        <Loader2 className="h-6 w-6 animate-spin text-[#f5a524]" />
        <p className="text-[12.5px] text-[#9ca0a8]">Loading official NSE EOD archives...</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0e0e10]">
      <TopTabs
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        latestDate={dataset.toDate}
        backendMode={dataset.backendMode}
      />

      {activeTab === 'rrg' && (
        <div className="flex flex-1 min-h-0 overflow-hidden flex-col md:flex-row">
          <Sidebar
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            benchmarks={benchmarks}
            benchmarkId={benchmarkId}
            onChangeBenchmark={setBenchmarkId}
            catalog={dataset.catalog}
            activeIds={activeIds}
            visibleIds={visibleIds}
            slicesById={slicesById}
            hoveredId={hoveredId}
            pinnedId={pinnedId}
            onHoverId={setHoveredId}
            onTogglePin={handleTogglePin}
            onToggleVisible={handleToggleVisible}
            onToggleAllVisible={handleToggleAllVisible}
            onAddSymbol={handleAddSymbol}
            onRemoveSymbol={handleRemoveSymbol}
            onFetchStock={handleFetchStock}
          />

          <main className="flex flex-1 min-w-0 min-h-0 flex-col bg-[#0e0e10]">
            {/* Control toolbar */}
            <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-white/[0.08] bg-[#131316] px-3 py-1.5 select-none">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0">
                {/* Play / Pause button */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className={`flex h-7 w-7 items-center justify-center rounded border transition-colors cursor-pointer ${
                      isPlaying
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                        : 'border-white/[0.12] bg-[#1a1a1f] text-emerald-400 hover:border-emerald-500/40 hover:bg-emerald-500/10'
                    }`}
                    title={isPlaying ? 'Pause animation (Space)' : 'Play rotation animation (Space)'}
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlaySpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
                    className="h-7 rounded border border-white/[0.08] bg-[#18181c] px-1.5 font-mono text-[10px] text-[#9ca0a8] hover:text-white cursor-pointer"
                    title="Animation speed"
                  >
                    {playSpeed}×
                  </button>
                </div>

                {/* Interval selector */}
                <div className="flex items-center gap-1.5 text-[11.5px]">
                  <span className="text-[#8c9099]">Interval</span>
                  <div className="relative">
                    <select
                      value={interval}
                      onChange={(e) => handleIntervalChange(e.target.value as IntervalMode)}
                      className="h-7 rounded border border-white/[0.10] bg-[#18181c] px-2.5 text-[11.5px] font-medium text-white/95 outline-none hover:border-white/20 focus:border-[#f5a524]/70 cursor-pointer"
                    >
                      <option value="daily" className="bg-[#18181c]">Daily</option>
                      <option value="weekly" className="bg-[#18181c]">Weekly</option>
                      <option value="monthly" className="bg-[#18181c]">Monthly</option>
                    </select>
                  </div>
                </div>

                {/* Hide tail checkbox */}
                <label className="flex items-center gap-1.5 text-[11.5px] text-[#b4b8c0] hover:text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hideTail}
                    onChange={(e) => setHideTail(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-white/25 bg-[#18181c] accent-[#f5a524] cursor-pointer"
                  />
                  Hide tail
                </label>

                {/* Tail length stepper */}
                <div className="flex items-center gap-1.5 text-[11.5px]">
                  <span className="text-[#8c9099]">Tail</span>
                  <div className="flex h-7 items-center overflow-hidden rounded border border-white/[0.10] bg-[#18181c]">
                    <button
                      type="button"
                      onClick={() => setTailLength((n) => Math.max(2, n - (interval === 'daily' ? 5 : 2)))}
                      className="flex h-full w-6 items-center justify-center text-[#9ca0a8] hover:bg-white/[0.06] hover:text-white cursor-pointer"
                      aria-label="Decrease tail length"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <input
                      type="number"
                      min={2}
                      max={180}
                      value={tailLength}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v)) setTailLength(Math.max(2, Math.min(180, Math.round(v))));
                      }}
                      className="h-full w-10 bg-transparent text-center font-mono text-[11.5px] tabular-nums text-white outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      onClick={() => setTailLength((n) => Math.min(180, n + (interval === 'daily' ? 5 : 2)))}
                      className="flex h-full w-6 items-center justify-center text-[#9ca0a8] hover:bg-white/[0.06] hover:text-white cursor-pointer"
                      aria-label="Increase tail length"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Date range readout */}
                <span className="text-[11.5px] text-[#9ea2ab] tabular-nums">
                  {rangeLabel}
                </span>
              </div>

              {/* Right toolbar utilities */}
              <div className="flex items-center gap-1.5">
                {clampedEndIdx < maxIdx && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setEndIdx(maxIdx);
                    }}
                    className="h-7 rounded border border-[#f5a524]/30 bg-[#f5a524]/10 px-2 text-[10.5px] font-medium text-[#f5b042] hover:bg-[#f5a524]/20 cursor-pointer"
                  >
                    Jump to Latest
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSettingsOpen((o) => !o)}
                  className={`flex h-7 items-center gap-1 rounded border px-2 text-[11px] transition-colors cursor-pointer ${
                    settingsOpen
                      ? 'border-[#f5a524]/50 bg-[#f5a524]/15 text-[#f5b042]'
                      : 'border-white/[0.10] bg-[#18181c] text-[#9ca0a8] hover:text-white'
                  }`}
                  title="RRG calculation settings"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span className="hidden lg:inline">Model</span>
                </button>
              </div>

              {/* Model settings popover */}
              {settingsOpen && (
                <div className="absolute right-3 top-[calc(100%+6px)] z-40 w-72 rounded-lg border border-white/[0.12] bg-[#16161b] p-3.5 shadow-2xl space-y-3 text-[11.5px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">RRG Calculation Model</span>
                    <button
                      type="button"
                      onClick={() => setParams(DEFAULT_PARAMS_BY_INTERVAL[interval])}
                      className="inline-flex items-center gap-1 text-[10.5px] text-[#f5a524] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(['ratio', 'jdk'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setParams((p) => ({ ...p, formula: f }))}
                        className={`rounded border px-2 py-1.5 text-[11px] font-medium cursor-pointer ${
                          params.formula === f
                            ? 'border-[#f5a524]/60 bg-[#f5a524]/15 text-[#f5b042]'
                            : 'border-white/[0.08] bg-[#111115] text-[#8c9099] hover:text-white'
                        }`}
                      >
                        {f === 'ratio' ? 'EMA Ratio' : 'JdK Z-Score'}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <ParamInput
                      label="Fast EMA"
                      value={params.trendFast}
                      min={1}
                      max={50}
                      onChange={(v) => setParams((p) => ({ ...p, trendFast: v }))}
                    />
                    <ParamInput
                      label="Slow Window"
                      value={params.trendSlow}
                      min={5}
                      max={200}
                      onChange={(v) => setParams((p) => ({ ...p, trendSlow: v }))}
                    />
                    <ParamInput
                      label="Mom. Base"
                      value={params.momentumPeriod}
                      min={3}
                      max={100}
                      onChange={(v) => setParams((p) => ({ ...p, momentumPeriod: v }))}
                    />
                    <ParamInput
                      label="Mom. Smooth"
                      value={params.momentumSmooth}
                      min={1}
                      max={30}
                      onChange={(v) => setParams((p) => ({ ...p, momentumSmooth: v }))}
                    />
                  </div>
                  <p className="text-[10px] leading-relaxed text-[#717680]">
                    Defaults use calibrated EMA(5)/EMA(30) weekly relative strength centered at (100, 100) for clockwise cycle clarity.
                  </p>
                </div>
              )}
            </div>

            {/* Interactive benchmark timeline & range brush */}
            <TimelineBrush
              dates={resampled.dates}
              benchmarkClose={resampled.series[benchmarkId] ?? []}
              benchmarkLabel={benchmarkLabel}
              startIdx={startIdx}
              endIdx={clampedEndIdx}
              minValidIdx={minValidIdx}
              onChangeWindow={handleWindowChange}
            />

            {/* Main Relative Cycle Graph canvas */}
            <RrgCanvas
              slices={visibleSlices}
              hideTail={hideTail}
              hoveredId={hoveredId}
              pinnedId={pinnedId}
              onHoverId={setHoveredId}
              onTogglePin={handleTogglePin}
              benchmarkLabel={benchmarkLabel}
            />
          </main>
        </div>
      )}

      {activeTab === 'matrix' && (
        <SectorHeatmapView
          slices={allTailSlices}
          catalogById={catalogById}
          benchmarkLabel={benchmarkLabel}
          rangeLabel={rangeLabel}
          onInspectSymbol={(id) => {
            setVisibleIds((prev) => new Set([...prev, id]));
            setPinnedId(id);
            setActiveTab('rrg');
          }}
        />
      )}

      {activeTab === 'data' && (
        <DataSourcesView
          dataset={dataset}
          slices={allTailSlices}
          benchmarkLabel={benchmarkLabel}
          onRefreshDataset={async () => {
            const refreshed = await loadEodDataset();
            setDataset(refreshed);
          }}
        />
      )}
    </div>
  );
}

function ParamInput({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="text-[10px] text-[#8c9099]">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, Math.round(n))));
        }}
        className="mt-0.5 h-7 w-full rounded border border-white/[0.10] bg-[#111115] px-2 font-mono text-[11px] tabular-nums text-white outline-none focus:border-[#f5a524]/70"
      />
    </label>
  );
}
