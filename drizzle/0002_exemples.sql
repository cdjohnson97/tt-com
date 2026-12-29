-- Offres et personnes d'exemple, visibles seulement pendant les essais.
alter table users add column example boolean not null default false;
alter table offers add column example boolean not null default false;
