// Curated registry of official NSE India indices tracked by SecRota.
// `nseName` matches the "Index Name" column in NSE's official daily EOD CSV
// (https://nsearchives.nseindia.com/content/indices/ind_close_all_DDMMYYYY.csv),
// matched case-insensitively with normalized whitespace.

export const INDEX_REGISTRY = [
  // Broad Benchmarks
  { id: 'nifty-500', nseName: 'Nifty 500', label: 'Nifty 500', shortName: 'Nifty 500', category: 'benchmark', isBenchmark: true, defaultSelected: false },
  { id: 'nifty-50', nseName: 'Nifty 50', label: 'Nifty 50', shortName: 'Nifty 50', category: 'benchmark', isBenchmark: true, defaultSelected: false },
  { id: 'nifty-100', nseName: 'Nifty 100', label: 'Nifty 100', shortName: 'Nifty 100', category: 'benchmark', isBenchmark: true, defaultSelected: false },
  { id: 'nifty-200', nseName: 'Nifty 200', label: 'Nifty 200', shortName: 'Nifty 200', category: 'benchmark', isBenchmark: true, defaultSelected: false },
  { id: 'nifty-next-50', nseName: 'Nifty Next 50', label: 'Nifty Next 50', shortName: 'Nifty Next 50', category: 'benchmark', isBenchmark: true, defaultSelected: false },
  { id: 'nifty-midcap-150', nseName: 'Nifty Midcap 150', label: 'Nifty Midcap 150', shortName: 'Midcap 150', category: 'benchmark', isBenchmark: true, defaultSelected: false },
  { id: 'nifty-smallcap-250', nseName: 'Nifty Smallcap 250', label: 'Nifty Smallcap 250', shortName: 'Smallcap 250', category: 'benchmark', isBenchmark: true, defaultSelected: false },

  // Default 17 Core Sectoral & Thematic Indices (matches Relative Cycle Graph layout)
  { id: 'nifty-auto', nseName: 'Nifty Auto', label: 'Nifty Auto', shortName: 'Nifty Auto', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-bank', nseName: 'Nifty Bank', label: 'Nifty Bank', shortName: 'Nifty Bank', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-fin-service', nseName: 'Nifty Financial Services', label: 'Nifty Financial Services', shortName: 'Nifty Financial Services', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-healthcare', nseName: 'Nifty Healthcare Index', label: 'Nifty Healthcare', shortName: 'Nifty Healthcare', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-it', nseName: 'Nifty IT', label: 'Nifty IT', shortName: 'Nifty IT', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-media', nseName: 'Nifty Media', label: 'Nifty Media', shortName: 'Nifty Media', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-metal', nseName: 'Nifty Metal', label: 'Nifty Metal', shortName: 'Nifty Metal', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-fmcg', nseName: 'Nifty FMCG', label: 'Nifty FMCG', shortName: 'Nifty FMCG', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-pharma', nseName: 'Nifty Pharma', label: 'Nifty Pharma', shortName: 'Nifty Pharma', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-private-bank', nseName: 'Nifty Private Bank', label: 'Nifty Private Bank', shortName: 'Nifty Private Bank', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-psu-bank', nseName: 'Nifty PSU Bank', label: 'Nifty PSU Bank', shortName: 'Nifty PSU Bank', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-realty', nseName: 'Nifty Realty', label: 'Nifty Realty', shortName: 'Nifty Realty', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-consumer-durables', nseName: 'Nifty Consumer Durables', label: 'Nifty Consumer Durables', shortName: 'Nifty Consumer Durables', category: 'sectoral', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-commodities', nseName: 'Nifty Commodities', label: 'Nifty Commodities', shortName: 'Nifty Commodities', category: 'thematic', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-energy', nseName: 'Nifty Energy', label: 'Nifty Energy', shortName: 'Nifty Energy', category: 'thematic', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-infra', nseName: 'Nifty Infrastructure', label: 'Nifty Infrastructure', shortName: 'Nifty Infrastructure', category: 'thematic', isBenchmark: false, defaultSelected: true },
  { id: 'nifty-pse', nseName: 'Nifty PSE', label: 'Nifty PSE', shortName: 'Nifty PSE', category: 'thematic', isBenchmark: false, defaultSelected: true },

  // Additional Sectoral, Thematic & Factor Indices (available in "Add Comparison")
  { id: 'nifty-oil-gas', nseName: 'Nifty Oil & Gas', label: 'Nifty Oil & Gas', shortName: 'Nifty Oil & Gas', category: 'sectoral', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-consumption', nseName: 'Nifty India Consumption', label: 'Nifty India Consumption', shortName: 'Nifty Consumption', category: 'thematic', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-cpse', nseName: 'Nifty CPSE', label: 'Nifty CPSE', shortName: 'Nifty CPSE', category: 'thematic', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-mnc', nseName: 'Nifty MNC', label: 'Nifty MNC', shortName: 'Nifty MNC', category: 'thematic', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-services', nseName: 'Nifty Services Sector', label: 'Nifty Services Sector', shortName: 'Nifty Services', category: 'thematic', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-defence', nseName: 'Nifty India Defence', label: 'Nifty India Defence', shortName: 'Nifty Defence', category: 'thematic', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-digital', nseName: 'Nifty India Digital', label: 'Nifty India Digital', shortName: 'Nifty Digital', category: 'thematic', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-manufacturing', nseName: 'Nifty India Manufacturing', label: 'Nifty India Manufacturing', shortName: 'Nifty Manufacturing', category: 'thematic', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-midcap-100', nseName: 'NIFTY Midcap 100', label: 'Nifty Midcap 100', shortName: 'Midcap 100', category: 'broad', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-smallcap-100', nseName: 'NIFTY Smallcap 100', label: 'Nifty Smallcap 100', shortName: 'Smallcap 100', category: 'broad', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-alpha-50', nseName: 'Nifty Alpha 50', label: 'Nifty Alpha 50', shortName: 'Alpha 50', category: 'factor', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-momentum-30', nseName: 'Nifty200 Momentum 30', label: 'Nifty200 Momentum 30', shortName: 'Momentum 30', category: 'factor', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-value-20', nseName: 'Nifty50 Value 20', label: 'Nifty50 Value 20', shortName: 'Value 20', category: 'factor', isBenchmark: false, defaultSelected: false },
  { id: 'nifty-low-vol-50', nseName: 'Nifty Low Volatility 50', label: 'Nifty Low Volatility 50', shortName: 'Low Vol 50', category: 'factor', isBenchmark: false, defaultSelected: false },
];

export function normalizeName(name) {
  return String(name ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}
