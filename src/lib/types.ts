export type IndexCategory = 'benchmark' | 'sectoral' | 'thematic' | 'broad' | 'factor' | 'stock';

export type Quadrant = 'Accelerating' | 'Decelerating' | 'Underperforming' | 'Recovering';

export type IntervalMode = 'daily' | 'weekly' | 'monthly';

export type RrgFormula = 'ratio' | 'jdk';

export interface IndexValuation {
  pe: number | null;
  pb: number | null;
  dy: number | null;
  date: string;
}

export interface IndexCatalogItem {
  id: string;
  nseName: string;
  label: string;
  shortName: string;
  category: IndexCategory;
  isBenchmark: boolean;
  defaultSelected: boolean;
  source?: 'NSE_ARCHIVE' | 'YAHOO_EOD';
  valuation?: IndexValuation | null;
}

export interface EodDataset {
  source: string;
  backendMode: 'supabase' | 'snapshot';
  generatedAt: string;
  fromDate: string;
  toDate: string;
  tradingDays: number;
  catalog: IndexCatalogItem[];
  dates: string[];
  series: Record<string, (number | null)[]>;
}

export interface ResampledDataset {
  dates: string[];
  series: Record<string, (number | null)[]>;
}

export interface RrgPoint {
  date: string;
  trend: number;      // X-axis: Relative Strength Trend (RS-Ratio)
  momentum: number;   // Y-axis: Strength Momentum (RS-Momentum)
  rawRs: number;
  close: number;
  benchmarkClose: number;
  quadrant: Quadrant;
}

export interface RrgSymbolSeries {
  id: string;
  label: string;
  shortName: string;
  category: IndexCategory;
  source: 'NSE_ARCHIVE' | 'YAHOO_EOD';
  points: RrgPoint[];          // All computed points aligned with resampled dates
  validStartIdx: number;       // First index with valid trend & momentum
}

export interface RrgTailSlice {
  id: string;
  label: string;
  shortName: string;
  category: IndexCategory;
  source: 'NSE_ARCHIVE' | 'YAHOO_EOD';
  current: RrgPoint;
  tail: RrgPoint[];            // Ordered oldest -> newest ending at current
  quadrant: Quadrant;
  deltaTrend: number;
  deltaMomentum: number;
  periodReturnPct: number;
  benchmarkReturnPct: number;
  relativeReturnPct: number;
}

export interface RrgParams {
  formula: RrgFormula;
  trendFast: number;
  trendSlow: number;
  momentumPeriod: number;
  momentumSmooth: number;
}

export const QUADRANT_META: Record<
  Quadrant,
  {
    color: string;
    trailHex: string;
    bgFill: string;
    badgeBg: string;
    badgeBorder: string;
    badgeText: string;
    labelPos: 'tl' | 'tr' | 'bl' | 'br';
    description: string;
  }
> = {
  Recovering: {
    color: '#818cf8',
    trailHex: '#8488ff',
    bgFill: 'rgba(67, 56, 148, 0.19)',
    badgeBg: 'rgba(99, 102, 241, 0.14)',
    badgeBorder: 'rgba(129, 140, 248, 0.32)',
    badgeText: '#9aa0ff',
    labelPos: 'tl',
    description: 'Relative strength below 100, momentum turning up (>100)',
  },
  Accelerating: {
    color: '#4ade80',
    trailHex: '#4ade80',
    bgFill: 'rgba(20, 83, 45, 0.24)',
    badgeBg: 'rgba(34, 197, 94, 0.14)',
    badgeBorder: 'rgba(74, 222, 128, 0.32)',
    badgeText: '#5ee88d',
    labelPos: 'tr',
    description: 'Outperforming benchmark with rising momentum',
  },
  Decelerating: {
    color: '#f5a524',
    trailHex: '#f09e40',
    bgFill: 'rgba(120, 72, 18, 0.20)',
    badgeBg: 'rgba(245, 158, 11, 0.14)',
    badgeBorder: 'rgba(251, 191, 36, 0.32)',
    badgeText: '#f5b042',
    labelPos: 'br',
    description: 'Still above 100 trend, but losing relative momentum',
  },
  Underperforming: {
    color: '#f87171',
    trailHex: '#e85d5d',
    bgFill: 'rgba(127, 29, 29, 0.20)',
    badgeBg: 'rgba(239, 68, 68, 0.14)',
    badgeBorder: 'rgba(248, 113, 113, 0.32)',
    badgeText: '#f27272',
    labelPos: 'bl',
    description: 'Lagging benchmark on both trend and momentum',
  },
};

export const DEFAULT_PARAMS_BY_INTERVAL: Record<IntervalMode, RrgParams> = {
  weekly: {
    formula: 'ratio',
    trendFast: 5,
    trendSlow: 30,
    momentumPeriod: 12,
    momentumSmooth: 2,
  },
  daily: {
    formula: 'ratio',
    trendFast: 20,
    trendSlow: 100,
    momentumPeriod: 20,
    momentumSmooth: 5,
  },
  monthly: {
    formula: 'ratio',
    trendFast: 3,
    trendSlow: 10,
    momentumPeriod: 6,
    momentumSmooth: 2,
  },
};
