create extension if not exists pg_trgm;

create table users (
	id uuid primary key default gen_random_uuid(),
	phone text unique,
	name text not null,
	city text not null,
	district text not null,
	trades text[] not null default '{}',
	photo text,
	adult boolean not null,
	created_at timestamptz not null default now(),
	deleted_at timestamptz
);

create table sessions (
	token_hash text primary key,
	user_id uuid not null references users(id) on delete cascade,
	expires_at timestamptz not null
);

create table login_codes (
	id uuid primary key default gen_random_uuid(),
	phone text not null,
	code_hash text not null,
	ip_hash text,
	attempts integer not null default 0,
	created_at timestamptz not null,
	used_at timestamptz
);
create index login_codes_phone on login_codes (phone, created_at);
create index login_codes_ip on login_codes (ip_hash, created_at);

create table offers (
	id uuid primary key default gen_random_uuid(),
	author_id uuid not null references users(id),
	type text not null check (type in ('request', 'service')),
	category text not null,
	title text not null,
	description text not null,
	price integer not null check (price > 0),
	price_unit text not null check (price_unit in ('mission', 'hour', 'day', 'month')),
	duration text not null check (duration in ('hours', 'half_day', 'day', 'several_days', 'cdi')),
	city text not null,
	district text not null,
	photo text,
	search_text text not null,
	status text not null default 'open' check (status in ('open', 'filled', 'closed', 'removed')),
	submission_key text not null,
	created_at timestamptz not null,
	expires_at timestamptz not null
);
create unique index offers_submission on offers (author_id, submission_key);
create index offers_place on offers (city, status, created_at);
