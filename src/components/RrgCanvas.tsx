import { useMemo, useRef, useState, useEffect } from 'react';
import { QUADRANT_META, type Quadrant, type RrgTailSlice } from '../lib/types';
import { formatReadableDate } from '../lib/rrg';

interface RrgCanvasProps {
  slices: RrgTailSlice[];
  hideTail: boolean;
  hoveredId: string | null;
  pinnedId: string | null;
  onHoverId: (id: string | null) => void;
  onTogglePin: (id: string) => void;
  benchmarkLabel: string;
}

/**
 * Generates a smooth Catmull-Rom cubic Bezier SVG path through screen points.
 */
function buildSmoothPath(pts: { x: number; y: number }[], tension = 0.5): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  if (pts.length === 2) {
    return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)} L${pts[1].x.toFixed(1)},${pts[1].y.toFixed(1)}`;
  }
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;

    const cp1x = p1.x + ((p2.x - p0.x) * tension) / 3;
    const cp1y = p1.y + ((p2.y - p0.y) * tension) / 3;
    const cp2x = p2.x - ((p3.x - p1.x) * tension) / 3;
    const cp2y = p2.y - ((p3.y - p1.y) * tension) / 3;

    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

function niceStep(range: number): number {
  if (range <= 12) return 2;
  if (range <= 25) return 5;
  if (range <= 60) return 5;
  return 10;
}

export function RrgCanvas({
  slices,
  hideTail,
  hoveredId,
  pinnedId,
  onHoverId,
  onTogglePin,
  benchmarkLabel,
}: RrgCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 920, height: 540 });
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = { left: 54, right: 20, top: 14, bottom: 38 };
  const plotW = Math.max(120, size.width - pad.left - pad.right);
  const plotH = Math.max(120, size.height - pad.top - pad.bottom);

  // Compute balanced domain centered tightly around (100, 100)
  const bounds = useMemo(() => {
    let maxDevX = 8;
    let maxDevY = 8;
    for (const s of slices) {
      const pts = hideTail ? [s.current] : s.tail;
      for (const p of pts) {
        const dx = Math.abs(p.trend - 100);
        const dy = Math.abs(p.momentum - 100);
        if (dx > maxDevX) maxDevX = dx;
        if (dy > maxDevY) maxDevY = dy;
      }
    }
    const padX = Math.max(1.5, maxDevX * 0.12);
    const padY = Math.max(1.5, maxDevY * 0.12);
    // Keep chart symmetric around (100,100) like classic Relative Cycle Graph
    const halfX = Math.min(40, Math.max(8, Math.ceil((maxDevX + padX) / 2.5) * 2.5));
    const halfY = Math.min(40, Math.max(8, Math.ceil((maxDevY + padY) / 2.5) * 2.5));

    const xMin = 100 - halfX;
    const xMax = 100 + halfX;
    const yMin = 100 - halfY;
    const yMax = 100 + halfY;

    const stepX = niceStep(halfX * 2);
    const stepY = niceStep(halfY * 2);

    const xTicks: number[] = [];
    for (let v = Math.ceil(xMin / stepX) * stepX; v <= xMax + 0.001; v += stepX) {
      xTicks.push(Number(v.toFixed(1)));
    }
    const yTicks: number[] = [];
    for (let v = Math.ceil(yMin / stepY) * stepY; v <= yMax + 0.001; v += stepY) {
      yTicks.push(Number(v.toFixed(1)));
    }

    return { xMin, xMax, yMin, yMax, xTicks, yTicks };
  }, [slices, hideTail]);

  const toX = (trend: number) =>
    pad.left + ((trend - bounds.xMin) / (bounds.xMax - bounds.xMin)) * plotW;
  const toY = (momentum: number) =>
    pad.top + (1 - (momentum - bounds.yMin) / (bounds.yMax - bounds.yMin)) * plotH;

  const centerX = toX(100);
  const centerY = toY(100);

  const activeId = hoveredId ?? pinnedId;
  const activeSlice = useMemo(
    () => (activeId ? slices.find((s) => s.id === activeId) ?? null : null),
    [activeId, slices],
  );

  // Order slices so active one renders crisp on top
  const orderedSlices = useMemo(() => {
    if (!activeId) return slices;
    const rest = slices.filter((s) => s.id !== activeId);
    const top = slices.find((s) => s.id === activeId);
    return top ? [...rest, top] : slices;
  }, [slices, activeId]);

  const quadrantRects: {
    quadrant: Quadrant;
    x: number;
    y: number;
    w: number;
    h: number;
    labelX: number;
    labelY: number;
    anchor: 'start' | 'end';
  }[] = [
    {
      quadrant: 'Recovering',
      x: pad.left,
      y: pad.top,
      w: Math.max(0, centerX - pad.left),
      h: Math.max(0, centerY - pad.top),
      labelX: pad.left + 12,
      labelY: pad.top + 18,
      anchor: 'start',
    },
    {
      quadrant: 'Accelerating',
      x: centerX,
      y: pad.top,
      w: Math.max(0, pad.left + plotW - centerX),
      h: Math.max(0, centerY - pad.top),
      labelX: pad.left + plotW - 12,
      labelY: pad.top + 18,
      anchor: 'end',
    },
    {
      quadrant: 'Underperforming',
      x: pad.left,
      y: centerY,
      w: Math.max(0, centerX - pad.left),
      h: Math.max(0, pad.top + plotH - centerY),
      labelX: pad.left + 12,
      labelY: pad.top + plotH - 12,
      anchor: 'start',
    },
    {
      quadrant: 'Decelerating',
      x: centerX,
      y: centerY,
      w: Math.max(0, pad.left + plotW - centerX),
      h: Math.max(0, pad.top + plotH - centerY),
      labelX: pad.left + plotW - 12,
      labelY: pad.top + plotH - 12,
      anchor: 'end',
    },
  ];

  // Multi-pass iterative label collision solver so clustered sectors stay legible
  const labelOffsets = useMemo(() => {
    const boxes = slices.map((s) => ({
      id: s.id,
      x: toX(s.current.trend),
      y: toY(s.current.momentum) - 10,
      w: s.shortName.length * 5.8 + 12,
      h: 13,
    }));
    const minGapY = 12.5;
    for (let iter = 0; iter < 12; iter++) {
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const overlapX = (a.w + b.w) * 0.48 - Math.abs(a.x - b.x);
          const overlapY = minGapY - Math.abs(a.y - b.y);
          if (overlapX > 0 && overlapY > 0) {
            const push = (overlapY / 2) + 0.4;
            if (a.y <= b.y) {
              a.y -= push;
              b.y += push;
            } else {
              a.y += push;
              b.y -= push;
            }
          }
        }
      }
    }
    const map = new Map<string, { x: number; y: number }>();
    for (const box of boxes) {
      const clampedX = Math.max(pad.left + 32, Math.min(pad.left + plotW - 32, box.x));
      const clampedY = Math.max(pad.top + 16, Math.min(pad.top + plotH - 8, box.y));
      map.set(box.id, { x: clampedX, y: clampedY });
    }
    return map;
  }, [slices, bounds, plotW, plotH]);

  return (
    <div
      ref={containerRef}
      className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#0e0e10] select-none"
      onMouseMove={(e) => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) setPointerPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }}
      onMouseLeave={() => {
        setPointerPos(null);
        onHoverId(null);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget || (e.target as Element).getAttribute('data-canvas-bg') === 'true') {
          if (pinnedId) onTogglePin(pinnedId);
        }
      }}
    >
      <svg width={size.width} height={size.height} className="block">
        <defs>
          <clipPath id="rrg-plot-clip">
            <rect x={pad.left} y={pad.top} width={plotW} height={plotH} />
          </clipPath>
        </defs>

        {/* Quadrant background fills */}
        {quadrantRects.map((q) => (
          <rect
            key={q.quadrant}
            x={q.x}
            y={q.y}
            width={q.w}
            height={q.h}
            fill={QUADRANT_META[q.quadrant].bgFill}
            data-canvas-bg="true"
          />
        ))}

        {/* Gridlines */}
        {bounds.xTicks.map((tv) => {
          const x = toX(tv);
          const isCenter = Math.abs(tv - 100) < 0.01;
          return (
            <g key={`x-${tv}`}>
              <line
                x1={x}
                x2={x}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke={isCenter ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.045)'}
                strokeWidth={isCenter ? 1 : 0.75}
              />
              <text
                x={x}
                y={pad.top + plotH + 15}
                textAnchor="middle"
                className={`text-[10px] font-mono tabular-nums ${
                  isCenter ? 'fill-white/80 font-semibold' : 'fill-[#717680]'
                }`}
              >
                {tv}
              </text>
            </g>
          );
        })}
        {bounds.yTicks.map((tv) => {
          const y = toY(tv);
          const isCenter = Math.abs(tv - 100) < 0.01;
          return (
            <g key={`y-${tv}`}>
              <line
                x1={pad.left}
                x2={pad.left + plotW}
                y1={y}
                y2={y}
                stroke={isCenter ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.045)'}
                strokeWidth={isCenter ? 1 : 0.75}
              />
              <text
                x={pad.left - 8}
                y={y + 3.5}
                textAnchor="end"
                className={`text-[10px] font-mono tabular-nums ${
                  isCenter ? 'fill-white/80 font-semibold' : 'fill-[#717680]'
                }`}
              >
                {tv}
              </text>
            </g>
          );
        })}

        {/* Plot border */}
        <rect
          x={pad.left}
          y={pad.top}
          width={plotW}
          height={plotH}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={1}
          pointerEvents="none"
        />

        {/* Quadrant labels */}
        {quadrantRects.map((q) => (
          <text
            key={`lbl-${q.quadrant}`}
            x={q.labelX}
            y={q.labelY}
            textAnchor={q.anchor}
            fill={QUADRANT_META[q.quadrant].color}
            className="text-[11.5px] font-medium tracking-wide pointer-events-none opacity-85"
          >
            {q.quadrant}
          </text>
        ))}

        {/* Trails, dots, arrows, and symbol labels */}
        <g clipPath="url(#rrg-plot-clip)">
          {orderedSlices.map((s) => {
            const meta = QUADRANT_META[s.quadrant];
            const isHighlighted = activeId === s.id;
            const isDimmed = activeId !== null && !isHighlighted;
            const screenPts = s.tail.map((p) => ({ x: toX(p.trend), y: toY(p.momentum) }));
            const head = screenPts[screenPts.length - 1];
            const prev = screenPts.length > 1 ? screenPts[screenPts.length - 2] : head;
            const angleDeg =
              screenPts.length > 1
                ? (Math.atan2(head.y - prev.y, head.x - prev.x) * 180) / Math.PI
                : 0;
            const pathD = !hideTail && screenPts.length > 1 ? buildSmoothPath(screenPts, 0.52) : '';
            const lblPos = labelOffsets.get(s.id) ?? { x: head.x, y: head.y - 10 };

            return (
              <g
                key={s.id}
                style={{
                  opacity: isDimmed ? 0.14 : 1,
                  transition: 'opacity 140ms ease',
                }}
                className="cursor-pointer"
                onMouseEnter={() => onHoverId(s.id)}
                onMouseLeave={() => onHoverId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePin(s.id);
                }}
              >
                {/* Invisible wider hit target for effortless hovering */}
                {pathD && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={12}
                    strokeLinecap="round"
                  />
                )}

                {/* Visible spline trail */}
                {pathD && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={meta.trailHex}
                    strokeWidth={isHighlighted ? 2.6 : 1.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={isHighlighted ? 1 : 0.88}
                  />
                )}

                {/* Subtle tail start marker when highlighted */}
                {isHighlighted && !hideTail && screenPts.length > 1 && (
                  <circle
                    cx={screenPts[0].x}
                    cy={screenPts[0].y}
                    r={3.2}
                    fill="#0e0e10"
                    stroke={meta.trailHex}
                    strokeWidth={1.6}
                  />
                )}

                {/* Step dots along highlighted trail */}
                {isHighlighted &&
                  !hideTail &&
                  screenPts.slice(1, -1).map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r={idx % 2 === 0 ? 2 : 1.4}
                      fill={meta.trailHex}
                      opacity={0.35 + (idx / screenPts.length) * 0.6}
                    />
                  ))}

                {/* Arrowhead triangle pointing in direction of rotation */}
                <g transform={`translate(${head.x.toFixed(1)}, ${head.y.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`}>
                  <polygon
                    points={
                      hideTail || screenPts.length === 1
                        ? '0,0 0,0'
                        : isHighlighted
                          ? '6.5,0 -5.2,-4.4 -3.2,0 -5.2,4.4'
                          : '5,0 -4,-3.4 -2.3,0 -4,3.4'
                    }
                    fill={meta.trailHex}
                  />
                  {(hideTail || screenPts.length === 1) && (
                    <circle
                      r={isHighlighted ? 5.5 : 4.2}
                      fill={meta.trailHex}
                      stroke="#0e0e10"
                      strokeWidth={1.2}
                    />
                  )}
                </g>

                {/* Crisp haloed label */}
                <text
                  x={lblPos.x}
                  y={lblPos.y}
                  textAnchor="middle"
                  fill={meta.color}
                  stroke="#0e0e10"
                  strokeWidth={3}
                  paintOrder="stroke fill"
                  className={`${
                    isHighlighted ? 'text-[11px] font-semibold' : 'text-[9.5px] font-medium'
                  }`}
                >
                  {s.shortName}
                </text>
              </g>
            );
          })}
        </g>

        {/* Axis Titles */}
        <text
          x={pad.left + plotW / 2}
          y={size.height - 8}
          textAnchor="middle"
          className="fill-[#90949d] text-[11px] font-medium tracking-wide"
        >
          Relative Strength Trend (vs {benchmarkLabel})
        </text>
        <text
          transform={`translate(15, ${pad.top + plotH / 2}) rotate(-90)`}
          textAnchor="middle"
          className="fill-[#90949d] text-[11px] font-medium tracking-wide"
        >
          Strength Momentum
        </text>
      </svg>

      {/* Empty state */}
      {slices.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-lg border border-white/10 bg-[#151519]/90 px-5 py-3 text-center backdrop-blur">
            <p className="text-[13px] font-medium text-white/90">No symbols selected</p>
            <p className="mt-1 text-[11.5px] text-[#8c9099]">
              Check one or more Nifty indices in the left panel to plot their cycle.
            </p>
          </div>
        </div>
      )}

      {/* Rich floating hover tooltip */}
      {activeSlice && hoveredId && pointerPos && (
        <div
          className="pointer-events-none absolute z-30 w-60 rounded-lg border border-white/[0.12] bg-[#16161a]/95 p-3 shadow-2xl backdrop-blur-md"
          style={{
            left:
              pointerPos.x + 256 > size.width
                ? Math.max(8, pointerPos.x - 252)
                : pointerPos.x + 16,
            top:
              pointerPos.y + 185 > size.height
                ? Math.max(8, pointerPos.y - 178)
                : pointerPos.y + 12,
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[12.5px] font-semibold text-white leading-tight">
                {activeSlice.label}
              </p>
              <p className="mt-0.5 text-[10px] text-[#8c9099]">
                {formatReadableDate(activeSlice.current.date)}
              </p>
            </div>
            <span
              className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium border"
              style={{
                backgroundColor: QUADRANT_META[activeSlice.quadrant].badgeBg,
                borderColor: QUADRANT_META[activeSlice.quadrant].badgeBorder,
                color: QUADRANT_META[activeSlice.quadrant].badgeText,
              }}
            >
              {activeSlice.quadrant}
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-white/[0.08] pt-2 text-[11px]">
            <div>
              <span className="text-[#7e828c] text-[10px]">Strength Trend</span>
              <div className="font-mono tabular-nums text-white font-semibold">
                {activeSlice.current.trend.toFixed(2)}{' '}
                <span
                  className={`text-[10px] font-normal ${
                    activeSlice.deltaTrend >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {activeSlice.deltaTrend >= 0 ? '+' : ''}
                  {activeSlice.deltaTrend.toFixed(2)}
                </span>
              </div>
            </div>
            <div>
              <span className="text-[#7e828c] text-[10px]">Momentum</span>
              <div className="font-mono tabular-nums text-white font-semibold">
                {activeSlice.current.momentum.toFixed(2)}{' '}
                <span
                  className={`text-[10px] font-normal ${
                    activeSlice.deltaMomentum >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {activeSlice.deltaMomentum >= 0 ? '+' : ''}
                  {activeSlice.deltaMomentum.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5 border-t border-white/[0.08] pt-2 text-[10px] font-mono tabular-nums">
            <div>
              <div className="font-sans text-[#7e828c]">Return</div>
              <div
                className={
                  activeSlice.periodReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }
              >
                {activeSlice.periodReturnPct >= 0 ? '+' : ''}
                {activeSlice.periodReturnPct.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="font-sans text-[#7e828c]">Bench.</div>
              <div
                className={
                  activeSlice.benchmarkReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }
              >
                {activeSlice.benchmarkReturnPct >= 0 ? '+' : ''}
                {activeSlice.benchmarkReturnPct.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="font-sans text-[#7e828c]">Alpha</div>
              <div
                className={
                  activeSlice.relativeReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }
              >
                {activeSlice.relativeReturnPct >= 0 ? '+' : ''}
                {activeSlice.relativeReturnPct.toFixed(1)}%
              </div>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-1.5 text-[9.5px] text-[#6f747d]">
            <span>Close: {activeSlice.current.close.toLocaleString('en-IN')}</span>
            <span>{activeSlice.source === 'YAHOO_EOD' ? 'Yahoo EOD' : 'NSE EOD'}</span>
          </div>
        </div>
      )}

      {/* Pinned pill indicator */}
      {pinnedId && !hoveredId && activeSlice && (
        <div className="absolute right-3 bottom-9 z-20 flex items-center gap-2 rounded-full border border-white/[0.12] bg-[#16161b]/95 px-3 py-1 text-[11px] backdrop-blur">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: QUADRANT_META[activeSlice.quadrant].color }}
          />
          <span className="font-medium text-white">{activeSlice.label}</span>
          <span className="font-mono tabular-nums text-[#a2a6ae]">
            {activeSlice.current.trend.toFixed(2)} / {activeSlice.current.momentum.toFixed(2)}
          </span>
          <button
            type="button"
            onClick={() => onTogglePin(pinnedId)}
            className="ml-1 text-[#7e828c] hover:text-white cursor-pointer"
            title="Unpin (Esc)"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
