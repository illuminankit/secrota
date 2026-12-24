import type {
  IntervalMode,
  IndexCatalogItem,
  Quadrant,
  ResampledDataset,
  RrgParams,
  RrgPoint,
  RrgSymbolSeries,
  RrgTailSlice,
} from './types';

export function getQuadrant(trend: number, momentum: number): Quadrant {
  if (trend >= 100 && momentum >= 100) return 'Accelerating';
  if (trend >= 100 && momentum < 100) return 'Decelerating';
  if (trend < 100 && momentum < 100) return 'Underperforming';
  return 'Recovering';
}

function getIsoWeekKey(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Resamples daily EOD series into Daily, Weekly (last trading day of ISO week),
 * or Monthly (last trading day of calendar month) bars.
 */
export function resampleDataset(
  dates: string[],
  series: Record<string, (number | null)[]>,
  interval: IntervalMode,
): ResampledDataset {
  if (interval === 'daily') {
    return { dates, series };
  }

  const bucketIndices: number[] = [];
  let prevKey = '';
  for (let i = 0; i < dates.length; i++) {
    const key = interval === 'weekly' ? getIsoWeekKey(dates[i]) : dates[i].slice(0, 7);
    if (key !== prevKey) {
      bucketIndices.push(i);
      prevKey = key;
    } else {
      // Keep the latest trading day in this week/month bucket
      bucketIndices[bucketIndices.length - 1] = i;
    }
  }

  const resampledDates = bucketIndices.map((idx) => dates[idx]);
  const resampledSeries: Record<string, (number | null)[]> = {};
  for (const [id, arr] of Object.entries(series)) {
    resampledSeries[id] = bucketIndices.map((idx) => arr[idx] ?? null);
  }
  return { dates: resampledDates, series: resampledSeries };
}

function computeEma(values: (number | null)[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 1) return values.slice();

  const k = 2 / (period + 1);
  let ema: number | null = null;
  let seedSum = 0;
  let seedCount = 0;

  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null || !Number.isFinite(v)) {
      out[i] = ema;
      continue;
    }
    if (ema === null) {
      seedSum += v;
      seedCount++;
      if (seedCount === period) {
        ema = seedSum / period;
        out[i] = ema;
      }
    } else {
      ema = v * k + ema * (1 - k);
      out[i] = ema;
    }
  }
  return out;
}

function computeRollingStats(values: (number | null)[], period: number) {
  const mean: (number | null)[] = new Array(values.length).fill(null);
  const std: (number | null)[] = new Array(values.length).fill(null);

  for (let i = 0; i < values.length; i++) {
    if (i + 1 < period) continue;
    let sum = 0;
    let count = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const v = values[j];
      if (v !== null && Number.isFinite(v)) {
        sum += v;
        count++;
      }
    }
    if (count < Math.floor(period * 0.8)) continue;
    const m = sum / count;
    let varSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const v = values[j];
      if (v !== null && Number.isFinite(v)) {
        const d = v - m;
        varSum += d * d;
      }
    }
    mean[i] = m;
    std[i] = Math.sqrt(varSum / count);
  }
  return { mean, std };
}

/**
 * Computes full historical Relative Strength Trend (RS-Ratio) and
 * Strength Momentum (RS-Momentum) series for one symbol vs benchmark.
 *
 * Two modes:
 *  - 'ratio' (default): Classic smooth EMA/SMA relative cycle oscillator
 *      trend    = 100 * (EMA(RS, fast) / SMA(RS, slow))
 *      momentum = 100 * (EMA(trend, momSmooth) / SMA(trend, momPeriod))
 *    Produces authentic magnitude spread (e.g. 87..112) matching Indian RRG tools.
 *  - 'jdk': Z-score standardized JdK-style approximation around 100
 *      trend    = 100 + ((EMA(RS, fast) - mean) / std) * 2.5
 *      momentum = 100 + ((ROC(trend, momPeriod) - mean) / std) * 2.5
 */
export function computeSymbolRrg(
  item: IndexCatalogItem,
  symbolClose: (number | null)[],
  benchmarkClose: (number | null)[],
  dates: string[],
  params: RrgParams,
): RrgSymbolSeries {
  const n = dates.length;
  const rawRs: (number | null)[] = new Array(n).fill(null);

  for (let i = 0; i < n; i++) {
    const s = symbolClose[i];
    const b = benchmarkClose[i];
    if (s !== null && b !== null && b > 0 && s > 0) {
      rawRs[i] = (s / b) * 100;
    }
  }

  let trendArr: (number | null)[];
  let momentumArr: (number | null)[];

  if (params.formula === 'jdk') {
    const rsFast = computeEma(rawRs, params.trendFast);
    const { mean: rsMean, std: rsStd } = computeRollingStats(rawRs, params.trendSlow);
    trendArr = new Array(n).fill(null);
    for (let i = 0; i < n; i++) {
      const f = rsFast[i];
      const m = rsMean[i];
      const sd = rsStd[i];
      if (f !== null && m !== null && sd !== null && sd > 1e-9) {
        trendArr[i] = 100 + ((f - m) / sd) * 3.0;
      }
    }

    const roc: (number | null)[] = new Array(n).fill(null);
    for (let i = params.momentumPeriod; i < n; i++) {
      const cur = trendArr[i];
      const prev = trendArr[i - params.momentumPeriod];
      if (cur !== null && prev !== null && prev !== 0) {
        roc[i] = cur - prev;
      }
    }
    const rocSmooth = computeEma(roc, params.momentumSmooth);
    const { mean: rMean, std: rStd } = computeRollingStats(rocSmooth, params.trendSlow);
    momentumArr = new Array(n).fill(null);
    for (let i = 0; i < n; i++) {
      const v = rocSmooth[i];
      const m = rMean[i];
      const sd = rStd[i];
      if (v !== null && m !== null && sd !== null && sd > 1e-9) {
        momentumArr[i] = 100 + ((v - m) / sd) * 3.0;
      }
    }
  } else {
    // Classic smooth EMA-over-EMA relative cycle ratio (calibrated against NSE benchmarks)
    const rsFast = computeEma(rawRs, params.trendFast);
    const rsSlow = computeEma(rawRs, params.trendSlow);
    trendArr = new Array(n).fill(null);
    for (let i = 0; i < n; i++) {
      const f = rsFast[i];
      const s = rsSlow[i];
      if (f !== null && s !== null && s > 0) {
        trendArr[i] = 100 * (f / s);
      }
    }

    // Momentum = smoothed velocity of Trend relative to its own rolling EMA baseline
    const trendSmooth = computeEma(trendArr, params.momentumSmooth);
    const trendBase = computeEma(trendArr, params.momentumPeriod);
    momentumArr = new Array(n).fill(null);
    for (let i = 0; i < n; i++) {
      const cur = trendSmooth[i];
      const base = trendBase[i];
      if (cur !== null && base !== null && base > 0) {
        const rawRatio = cur / base - 1;
        momentumArr[i] = 100 + rawRatio * 100 * 1.5;
      }
    }
  }

  const points: RrgPoint[] = [];
  let validStartIdx = -1;

  for (let i = 0; i < n; i++) {
    const tr = trendArr[i];
    const mo = momentumArr[i];
    const rs = rawRs[i];
    const sc = symbolClose[i];
    const bc = benchmarkClose[i];
    if (tr !== null && mo !== null && rs !== null && sc !== null && bc !== null) {
      if (validStartIdx === -1) validStartIdx = i;
      const tVal = Number(tr.toFixed(2));
      const mVal = Number(mo.toFixed(2));
      points.push({
        date: dates[i],
        trend: tVal,
        momentum: mVal,
        rawRs: rs,
        close: sc,
        benchmarkClose: bc,
        quadrant: getQuadrant(tVal, mVal),
      });
    } else {
      points.push({
        date: dates[i],
        trend: Number.NaN,
        momentum: Number.NaN,
        rawRs: Number.NaN,
        close: sc ?? Number.NaN,
        benchmarkClose: bc ?? Number.NaN,
        quadrant: 'Recovering',
      });
    }
  }

  return {
    id: item.id,
    label: item.label,
    shortName: item.shortName,
    category: item.category,
    source: item.source ?? 'NSE_ARCHIVE',
    points,
    validStartIdx,
  };
}

/**
 * Extracts the tail slice [startIdx .. endIdx] (inclusive) for display & animation.
 */
export function sliceRrgTail(
  seriesList: RrgSymbolSeries[],
  startIdx: number,
  endIdx: number,
): RrgTailSlice[] {
  const safeStart = Math.max(0, startIdx);
  const slices: RrgTailSlice[] = [];

  for (const s of seriesList) {
    const safeEnd = Math.min(s.points.length - 1, endIdx);
    if (safeEnd < 0) continue;

    const tail: RrgPoint[] = [];
    for (let i = safeStart; i <= safeEnd; i++) {
      const p = s.points[i];
      if (p && Number.isFinite(p.trend) && Number.isFinite(p.momentum)) {
        tail.push(p);
      }
    }
    if (tail.length === 0) continue;

    const first = tail[0];
    const current = tail[tail.length - 1];
    const prev = tail.length > 1 ? tail[tail.length - 2] : current;
    const periodReturnPct = first.close > 0 ? ((current.close - first.close) / first.close) * 100 : 0;
    const benchmarkReturnPct =
      first.benchmarkClose > 0
        ? ((current.benchmarkClose - first.benchmarkClose) / first.benchmarkClose) * 100
        : 0;

    slices.push({
      id: s.id,
      label: s.label,
      shortName: s.shortName,
      category: s.category,
      source: s.source,
      current,
      tail,
      quadrant: current.quadrant,
      deltaTrend: Number((current.trend - prev.trend).toFixed(2)),
      deltaMomentum: Number((current.momentum - prev.momentum).toFixed(2)),
      periodReturnPct: Number(periodReturnPct.toFixed(2)),
      benchmarkReturnPct: Number(benchmarkReturnPct.toFixed(2)),
      relativeReturnPct: Number((periodReturnPct - benchmarkReturnPct).toFixed(2)),
    });
  }

  return slices;
}

export function formatReadableDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatShortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
