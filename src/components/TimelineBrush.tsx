import { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { formatShortDate } from '../lib/rrg';

interface TimelineBrushProps {
  dates: string[];
  benchmarkClose: (number | null)[];
  benchmarkLabel: string;
  startIdx: number;
  endIdx: number;
  minValidIdx: number;
  onChangeWindow: (nextStart: number, nextEnd: number) => void;
}

type DragMode = 'move' | 'left' | 'right' | null;

function formatAxisPrice(val: number): string {
  if (val >= 1000) {
    return `${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k`;
  }
  return val.toFixed(0);
}

export function TimelineBrush({
  dates,
  benchmarkClose,
  benchmarkLabel,
  startIdx,
  endIdx,
  minValidIdx,
  onChangeWindow,
}: TimelineBrushProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 900, height: 86 });
  const [dragMode, setDragMode] = useState<DragMode>(null);
  const dragOrigin = useRef<{ x: number; start: number; end: number }>({ x: 0, start: 0, end: 0 });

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

  const pad = { left: 40, right: 22, top: 8, bottom: 20 };
  const plotW = Math.max(100, size.width - pad.left - pad.right);
  const plotH = Math.max(30, size.height - pad.top - pad.bottom);

  const displayStart = Math.max(0, minValidIdx);
  const displayEnd = Math.max(displayStart + 1, dates.length - 1);
  const span = Math.max(1, displayEnd - displayStart);

  const { minVal, maxVal, yTicks, linePath, xTicks } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (let i = displayStart; i <= displayEnd; i++) {
      const v = benchmarkClose[i];
      if (v !== null && Number.isFinite(v)) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      min = 0;
      max = 100;
    }
    const range = Math.max(1, max - min);
    const niceMin = Math.floor((min - range * 0.14) / 1000) * 1000;
    const niceMax = Math.ceil((max + range * 0.14) / 1000) * 1000;
    const lo = niceMax > niceMin ? Math.max(0, niceMin) : min * 0.9;
    const hi = niceMax > niceMin ? niceMax : max * 1.1;

    const mid = (lo + hi) / 2;
    const ticks = [lo, mid, hi];

    const pts: string[] = [];
    for (let i = displayStart; i <= displayEnd; i++) {
      const v = benchmarkClose[i];
      if (v === null || !Number.isFinite(v)) continue;
      const x = pad.left + ((i - displayStart) / span) * plotW;
      const y = pad.top + (1 - (v - lo) / (hi - lo)) * plotH;
      pts.push(`${pts.length === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }

    const tickCount = Math.min(11, Math.max(4, Math.floor(plotW / 95)));
    const xt: { x: number; label: string }[] = [];
    for (let t = 0; t <= tickCount; t++) {
      const idx = Math.round(displayStart + (t / tickCount) * span);
      if (!dates[idx]) continue;
      const x = pad.left + ((idx - displayStart) / span) * plotW;
      xt.push({ x, label: formatShortDate(dates[idx]) });
    }

    return {
      minVal: lo,
      maxVal: hi,
      yTicks: ticks,
      linePath: pts.join(' '),
      xTicks: xt,
    };
  }, [benchmarkClose, dates, displayStart, displayEnd, span, plotW, plotH]);

  const idxToX = useCallback(
    (idx: number) => {
      const clamped = Math.max(displayStart, Math.min(displayEnd, idx));
      return pad.left + ((clamped - displayStart) / span) * plotW;
    },
    [displayStart, displayEnd, span, plotW],
  );

  const xToIdx = useCallback(
    (x: number) => {
      const ratio = (x - pad.left) / plotW;
      return Math.round(displayStart + Math.max(0, Math.min(1, ratio)) * span);
    },
    [displayStart, span, plotW],
  );

  const startX = idxToX(startIdx);
  const endX = idxToX(endIdx);
  const brushW = Math.max(6, endX - startX);

  const handlePointerDown = (mode: DragMode, e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragMode(mode);
    dragOrigin.current = { x: e.clientX, start: startIdx, end: endIdx };
  };

  useEffect(() => {
    if (!dragMode) return;
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - dragOrigin.current.x;
      const dIdx = Math.round((dx / plotW) * span);
      const minLen = 2;

      if (dragMode === 'move') {
        const len = dragOrigin.current.end - dragOrigin.current.start;
        let nextEnd = dragOrigin.current.end + dIdx;
        nextEnd = Math.max(displayStart + len, Math.min(displayEnd, nextEnd));
        onChangeWindow(nextEnd - len, nextEnd);
      } else if (dragMode === 'left') {
        const nextStart = Math.max(
          displayStart,
          Math.min(dragOrigin.current.end - minLen, dragOrigin.current.start + dIdx),
        );
        onChangeWindow(nextStart, dragOrigin.current.end);
      } else if (dragMode === 'right') {
        const nextEnd = Math.min(
          displayEnd,
          Math.max(dragOrigin.current.start + minLen, dragOrigin.current.end + dIdx),
        );
        onChangeWindow(dragOrigin.current.start, nextEnd);
      }
    };
    const onUp = () => setDragMode(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragMode, plotW, span, displayStart, displayEnd, onChangeWindow]);

  const handleBackgroundClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (dragMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickIdx = xToIdx(e.clientX - rect.left);
    const len = endIdx - startIdx;
    const nextEnd = Math.max(displayStart + len, Math.min(displayEnd, clickIdx));
    onChangeWindow(nextEnd - len, nextEnd);
  };

  const endClose = benchmarkClose[endIdx];
  const endY =
    endClose !== null && Number.isFinite(endClose) && maxVal > minVal
      ? pad.top + (1 - (endClose - minVal) / (maxVal - minVal)) * plotH
      : null;

  return (
    <div
      ref={containerRef}
      className="relative h-[88px] w-full shrink-0 border-b border-white/[0.08] bg-[#101013] select-none"
      title={`Drag or resize the amber window to inspect any historical period (${benchmarkLabel})`}
    >
      <svg
        width={size.width}
        height={size.height}
        className="block cursor-pointer"
        onClick={handleBackgroundClick}
      >
        {/* Horizontal gridlines + Y labels */}
        {yTicks.map((tv, i) => {
          const y = pad.top + (1 - (tv - minVal) / Math.max(1, maxVal - minVal)) * plotH;
          return (
            <g key={i}>
              <line
                x1={pad.left}
                x2={size.width - pad.right}
                y1={y}
                y2={y}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth={1}
              />
              <text
                x={pad.left - 6}
                y={y + 3.5}
                textAnchor="end"
                className="fill-[#6e727c] text-[9.5px] font-mono tabular-nums"
              >
                {formatAxisPrice(tv)}
              </text>
            </g>
          );
        })}

        {/* Vertical gridlines + X date labels */}
        {xTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={t.x}
              x2={t.x}
              y1={pad.top}
              y2={pad.top + plotH}
              stroke="rgba(255,255,255,0.035)"
              strokeWidth={1}
            />
            {i > 0 && i < xTicks.length - 1 && (
              <text
                x={t.x}
                y={size.height - 5}
                textAnchor="middle"
                className="fill-[#6e727c] text-[9.5px] tabular-nums"
              >
                {t.label}
              </text>
            )}
          </g>
        ))}

        {/* Benchmark line */}
        <path
          d={linePath}
          fill="none"
          stroke="#e59a3a"
          strokeWidth={1.35}
          strokeLinejoin="round"
        />

        {/* Shaded active range brush */}
        <rect
          x={startX}
          y={pad.top}
          width={brushW}
          height={plotH}
          fill="rgba(245, 158, 11, 0.20)"
          stroke="rgba(245, 165, 36, 0.65)"
          strokeWidth={1}
          className="cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => handlePointerDown('move', e)}
          onClick={(e) => e.stopPropagation()}
        />

        {/* Left resize handle */}
        <rect
          x={startX - 4}
          y={pad.top}
          width={8}
          height={plotH}
          fill="transparent"
          className="cursor-ew-resize"
          onPointerDown={(e) => handlePointerDown('left', e)}
          onClick={(e) => e.stopPropagation()}
        />
        <line
          x1={startX}
          x2={startX}
          y1={pad.top + plotH * 0.3}
          y2={pad.top + plotH * 0.7}
          stroke="#f5a524"
          strokeWidth={2}
          strokeLinecap="round"
          className="pointer-events-none"
        />

        {/* Right resize handle */}
        <rect
          x={endX - 4}
          y={pad.top}
          width={8}
          height={plotH}
          fill="transparent"
          className="cursor-ew-resize"
          onPointerDown={(e) => handlePointerDown('right', e)}
          onClick={(e) => e.stopPropagation()}
        />
        <line
          x1={endX}
          x2={endX}
          y1={pad.top + plotH * 0.3}
          y2={pad.top + plotH * 0.7}
          stroke="#f5a524"
          strokeWidth={2}
          strokeLinecap="round"
          className="pointer-events-none"
        />

        {/* Current endpoint dot */}
        {endY !== null && (
          <circle
            cx={endX}
            cy={endY}
            r={3.2}
            fill="#f5a524"
            stroke="#101013"
            strokeWidth={1.2}
            className="pointer-events-none"
          />
        )}
      </svg>
    </div>
  );
}
