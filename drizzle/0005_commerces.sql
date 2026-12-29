-- Commerces, partenariats, prix réservés à TT.com, bilan et journal de l'administration.
create extension if not exists btree_gist;
alter table users add column role text not null default 'user' check (role in ('user', 'admin'));
create table businesses (
	id uuid primary key default gen_random_uuid(),
	owner_id uuid not null unique references users (id),
	name text not null,
	category text not null,
	city text not null,
	district text not null,
	landmark text,
	description text not null,
	search_text text not null,
	status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'removed')),
	rejection_reason text,
	reviewed_by uuid references users (id),
	reviewed_at timestamptz,
	example boolean not null default false,
	updated_at timestamptz not null default now(),
	created_at timestamptz not null default now()
);
create index businesses_place on businesses (city, status, created_at);
create table business_photos (
	id uuid primary key default gen_random_uuid(),
	business_id uuid not null references businesses (id) on delete cascade,
	photo text not null,
	position smallint not null check (position between 1 and 5),
	unique (business_id, position)
);
create table business_prices (
	id uuid primary key default gen_random_uuid(),
	business_id uuid not null references businesses (id) on delete cascade,
	service text not null,
	price integer not null check (price > 0),
	position smallint not null
);
create index business_prices_business on business_prices (business_id, position);
create table business_hours (
	id uuid primary key default gen_random_uuid(),
	business_id uuid not null references businesses (id) on delete cascade,
	weekday smallint not null check (weekday between 1 and 7),
	opens time not null,
	closes time not null,
	check (opens < closes)
);
create index business_hours_business on business_hours (business_id, weekday);
create table partnerships (
	id uuid primary key default gen_random_uuid(),
	business_id uuid not null references businesses (id),
	starts_on date not null,
	ends_on date not null,
	amount integer not null check (amount >= 0),
	payment_ref text,
	activated_by uuid not null references users (id),
	stopped_at timestamptz,
	created_at timestamptz not null default now(),
	check (starts_on <= ends_on),
	constraint partnerships_overlap exclude using gist (business_id with =, daterange(starts_on, ends_on, '[]') with &&) where (stopped_at is null)
);
create table promotions (
	id uuid primary key default gen_random_uuid(),
	business_id uuid not null references businesses (id),
	service text not null,
	normal_price integer not null,
	tt_price integer not null check (tt_price > 0),
	conditions text,
	max_codes integer check (max_codes > 0),
	status text not null default 'active' check (status in ('active', 'stopped', 'removed')),
	ends_at timestamptz not null,
	created_at timestamptz not null default now(),
	check (tt_price < normal_price),
	check (ends_at <= created_at + interval '90 days')
);
create index promotions_business on promotions (business_id, status);
create table promo_codes (
	id uuid primary key default gen_random_uuid(),
	promotion_id uuid not null references promotions (id),
	user_id uuid not null references users (id),
	code text not null unique check (length(code) = 6),
	created_at timestamptz not null default now(),
	expires_at timestamptz not null,
	used_at timestamptz,
	cancelled_at timestamptz,
	unique (promotion_id, user_id),
	check (num_nonnulls(used_at, cancelled_at) <= 1)
);
create index promo_codes_user on promo_codes (user_id, created_at);
create table business_visits (
	business_id uuid not null references businesses (id) on delete cascade,
	day date not null,
	visitor_hash text not null,
	primary key (business_id, day, visitor_hash)
);
create table admin_actions (
	id uuid primary key default gen_random_uuid(),
	admin_id uuid not null references users (id),
	action text not null,
	target_table text not null,
	target_id text not null,
	details jsonb not null default '{}',
	created_at timestamptz not null default now()
);
create index admin_actions_date on admin_actions (created_at);
alter table conversations add column business_id uuid references businesses (id);
alter table conversations drop constraint conversations_subject;
alter table conversations add constraint conversations_subject check (num_nonnulls(offer_id, business_id) = 1);
alter table conversations add constraint conversations_business unique (business_id, starter_id);
