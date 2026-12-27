-- Real payments. The old table only ever held pretend purchases from test builds.
drop table purchases;
create table payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users on delete set null,
  pack_id uuid references packs on delete set null,
  pack_name text not null,
  credits int not null check (credits > 0),
  amount int not null check (amount >= 100), -- in paise
  test boolean not null,
  -- open: can be paid. closed: too old to be offered again, but money that still arrives is honoured.
  status text not null default 'open' check (status in ('open','closed','paid','refunding','refunded')),
  order_id text unique,
  payment_id text unique,
  method text not null default '',
  problem text not null default '',
  dispute text not null default '',
  refund_try int not null default 0,
  refund_id text,
  refund_amount int not null default 0 check (refund_amount between 0 and amount),
  refund_credits int not null default 0 check (refund_credits between 0 and credits),
  refund_by text not null default '',
  refund_note text not null default '',
  created_at timestamptz not null default now(),
  checked_at timestamptz not null default now(),
  paid_at timestamptz,
  refunded_at timestamptz,
  check (status not in ('paid','refunding','refunded') or payment_id is not null)
);
-- One open order per customer and pack, so pressing Buy twice can never make two orders.
create unique index payments_open on payments (user_id, pack_id) where status = 'open';
create index payments_user on payments (user_id, created_at desc);
create index payments_time on payments (created_at desc);
create index payments_check on payments (checked_at) where status in ('open','closed','refunding');
insert into settings (key, value) values ('sales', '{"open":true}');
