-- Code secret à 6 chiffres, appareils connectés et compteurs contre les abus.
alter table users add column pin_hash text;
alter table users add column pin_attempts integer not null default 0;
alter table users add column last_active_at timestamptz not null default now();
alter table sessions add column device text;
alter table sessions add column created_at timestamptz not null default now();
alter table sessions add column last_used_at timestamptz not null default now();
create index sessions_user on sessions (user_id);
alter table login_codes add column channel text not null default 'sms' check (channel in ('whatsapp', 'sms'));
alter table login_codes alter column channel set default 'whatsapp';
create table rate_limits (
	key text not null,
	window_start timestamptz not null,
	count integer not null default 0,
	primary key (key, window_start)
);
