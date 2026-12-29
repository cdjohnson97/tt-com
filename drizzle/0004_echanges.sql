-- Candidatures, messagerie, blocage et notifications.
create table conversations (
	id uuid primary key default gen_random_uuid(),
	-- L'étape 3 ajoutera les commerces comme second sujet possible.
	offer_id uuid references offers (id),
	starter_id uuid not null references users (id),
	owner_id uuid not null references users (id),
	last_message_at timestamptz not null default now(),
	starter_read_at timestamptz,
	owner_read_at timestamptz,
	created_at timestamptz not null default now(),
	constraint conversations_subject check (offer_id is not null),
	unique (offer_id, starter_id),
	check (starter_id <> owner_id)
);
create index conversations_starter on conversations (starter_id, last_message_at);
create index conversations_owner on conversations (owner_id, last_message_at);
create table messages (
	id uuid primary key default gen_random_uuid(),
	conversation_id uuid not null references conversations (id),
	author_id uuid not null references users (id),
	body text not null check (length(body) between 1 and 2000),
	client_key text not null,
	created_at timestamptz not null default now(),
	unique (author_id, client_key)
);
create index messages_conversation on messages (conversation_id, created_at);
create table applications (
	id uuid primary key default gen_random_uuid(),
	offer_id uuid not null references offers (id),
	user_id uuid not null references users (id),
	conversation_id uuid not null unique references conversations (id),
	message text not null,
	status text not null default 'sent' check (status in ('sent', 'chosen', 'rejected', 'withdrawn')),
	created_at timestamptz not null default now(),
	decided_at timestamptz,
	unique (offer_id, user_id)
);
create unique index applications_chosen on applications (offer_id) where status = 'chosen';
create index applications_user on applications (user_id, created_at);
create table blocks (
	blocker_id uuid not null references users (id) on delete cascade,
	blocked_id uuid not null references users (id) on delete cascade,
	created_at timestamptz not null default now(),
	primary key (blocker_id, blocked_id),
	check (blocker_id <> blocked_id)
);
create table notifications (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null references users (id) on delete cascade,
	kind text not null,
	data jsonb not null default '{}',
	read_at timestamptz,
	created_at timestamptz not null default now()
);
create index notifications_user on notifications (user_id, created_at);
-- Un seul rappel par échéance, même si deux serveurs tournent.
create unique index notifications_expiring on notifications ((data ->> 'offerId'), (data ->> 'until')) where kind = 'expiring';
create table push_subscriptions (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null references users (id) on delete cascade,
	session_hash text not null references sessions (token_hash) on delete cascade,
	endpoint text not null unique,
	p256dh text not null,
	auth text not null,
	created_at timestamptz not null default now()
);
