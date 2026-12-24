// Optional Vercel serverless proxy for adding individual NSE stocks (.NS)
// via Yahoo Finance EOD chart API with clean caching.
// Usage: GET /api/stock-eod?symbol=RELIANCE&from=2022-01-01

export default async function handler(req, res) {
  const rawSymbol = String(req.query.symbol ?? '').trim().toUpperCase();
  if (!rawSymbol || !/^[A-Z0-9&-]{1,20}(\.NS|\.BO)?$/.test(rawSymbol)) {
    return res.status(400).json({ error: 'Invalid NSE stock symbol' });
  }
  const ticker = rawSymbol.endsWith('.NS') || rawSymbol.endsWith('.BO') ? rawSymbol : `${rawSymbol}.NS`;
  const from = String(req.query.from ?? '2022-01-01');
  const period1 = Math.floor(new Date(`${from}T00:00:00Z`).getTime() / 1000);
  const period2 = Math.floor(Date.now() / 1000) + 86400;

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?period1=${period1}&period2=${period2}&interval=1d`;
    const upstream = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    });
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: `Upstream HTTP ${upstream.status}` });
    }
    const json = await upstream.json();
    const result = json?.chart?.result?.[0];
    if (!result?.timestamp || !result?.indicators?.quote?.[0]?.close) {
      return res.status(404).json({ error: `No EOD data found for ${ticker}` });
    }

    const timestamps = result.timestamp;
    const closes = result.indicators.quote[0].close;
    const points = [];
    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      if (c == null || !Number.isFinite(c)) continue;
      const d = new Date(timestamps[i] * 1000);
      const iso = d.toISOString().slice(0, 10);
      points.push({ date: iso, close: Number(c.toFixed(2)) });
    }

    res.setHeader('Cache-Control', 'public, s-maxage=14400, stale-while-revalidate=86400');
    return res.status(200).json({
      symbol: ticker.replace(/\.NS$|\.BO$/, ''),
      ticker,
      name: result.meta?.longName ?? result.meta?.shortName ?? ticker,
      source: 'Yahoo Finance EOD',
      points,
    });
  } catch (err) {
    return res.status(502).json({ error: err?.message ?? 'Failed to fetch stock EOD' });
  }
}
