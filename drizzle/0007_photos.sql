-- Photos gardées dans la base, pour un hébergeur sans disque durable (PHOTOS_EN_BASE=1).
create table photos (
	name text primary key,
	data bytea not null,
	created_at timestamptz not null default now()
);
