// Serverless daily EOD sync endpoint (Vercel Cron / free external cron -> Supabase Postgres).
// Triggered with header: Authorization: Bearer <SYNC_SECRET> (or Vercel Cron automatically).
// Fetches today's (or recent missing weekday) official NSE India CSV and upserts to Supabase.

import { createClient } from '@supabase/supabase-js';
import { INDEX_REGISTRY, normalizeName } from '../scripts/indices-config.mjs';

const NSE_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/csv,text/plain,*/*',
  Referer: 'https://www.nseindia.com/',
};

const NAME_TO_ID = new Map(INDEX_REGISTRY.map((e) => [normalizeName(e.nseName), e.id]));

function toIsoDate(d) {
  return d.toISOString().slice(0, 10);
}

function toDdmmyyyy(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}${m}${y}`;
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
      } else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function parseNum(v) {
  if (v == null || v === '' || v === '-') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : null;
}

export default async function handler(req, res) {
  const syncSecret = process.env.SYNC_SECRET;
  if (syncSecret) {
    const auth = req.headers.authorization ?? '';
    if (auth !== `Bearer ${syncSecret}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.' });
  }

  // Check last 5 calendar days (weekdays) to safely catch missed holidays/late posts
  const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const candidateDates = [];
  for (let offset = 0; offset <= 5; offset++) {
    const d = new Date(nowIst);
    d.setUTCDate(d.getUTCDate() - offset);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) candidateDates.push(toIsoDate(d));
  }

  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  let daysSynced = 0;
  let rowsUpserted = 0;
  const syncedDates = [];

  for (const iso of candidateDates) {
    const url = `https://nsearchives.nseindia.com/content/indices/ind_close_all_${toDdmmyyyy(iso)}.csv`;
    const upstream = await fetch(url, { headers: NSE_HEADERS });
    if (upstream.status === 404) continue;
    if (!upstream.ok) continue;

    const text = await upstream.text();
    if (!text.includes('Closing Index Value')) continue;

    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
    const header = parseCsvLine(lines[0]).map((h) => normalizeName(h));
    const idxName = header.indexOf('index name');
    const idxOpen = header.indexOf('open index value');
    const idxHigh = header.indexOf('high index value');
    const idxLow = header.indexOf('low index value');
    const idxClose = header.indexOf('closing index value');
    const idxPe = header.indexOf('p/e');
    const idxPb = header.indexOf('p/b');
    const idxDiv = header.indexOf('div yield');
    if (idxName === -1 || idxClose === -1) continue;

    const batch = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const id = NAME_TO_ID.get(normalizeName(cols[idxName]));
      if (!id) continue;
      const close = parseNum(cols[idxClose]);
      if (close === null || close <= 0) continue;
      batch.push({
        index_id: id,
        trade_date: iso,
        open: idxOpen !== -1 ? parseNum(cols[idxOpen]) : null,
        high: idxHigh !== -1 ? parseNum(cols[idxHigh]) : null,
        low: idxLow !== -1 ? parseNum(cols[idxLow]) : null,
        close,
        pe: idxPe !== -1 ? parseNum(cols[idxPe]) : null,
        pb: idxPb !== -1 ? parseNum(cols[idxPb]) : null,
        div_yield: idxDiv !== -1 ? parseNum(cols[idxDiv]) : null,
        source: 'NSE_ARCHIVE',
      });
    }

    if (batch.length > 0) {
      const { error } = await supabase
        .from('index_eod_prices')
        .upsert(batch, { onConflict: 'index_id,trade_date' });
      if (error) {
        return res.status(500).json({ error: error.message, date: iso });
      }
      daysSynced++;
      rowsUpserted += batch.length;
      syncedDates.push(iso);
    }
  }

  await supabase.from('sync_logs').insert({
    source: 'VERCEL_CRON_NSE_ARCHIVE',
    trading_days_added: daysSynced,
    rows_upserted: rowsUpserted,
    status: 'success',
  });

  return res.status(200).json({ ok: true, daysSynced, rowsUpserted, syncedDates });
}
