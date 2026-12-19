create table if not exists fx_currencies (id int primary key, name text, stock_count int, updated_at timestamptz default now());
create table if not exists fx_pairs (id int primary key, sector_id int, ticker text, company_name text, price numeric);
create table if not exists fx_benchmarks (id int primary key, name text, ticker text, price numeric, updated_at timestamptz default now());
create table if not exists fx_snapshots (sector_id int, ytd_pct numeric, week_pct numeric, synced_at timestamptz default now());
