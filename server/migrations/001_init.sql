create table users (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  lang text not null default 'hi' check (lang in ('hi','en')),
  status text not null default 'active' check (status in ('active','suspended')),
  features jsonb not null default '{}',
  credits int not null default 0 check (credits >= 0),
  note text not null default '',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);
create table otps (
  phone text primary key,
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  token_hash text not null unique,
  prev_token_hash text,
  rotated_at timestamptz,
  device text not null default '',
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index sessions_user on sessions (user_id);
create index sessions_prev on sessions (prev_token_hash);
create table shops (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  name text not null,
  place text not null default '',
  whatsapp text not null default '',
  logo_key text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index shops_user on shops (user_id) where deleted_at is null;
create table reels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  shop_id uuid not null references shops on delete cascade,
  client_key text not null,
  status text not null default 'draft'
    check (status in ('draft','analysing','needs_check','queued','rendering','ready','failed')),
  step text,
  template text not null default 'bazaar',
  music boolean not null default true,
  script text not null default '',
  fields jsonb not null default '{}',
  transcript jsonb,
  output_key text,
  thumb_key text,
  duration real,
  renders int not null default 0,
  charged int not null default 0,
  render_key text,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  deleted_at timestamptz,
  unique (user_id, client_key)
);
create index reels_user on reels (user_id, created_at desc, id) where deleted_at is null;
create index reels_status on reels (status, updated_at);
create table media (
  id uuid primary key default gen_random_uuid(),
  reel_id uuid not null references reels on delete cascade,
  kind text not null check (kind in ('clip','photo')),
  position int not null default 0,
  key text not null unique,
  mime text not null,
  size bigint not null,
  uploaded boolean not null default false,
  created_at timestamptz not null default now()
);
create index media_reel on media (reel_id, kind, position);
create table packs (
  id uuid primary key default gen_random_uuid(),
  name_hi text not null,
  name_en text not null,
  credits int not null check (credits > 0),
  price_inr int not null check (price_inr >= 0),
  active boolean not null default true,
  position int not null default 0
);
create table purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users on delete set null,
  pack_id uuid references packs on delete set null,
  provider text not null,
  transaction_id text not null,
  credits int not null,
  price_inr int not null,
  created_at timestamptz not null default now(),
  unique (provider, transaction_id)
);
create table credit_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references users on delete cascade,
  amount int not null,
  reason text not null,
  ref text not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, reason, ref)
);
create index credit_entries_user on credit_entries (user_id, id desc);
create table devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  session_id uuid references sessions on delete cascade,
  token text not null unique,
  platform text not null,
  app_version text not null default '',
  last_seen_at timestamptz not null default now()
);
create index devices_user on devices (user_id);
create table job_runs (
  id bigint generated always as identity primary key,
  reel_id uuid not null references reels on delete cascade,
  step text not null,
  attempt int not null,
  ms int not null,
  ok boolean not null,
  error text,
  created_at timestamptz not null default now()
);
create index job_runs_reel on job_runs (reel_id, id);
create index job_runs_time on job_runs (created_at);
create table settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
create table audit_log (
  id bigint generated always as identity primary key,
  actor text not null,
  action text not null,
  target text not null default '',
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);

insert into settings (key, value) values
 ('features', '{"maxShops":1,"maxClipSeconds":30,"maxPhotos":6,"templates":["bazaar","shringar","saaf"],"watermark":false,"freeChanges":2,"activeReels":2}'),
 ('signup', '{"open":true,"freeCredits":1}');
insert into packs (name_hi, name_en, credits, price_inr, position) values
 ('शुरुआत', 'Starter', 5, 499, 1), ('दुकानदार', 'Shop', 12, 1099, 2), ('थोक', 'Bulk', 30, 2499, 3);
