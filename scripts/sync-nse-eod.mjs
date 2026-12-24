#!/usr/bin/env node
/**
 * Official NSE India EOD Index Archive Ingestion & Backfill Script
 *
 * Primary Source:
 *   https://nsearchives.nseindia.com/content/indices/ind_close_all_DDMMYYYY.csv
 *
 * Usage:
 *   One-time backfill:  node scripts/sync-nse-eod.mjs --from=2022-01-01
 *   Daily incremental:  node scripts/sync-nse-eod.mjs --incremental
 *   Sync + Supabase:    node scripts/sync-nse-eod.mjs --incremental --supabase
 *   Custom range:       node scripts/sync-nse-eod.mjs --from=2025-01-01 --to=2025-12-31
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDEX_REGISTRY, normalizeName } from './indices-config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const DATA_FILE = path.join(DATA_DIR, 'indices-eod.json');
const META_FILE = path.join(DATA_DIR, 'meta.json');

const NSE_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/csv,text/plain,*/*',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: 'https://www.nseindia.com/',
};

const NAME_TO_ID = new Map(
  INDEX_REGISTRY.map((entry) => [normalizeName(entry.nseName), entry.id]),
);

function parseArgs(argv) {
  const opts = {
    from: null,
    to: null,
    incremental: false,
    supabase: false,
    supabaseAll: false,
    concurrency: 4,
    delayMs: 120,
  };
  for (const arg of argv) {
    if (arg.startsWith('--from=')) opts.from = arg.slice(7);
    else if (arg.startsWith('--to=')) opts.to = arg.slice(5);
    else if (arg === '--incremental') opts.incremental = true;
    else if (arg === '--supabase') opts.supabase = true;
    else if (arg === '--supabase-all') {
      opts.supabase = true;
      opts.supabaseAll = true;
    } else if (arg.startsWith('--concurrency=')) opts.concurrency = Math.max(1, Math.min(8, Number(arg.slice(14)) || 4));
    else if (arg.startsWith('--delay=')) opts.delayMs = Math.max(0, Number(arg.slice(8)) || 120);
  }
  return opts;
}

function toIsoDate(d) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toDdmmyyyy(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}${m}${y}`;
}

function getTodayIstIso() {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return toIsoDate(ist);
}

function enumerateWeekdays(fromIso, toIso) {
  const dates = [];
  const cursor = new Date(`${fromIso}T00:00:00Z`);
  const end = new Date(`${toIso}T00:00:00Z`);
  while (cursor <= end) {
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      dates.push(toIsoDate(cursor));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseNum(v) {
  if (v == null || v === '' || v === '-') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : null;
}

function parseNseCsv(csvText) {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return null;

  const header = parseCsvLine(lines[0]).map((h) => normalizeName(h));
  const idxName = header.indexOf('index name');
  const idxOpen = header.indexOf('open index value');
  const idxHigh = header.indexOf('high index value');
  const idxLow = header.indexOf('low index value');
  const idxClose = header.indexOf('closing index value');
  const idxPe = header.indexOf('p/e');
  const idxPb = header.indexOf('p/b');
  const idxDiv = header.indexOf('div yield');
  if (idxName === -1 || idxClose === -1) return null;

  const rows = {};
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const id = NAME_TO_ID.get(normalizeName(cols[idxName]));
    if (!id) continue;
    const close = parseNum(cols[idxClose]);
    if (close === null || close <= 0) continue;
    rows[id] = {
      c: close,
      o: idxOpen !== -1 ? parseNum(cols[idxOpen]) : null,
      h: idxHigh !== -1 ? parseNum(cols[idxHigh]) : null,
      l: idxLow !== -1 ? parseNum(cols[idxLow]) : null,
      pe: idxPe !== -1 ? parseNum(cols[idxPe]) : null,
      pb: idxPb !== -1 ? parseNum(cols[idxPb]) : null,
      dy: idxDiv !== -1 ? parseNum(cols[idxDiv]) : null,
    };
  }
  return Object.keys(rows).length > 0 ? rows : null;
}

async function fetchNseDay(iso, retries = 2) {
  const url = `https://nsearchives.nseindia.com/content/indices/ind_close_all_${toDdmmyyyy(iso)}.csv`;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(url, { headers: NSE_HEADERS, signal: controller.signal });
      clearTimeout(timeout);
      if (res.status === 404) return { iso, status: 'holiday', rows: null };
      if (!res.ok) {
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
          continue;
        }
        return { iso, status: `http_${res.status}`, rows: null };
      }
      const text = await res.text();
      if (!text.includes('Closing Index Value')) {
        return { iso, status: 'invalid', rows: null };
      }
      const rows = parseNseCsv(text);
      return rows ? { iso, status: 'ok', rows } : { iso, status: 'empty', rows: null };
    } catch (err) {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
      return { iso, status: `error:${err.message}`, rows: null };
    }
  }
  return { iso, status: 'failed', rows: null };
}

async function runPool(items, concurrency, worker, onProgress) {
  const results = new Array(items.length);
  let nextIdx = 0;
  let completed = 0;

  async function lane() {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      results[idx] = await worker(items[idx], idx);
      completed++;
      if (onProgress) onProgress(completed, items.length, results[idx]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => lane()));
  return results;
}

async function loadExistingData() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const byDate = new Map();
    const dates = parsed.dates ?? [];
    for (let di = 0; di < dates.length; di++) {
      const d = dates[di];
      const dayRows = {};
      for (const entry of INDEX_REGISTRY) {
        const arr = parsed.series?.[entry.id];
        const val = arr ? arr[di] : null;
        if (val !== null && val !== undefined) {
          dayRows[entry.id] = { c: val };
        }
      }
      if (Object.keys(dayRows).length > 0) {
        byDate.set(d, dayRows);
      }
    }
    const existingValuation = {};
    for (const item of parsed.catalog ?? []) {
      if (item.id && item.valuation) {
        existingValuation[item.id] = item.valuation;
      }
    }
    return { byDate, existingValuation };
  } catch {
    return { byDate: new Map(), existingValuation: {} };
  }
}

async function syncToSupabase(newDayResults) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.warn('[supabase] Skipping Supabase upload — SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set.');
    return;
  }

  const { createClient } = await import('@supabase/supabase-js');
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  // 1. Upsert catalog metadata
  const catalogRows = INDEX_REGISTRY.map((entry) => ({
    id: entry.id,
    nse_name: entry.nseName,
    label: entry.label,
    short_name: entry.shortName,
    category: entry.category,
    is_benchmark: entry.isBenchmark,
    default_selected: entry.defaultSelected,
  }));

  const { error: catErr } = await supabase.from('indices').upsert(catalogRows, { onConflict: 'id' });
  if (catErr) throw new Error(`Supabase indices upsert failed: ${catErr.message}`);

  // 2. Upsert OHLC EOD rows in chunks of 500
  const priceRows = [];
  for (const res of newDayResults) {
    if (res.status !== 'ok' || !res.rows) continue;
    for (const [indexId, rec] of Object.entries(res.rows)) {
      priceRows.push({
        index_id: indexId,
        trade_date: res.iso,
        open: rec.o ?? null,
        high: rec.h ?? null,
        low: rec.l ?? null,
        close: rec.c,
        pe: rec.pe ?? null,
        pb: rec.pb ?? null,
        div_yield: rec.dy ?? null,
        source: 'NSE_ARCHIVE',
      });
    }
  }

  const CHUNK = 500;
  for (let i = 0; i < priceRows.length; i += CHUNK) {
    const chunk = priceRows.slice(i, i + CHUNK);
    const { error } = await supabase
      .from('index_eod_prices')
      .upsert(chunk, { onConflict: 'index_id,trade_date' });
    if (error) throw new Error(`Supabase price upsert failed at chunk ${i}: ${error.message}`);
  }

  // 3. Log sync run
  await supabase.from('sync_logs').insert({
    source: 'NSE_ARCHIVE',
    trading_days_added: newDayResults.filter((r) => r.status === 'ok').length,
    rows_upserted: priceRows.length,
    status: 'success',
  });

  console.log(`[supabase] Upserted ${catalogRows.length} indices and ${priceRows.length} EOD rows.`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const todayIst = getTodayIstIso();
  const { byDate: existing, existingValuation } = await loadExistingData();
  const initialCount = existing.size;

  let fromIso = opts.from;
  const toIso = opts.to ?? todayIst;

  if (opts.incremental || (!fromIso && existing.size > 0)) {
    const sortedExisting = [...existing.keys()].sort();
    const lastDate = sortedExisting[sortedExisting.length - 1];
    if (lastDate) {
      // Overlap by 5 calendar days to safely catch late revisions/missed days
      const overlap = new Date(`${lastDate}T00:00:00Z`);
      overlap.setUTCDate(overlap.getUTCDate() - 5);
      fromIso = toIsoDate(overlap);
    } else {
      fromIso = '2022-01-01';
    }
  } else if (!fromIso) {
    fromIso = '2022-01-01';
  }

  const allWeekdays = enumerateWeekdays(fromIso, toIso);
  // Skip already-cached dates when running backfill, keep last 5 days overlapping on incremental
  const targets = allWeekdays.filter((d) => {
    if (!existing.has(d)) return true;
    return false;
  });

  console.log(
    `[nse-sync] Source: nsearchives.nseindia.com | Range: ${fromIso} -> ${toIso} | Existing days: ${existing.size} | To fetch: ${targets.length}`,
  );

  let okCount = 0;
  let holidayCount = 0;
  let errCount = 0;
  const newResults = [];

  if (targets.length > 0) {
    const started = Date.now();
    const fetched = await runPool(
      targets,
      opts.concurrency,
      async (iso) => {
        const res = await fetchNseDay(iso);
        if (opts.delayMs > 0) await new Promise((r) => setTimeout(r, opts.delayMs));
        return res;
      },
      (done, total, item) => {
        if (item.status === 'ok') okCount++;
        else if (item.status === 'holiday') holidayCount++;
        else errCount++;
        if (done % 100 === 0 || done === total) {
          const secs = ((Date.now() - started) / 1000).toFixed(1);
          process.stdout.write(
            `\r[nse-sync] Progress: ${done}/${total} (${okCount} trading, ${holidayCount} holidays, ${errCount} other) [${secs}s]`,
          );
        }
      },
    );
    console.log('');

    for (const res of fetched) {
      if (res.status === 'ok' && res.rows) {
        existing.set(res.iso, res.rows);
        newResults.push(res);
      }
    }
  }

  // Sort dates chronologically and build compact columnar JSON
  const sortedDates = [...existing.keys()].sort();
  const series = {};
  for (const entry of INDEX_REGISTRY) {
    series[entry.id] = new Array(sortedDates.length).fill(null);
  }
  const latestValuation = { ...existingValuation };

  for (let di = 0; di < sortedDates.length; di++) {
    const dayRows = existing.get(sortedDates[di]);
    for (const entry of INDEX_REGISTRY) {
      const rec = dayRows[entry.id];
      if (rec) {
        series[entry.id][di] = rec.c;
        if (rec.pe != null || rec.pb != null || rec.dy != null) {
          const prevDate = latestValuation[entry.id]?.date ?? '';
          if (sortedDates[di] >= prevDate) {
            latestValuation[entry.id] = {
              pe: rec.pe ?? null,
              pb: rec.pb ?? null,
              dy: rec.dy ?? null,
              date: sortedDates[di],
            };
          }
        }
      }
    }
  }

  const lastUpdatedDate = sortedDates[sortedDates.length - 1] ?? null;
  const payload = {
    source: 'NSE India Official EOD Archives (nsearchives.nseindia.com)',
    generatedAt: new Date().toISOString(),
    fromDate: sortedDates[0] ?? null,
    toDate: lastUpdatedDate,
    tradingDays: sortedDates.length,
    catalog: INDEX_REGISTRY.map(({ nseName, ...rest }) => ({
      ...rest,
      nseName,
      valuation: latestValuation[rest.id] ?? null,
    })),
    dates: sortedDates,
    series,
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  if (sortedDates.length < initialCount) {
    console.error(`[nse-sync] Safety abort: refusing to shrink dataset from ${initialCount} to ${sortedDates.length} days.`);
    process.exit(1);
  }
  const tmpFile = `${DATA_FILE}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(payload), 'utf8');
  await fs.rename(tmpFile, DATA_FILE);

  const meta = {
    source: payload.source,
    sourceUrl: 'https://nsearchives.nseindia.com/content/indices/',
    generatedAt: payload.generatedAt,
    fromDate: payload.fromDate,
    toDate: payload.toDate,
    tradingDays: payload.tradingDays,
    indexCount: INDEX_REGISTRY.length,
    lastRun: {
      fetchedDays: okCount,
      holidaysSkipped: holidayCount,
      errors: errCount,
    },
  };
  await fs.writeFile(META_FILE, JSON.stringify(meta, null, 2), 'utf8');

  const stat = await fs.stat(DATA_FILE);
  console.log(
    `[nse-sync] Wrote ${DATA_FILE} (${(stat.size / 1024).toFixed(1)} KB) — ${sortedDates.length} trading days (${meta.fromDate} to ${meta.toDate}).`,
  );

  if (opts.supabase) {
    if (opts.supabaseAll) {
      const allDayResults = sortedDates.map((iso) => ({
        iso,
        status: 'ok',
        rows: existing.get(iso),
      }));
      await syncToSupabase(allDayResults);
    } else if (newResults.length > 0) {
      await syncToSupabase(newResults);
    } else {
      console.log('[supabase] Already up to date — no new rows to upload.');
    }
  }
}

main().catch((err) => {
  console.error('[nse-sync] FATAL:', err);
  process.exit(1);
});
