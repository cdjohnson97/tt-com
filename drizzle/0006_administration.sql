-- Listes modifiables, signalements, suspension et double vérification de l'administration.
create table cities (
	name text primary key,
	position smallint not null,
	active boolean not null default true
);
create table districts (
	city text not null references cities (name) on delete cascade,
	name text not null,
	position smallint not null,
	primary key (city, name)
);
create table categories (
	slug text primary key,
	label text not null,
	-- Nom court, pour les petites cases de l'accueil.
	short text,
	kind text not null check (kind in ('service', 'job', 'business')),
	icon text not null,
	-- Mots que les gens tapent pour trouver cette catégorie.
	words text not null default '',
	position smallint not null,
	active boolean not null default true
);
insert into cities (name, position) values
	('Brazzaville', 1),
	('Pointe-Noire', 2),
	('Dolisie', 3),
	('Nkayi', 4),
	('Ouesso', 5),
	('Owando', 6),
	('Oyo', 7),
	('Impfondo', 8),
	('Madingou', 9),
	('Sibiti', 10),
	('Mossendjo', 11),
	('Gamboma', 12),
	('Djambala', 13),
	('Kinkala', 14),
	('Ewo', 15);
insert into districts (city, name, position) values
	('Brazzaville', 'Makélékélé', 1),
	('Brazzaville', 'Bacongo', 2),
	('Brazzaville', 'Poto-Poto', 3),
	('Brazzaville', 'Moungali', 4),
	('Brazzaville', 'Ouenzé', 5),
	('Brazzaville', 'Talangaï', 6),
	('Brazzaville', 'Mfilou', 7),
	('Brazzaville', 'Madibou', 8),
	('Brazzaville', 'Djiri', 9),
	('Pointe-Noire', 'Lumumba', 1),
	('Pointe-Noire', 'Mvoumvou', 2),
	('Pointe-Noire', 'Tié-Tié', 3),
	('Pointe-Noire', 'Loandjili', 4),
	('Pointe-Noire', 'Mongo-Mpoukou', 5),
	('Pointe-Noire', 'Ngoyo', 6);
insert into categories (slug, label, short, kind, icon, words, position) values
	('menage', 'Ménage', null, 'service', 'cleaning_services', '', 1),
	('plomberie', 'Plomberie', null, 'service', 'plumbing', '', 2),
	('coiffure', 'Coiffure', null, 'service', 'content_cut', '', 3),
	('telephone', 'Réparation de téléphone', 'Téléphone', 'service', 'mobile', '', 4),
	('electricite', 'Électricité', null, 'service', 'bolt', '', 5),
	('soutien', 'Soutien scolaire', 'Soutien', 'service', 'menu_book', '', 6),
	('transport', 'Transport', null, 'service', 'local_shipping', '', 7),
	('couture', 'Couture', null, 'service', 'checkroom', '', 8),
	('demenagement', 'Déménagement', null, 'service', 'package_2', '', 9),
	('autre-service', 'Autre service', null, 'service', 'more_horiz', '', 1000),
	('vente', 'Vente', null, 'job', 'storefront', '', 11),
	('restauration', 'Restauration', null, 'job', 'restaurant', '', 12),
	('bureau', 'Bureau', null, 'job', 'work', '', 13),
	('batiment', 'Bâtiment', null, 'job', 'construction', '', 14),
	('securite', 'Sécurité', null, 'job', 'shield', '', 15),
	('sante', 'Santé', null, 'job', 'medical_services', '', 16),
	('autre-emploi', 'Autre emploi', null, 'job', 'more_horiz', '', 1000),
	('salon', 'Salon de coiffure', null, 'business', 'content_cut', 'coiffeur coiffeuse tresses barbier beaute', 1),
	('hotel', 'Hôtel et auberge', null, 'business', 'home', 'dormir chambre nuit hebergement logement sejour', 2),
	('restaurant', 'Restaurant', null, 'business', 'restaurant', 'manger repas cuisine plat bar boire', 3),
	('pharmacie', 'Pharmacie', null, 'business', 'medical_services', 'medicament ordonnance sante', 4),
	('magasin', 'Magasin', null, 'business', 'storefront', 'boutique acheter courses supermarche alimentation', 5),
	('garage', 'Garage', null, 'business', 'construction', 'mecanicien voiture moto pneu vidange', 6),
	('ecole', 'École de formation', null, 'business', 'menu_book', 'cours apprendre formation centre', 7),
	('autre-commerce', 'Autre commerce', null, 'business', 'more_horiz', 'commerce', 1000);
alter table offers add foreign key (city) references cities (name), add foreign key (category) references categories (slug);
alter table businesses add foreign key (city) references cities (name), add foreign key (category) references categories (slug);
alter table users
	add column totp_secret text,
	add column totp_step integer,
	add column suspended_at timestamptz,
	add column suspended_reason text;
alter table sessions add column admin_verified_at timestamptz;
create table reports (
	id uuid primary key default gen_random_uuid(),
	reporter_id uuid not null references users (id),
	offer_id uuid references offers (id),
	business_id uuid references businesses (id),
	promotion_id uuid references promotions (id),
	conversation_id uuid references conversations (id),
	target_user_id uuid references users (id),
	reason text not null check (reason in ('scam', 'fake', 'content', 'harassment', 'minor', 'other')),
	details text,
	status text not null default 'open' check (status in ('open', 'accepted', 'dismissed')),
	handled_by uuid references users (id),
	handled_at timestamptz,
	created_at timestamptz not null default now(),
	check (num_nonnulls(offer_id, business_id, promotion_id, conversation_id, target_user_id) = 1)
);
create index reports_status on reports (status, created_at);
-- Une personne ne signale qu'une fois la même chose tant que ce n'est pas traité.
create unique index reports_once on reports (reporter_id, coalesce(offer_id, business_id, promotion_id, conversation_id, target_user_id)) where status = 'open';
create index login_codes_date on login_codes (created_at);
