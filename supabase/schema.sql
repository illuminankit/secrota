-- SecRota Free-Tier Supabase PostgreSQL Schema
-- Run this once in the Supabase SQL Editor (Project -> SQL Editor -> New Query).
-- Storage footprint for 5 years of ~38 indices is ~8 MB (well within the 500 MB free tier).

create table if not exists public.indices (
  id text primary key,
  nse_name text not null unique,
  label text not null,
  short_name text not null,
  category text not null check (category in ('benchmark', 'sectoral', 'thematic', 'broad', 'factor')),
  is_benchmark boolean not null default false,
  default_selected boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.index_eod_prices (
  index_id text not null references public.indices(id) on delete cascade,
  trade_date date not null,
  open numeric(14, 2),
  high numeric(14, 2),
  low numeric(14, 2),
  close numeric(14, 2) not null,
  pe numeric(10, 2),
  pb numeric(10, 2),
  div_yield numeric(10, 2),
  source text not null default 'NSE_ARCHIVE',
  created_at timestamptz not null default now(),
  primary key (index_id, trade_date)
);

create index if not exists idx_eod_trade_date on public.index_eod_prices (trade_date desc);

create table if not exists public.sync_logs (
  id bigint generated always as identity primary key,
  source text not null,
  trading_days_added integer not null default 0,
  rows_upserted integer not null default 0,
  status text not null,
  error_message text,
  ran_at timestamptz not null default now()
);

-- Public read-only access via Row Level Security (writes only via service_role key)
alter table public.indices enable row level security;
alter table public.index_eod_prices enable row level security;
alter table public.sync_logs enable row level security;

drop policy if exists "Public read indices" on public.indices;
create policy "Public read indices"
  on public.indices for select
  using (true);

drop policy if exists "Public read eod prices" on public.index_eod_prices;
create policy "Public read eod prices"
  on public.index_eod_prices for select
  using (true);

drop policy if exists "Public read sync logs" on public.sync_logs;
create policy "Public read sync logs"
  on public.sync_logs for select
  using (true);
