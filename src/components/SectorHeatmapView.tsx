import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight } from 'lucide-react';
import {
  QUADRANT_META,
  type IndexCatalogItem,
  type Quadrant,
  type RrgTailSlice,
} from '../lib/types';

interface SectorHeatmapViewProps {
  slices: RrgTailSlice[];
  catalogById: Map<string, IndexCatalogItem>;
  benchmarkLabel: string;
  rangeLabel: string;
  onInspectSymbol: (id: string) => void;
}

type MatrixSort = 'label' | 'trend' | 'momentum' | 'periodReturnPct' | 'relativeReturnPct' | 'close';

export function SectorHeatmapView({
  slices,
  catalogById,
  benchmarkLabel,
  rangeLabel,
  onInspectSymbol,
}: SectorHeatmapViewProps) {
  const [quadFilter, setQuadFilter] = useState<Quadrant | 'all'>('all');
  const [sortKey, setSortKey] = useState<MatrixSort>('relativeReturnPct');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const counts = useMemo(() => {
    const c: Record<Quadrant, number> = {
      Accelerating: 0,
      Recovering: 0,
      Decelerating: 0,
      Underperforming: 0,
    };
    for (const s of slices) c[s.quadrant]++;
    return c;
  }, [slices]);

  const rows = useMemo(() => {
    const filtered = quadFilter === 'all' ? slices : slices.filter((s) => s.quadrant === quadFilter);
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'label') cmp = a.label.localeCompare(b.label);
      else if (sortKey === 'trend') cmp = a.current.trend - b.current.trend;
      else if (sortKey === 'momentum') cmp = a.current.momentum - b.current.momentum;
      else if (sortKey === 'periodReturnPct') cmp = a.periodReturnPct - b.periodReturnPct;
      else if (sortKey === 'relativeReturnPct') cmp = a.relativeReturnPct - b.relativeReturnPct;
      else if (sortKey === 'close') cmp = a.current.close - b.current.close;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [slices, quadFilter, sortKey, sortDir]);

  const toggleSort = (k: MatrixSort) => {
    if (sortKey === k) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortKey(k);
      setSortDir(k === 'label' ? 'asc' : 'desc');
    }
  };

  const quadrantOrder: Quadrant[] = ['Accelerating', 'Recovering', 'Decelerating', 'Underperforming'];

  return (
    <div className="flex-1 overflow-y-auto bg-[#0e0e10] p-5">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[18px] font-semibold text-white tracking-tight">
              Sector Rotation Matrix
            </h1>
            <p className="mt-0.5 text-[12px] text-[#8c9099]">
              Relative performance vs <span className="text-white/90 font-medium">{benchmarkLabel}</span> ·{' '}
              <span className="tabular-nums">{rangeLabel}</span>
            </p>
          </div>
          {quadFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setQuadFilter('all')}
              className="rounded border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/90 hover:bg-white/[0.08] cursor-pointer"
            >
              Clear filter ({quadFilter})
            </button>
          )}
        </div>

        {/* Quadrant summary cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {quadrantOrder.map((q) => {
            const meta = QUADRANT_META[q];
            const active = quadFilter === q;
            return (
              <button
                key={q}
                type="button"
                onClick={() => setQuadFilter(active ? 'all' : q)}
                className={`rounded-lg border p-3.5 text-left transition-all cursor-pointer ${
                  active ? 'ring-1 ring-white/30' : 'hover:border-white/20'
                }`}
                style={{
                  backgroundColor: meta.bgFill,
                  borderColor: active ? meta.badgeBorder : 'rgba(255,255,255,0.08)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold" style={{ color: meta.color }}>
                    {q}
                  </span>
                  <span className="font-mono text-[20px] font-semibold tabular-nums text-white">
                    {counts[q]}
                  </span>
                </div>
                <p className="mt-1.5 text-[10.5px] leading-snug text-[#a5a9b2]">
                  {meta.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-lg border border-white/[0.08] bg-[#131316]">
          <table className="w-full min-w-[780px] border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#17171c] text-[10.5px] font-medium uppercase tracking-wider text-[#7e828c]">
                <Th label="Sector / Index" active={sortKey === 'label'} dir={sortDir} onClick={() => toggleSort('label')} />
                <th className="px-3.5 py-2.5 text-center">Quadrant</th>
                <Th label="Trend" align="right" active={sortKey === 'trend'} dir={sortDir} onClick={() => toggleSort('trend')} />
                <Th label="Momentum" align="right" active={sortKey === 'momentum'} dir={sortDir} onClick={() => toggleSort('momentum')} />
                <Th label="Period Ret." align="right" active={sortKey === 'periodReturnPct'} dir={sortDir} onClick={() => toggleSort('periodReturnPct')} />
                <Th label="Alpha vs Bench" align="right" active={sortKey === 'relativeReturnPct'} dir={sortDir} onClick={() => toggleSort('relativeReturnPct')} />
                <Th label="Close" align="right" active={sortKey === 'close'} dir={sortDir} onClick={() => toggleSort('close')} />
                <th className="px-3.5 py-2.5 text-right">P/E</th>
                <th className="px-3.5 py-2.5 text-right">P/B</th>
                <th className="px-3.5 py-2.5 text-right">Div %</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {rows.map((s) => {
                const qMeta = QUADRANT_META[s.quadrant];
                const val = catalogById.get(s.id)?.valuation;
                return (
                  <tr
                    key={s.id}
                    onClick={() => onInspectSymbol(s.id)}
                    className="group hover:bg-white/[0.035] transition-colors cursor-pointer"
                  >
                    <td className="px-3.5 py-2.5 font-medium text-white/95">{s.label}</td>
                    <td className="px-3.5 py-2.5 text-center">
                      <span
                        className="inline-flex w-[98px] items-center justify-center rounded border px-2 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: qMeta.badgeBg,
                          borderColor: qMeta.badgeBorder,
                          color: qMeta.badgeText,
                        }}
                      >
                        {s.quadrant}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#d9dbe0]">
                      {s.current.trend.toFixed(2)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#d9dbe0]">
                      {s.current.momentum.toFixed(2)}
                    </td>
                    <td
                      className={`px-3.5 py-2.5 text-right font-mono tabular-nums ${
                        s.periodReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {s.periodReturnPct >= 0 ? '+' : ''}
                      {s.periodReturnPct.toFixed(2)}%
                    </td>
                    <td
                      className={`px-3.5 py-2.5 text-right font-mono tabular-nums font-medium ${
                        s.relativeReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {s.relativeReturnPct >= 0 ? '+' : ''}
                      {s.relativeReturnPct.toFixed(2)}%
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#c7cbd3]">
                      {s.current.close.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#8f949e]">
                      {val?.pe != null ? val.pe.toFixed(1) : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#8f949e]">
                      {val?.pb != null ? val.pb.toFixed(2) : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#8f949e]">
                      {val?.dy != null ? val.dy.toFixed(2) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#686d76] group-hover:text-[#f5a524]">
                      <ArrowUpRight className="h-3.5 w-3.5 inline" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-[10.5px] text-[#6e727c]">
          Valuation multiples (P/E, P/B, Dividend Yield) reflect the latest available official NSE EOD index archive snapshot. Click any row to focus its trail on the Relative Cycle Graph.
        </p>
      </div>
    </div>
  );
}

function Th({
  label,
  align = 'left',
  active,
  dir,
  onClick,
}: {
  label: string;
  align?: 'left' | 'right';
  active: boolean;
  dir: 'asc' | 'desc';
  onClick: () => void;
}) {
  return (
    <th className={`px-3.5 py-2.5 ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer hover:text-white ${
          active ? 'text-[#f5a524]' : ''
        }`}
      >
        {label}
        {active && (dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );
}
