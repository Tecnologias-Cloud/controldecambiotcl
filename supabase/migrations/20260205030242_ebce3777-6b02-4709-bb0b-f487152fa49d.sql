create table if not exists release_catalog (
  tag text primary key,
  date text null,
  summary text null,
  has_security_fixes boolean default false,
  raw_json jsonb not null,
  updated_at timestamptz default now()
);

create index if not exists idx_release_catalog_updated_at
on release_catalog (updated_at desc);