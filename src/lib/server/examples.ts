import { trialSite } from './trial';
import { eq, inArray } from 'drizzle-orm';
import { congoDate } from '../format';
import { toSlots } from '../hours';
import { normalizeText } from '../text';
import type { Db } from './db';
import { businessCategory, categoryBySlug } from './lists';
import { businesses, businessHours, businessPrices, offers, partnerships, promotions, users } from './db/schema';

/** Seulement avec le serveur de développement ou sur un site d'essai, jamais sur le site public. */
export const examplesOn = () => (process.env.NODE_ENV === 'development' || trialSite()) && process.env.TT_EXAMPLES !== '0';

const PEOPLE = [
	['Patrick Ngoma', 'Brazzaville', 'Moungali', ['electricite', 'telephone']],
	['Chancelvie Bakala', 'Brazzaville', 'Bacongo', ['menage']],
	['Grace Moukoko', 'Brazzaville', 'Bacongo', ['coiffure', 'soutien']],
	['Établissements Mavoungou', 'Pointe-Noire', 'Tié-Tié', ['vente']],
	['Jean-Luc Mbemba', 'Pointe-Noire', 'Loandjili', ['plomberie', 'transport']]
] as const;

type Row = [person: number, type: 'request' | 'service', category: string, title: string, description: string, price: number, unit: 'mission' | 'hour' | 'day' | 'month', duration: 'hours' | 'half_day' | 'day' | 'several_days' | 'cdi', minutesAgo: number];
const OFFERS: Row[] = [
	[0, 'request', 'electricite', 'Réparer une prise et vérifier le disjoncteur', 'Deux prises murales à remplacer dans un appartement près du marché. Le matériel de base est déjà sur place.', 15000, 'mission', 'hours', 15],
	[1, 'request', 'menage', 'Ménage appartement 3 pièces', 'Ménage complet samedi matin : sols, cuisine et salle de bain. Produits fournis.', 6000, 'mission', 'hours', 42],
	[2, 'service', 'coiffure', 'Tresses et nattes à domicile', 'Je me déplace à Bacongo et dans les quartiers voisins. Mèches non comprises.', 3500, 'mission', 'half_day', 120],
	[0, 'service', 'telephone', 'Réparation d’écran de téléphone', 'Changement d’écran et de batterie. Je vous donne le prix exact selon le modèle.', 12000, 'mission', 'hours', 200],
	[2, 'service', 'soutien', 'Cours de maths, collège et lycée', 'Préparation au BEPC et au bac, seul ou en petit groupe.', 2500, 'hour', 'hours', 420],
	[1, 'request', 'demenagement', 'Deux personnes pour un déménagement', 'Déménagement d’un studio, de Bacongo à Moungali. Le véhicule est déjà prévu.', 10000, 'day', 'day', 1500],
	[0, 'request', 'restauration', 'Serveur ou serveuse en restaurant', 'Service du midi et du soir, un jour de repos par semaine. Débutants acceptés.', 90000, 'month', 'cdi', 1700],
	[3, 'request', 'vente', 'Vendeur ou vendeuse en boutique', 'Accueil des clients, caisse et mise en rayon. Temps plein.', 110000, 'month', 'cdi', 1300],
	[4, 'service', 'plomberie', 'Plombier : fuites, robinets, sanitaires', 'Je me déplace dans tout Pointe-Noire, aussi le week-end.', 8000, 'mission', 'hours', 90],
	[4, 'service', 'transport', 'Transport de meubles en camionnette', 'Camionnette avec chauffeur, aide au chargement possible.', 20000, 'mission', 'half_day', 600]
];

/** Remet les exemples à neuf à chaque démarrage du serveur de développement. */
export async function addExamples(db: Db, now = new Date()) {
	await db.transaction(async (tx) => {
		const old = await tx.select({ id: offers.id, key: offers.submissionKey }).from(offers).where(eq(offers.example, true));
		if (old.length) {
			// Déjà là : on rajeunit seulement les dates, pour garder les discussions des essais.
			for (const o of old) {
				const createdAt = new Date(now.getTime() - (OFFERS[Number(o.key.split('-')[1])]?.[8] ?? 0) * 60_000);
				await tx.update(offers).set({ createdAt, expiresAt: new Date(createdAt.getTime() + 30 * 86_400_000) }).where(eq(offers.id, o.id));
			}
			return;
		}
		const people = await tx
			.insert(users)
			.values(PEOPLE.map(([name, city, district, trades]) => ({ name, city, district, trades: [...trades], adult: true, example: true })))
			.returning({ id: users.id, name: users.name });
		await tx.insert(offers).values(
			OFFERS.map(([who, type, category, title, description, price, priceUnit, duration, minutes], i) => {
				const [name, city, district] = PEOPLE[who];
				const createdAt = new Date(now.getTime() - minutes * 60_000);
				return {
					authorId: people.find((p) => p.name === name)!.id, type, category, title, description, price, priceUnit, duration, city, district,
					searchText: normalizeText(`${title} ${categoryBySlug(category)?.label} ${description} ${duration === 'cdi' ? 'emploi cdi' : ''}`),
					submissionKey: `exemple-${i}`, example: true, createdAt, expiresAt: new Date(createdAt.getTime() + 30 * 86_400_000)
				};
			})
		);
	});
}

type Shop = [owner: number, category: string, name: string, landmark: string, description: string, closes: string, prices: [string, number][], promo: [service: string, normal: number, tt: number, conditions: string] | null];
const SHOPS: Shop[] = [
	[2, 'salon', 'Salon Belle Allure', 'En face du marché Total', 'Tresses, coupes et soins pour femmes, hommes et enfants. Avec ou sans rendez-vous.', '19:00', [['Coupe homme', 2000], ['Tresses simples', 5000], ['Soin complet', 8000]], ['Tresses simples', 5000, 3500, 'Du mardi au jeudi. Mèches non comprises.']],
	[0, 'hotel', 'Auberge du Plateau', 'Derrière la station-service', 'Chambres propres et calmes, ventilées ou climatisées. Parking gardé.', '00:00', [['Chambre ventilée, une nuit', 12000], ['Chambre climatisée, une nuit', 20000]], ['Chambre climatisée, une nuit', 20000, 15000, 'Du dimanche au jeudi, petit déjeuner compris.']],
	[1, 'restaurant', 'Chez Maman Bakala', 'À côté de l’école', 'Cuisine congolaise du midi : saka-saka, poisson braisé et poulet.', '16:00', [['Plat du jour', 2500], ['Poisson braisé', 4500]], null],
	[3, 'magasin', 'Établissements Mavoungou', 'Rond-point Tié-Tié', 'Alimentation, boissons et produits de maison. Livraison dans le quartier.', '20:00', [['Sac de riz 25 kg', 16500]], ['Sac de riz 25 kg', 16500, 14900, 'Un sac par personne.']]
];
/** Commerces d'exemple. Les trois qui ont une promo sont partenaires. */
export async function addExampleShops(db: Db, now = new Date()) {
	await db.transaction(async (tx) => {
		const old = tx.select({ id: businesses.id }).from(businesses).where(eq(businesses.example, true));
		if ((await old).length) {
			await tx.update(partnerships).set({ startsOn: congoDate(now), endsOn: congoDate(new Date(now.getTime() + 60 * 86_400_000)) }).where(inArray(partnerships.businessId, old));
			await tx.update(promotions).set({ createdAt: now, endsAt: new Date(now.getTime() + 45 * 86_400_000) }).where(inArray(promotions.businessId, old));
			return;
		}
		const people = await tx.select({ id: users.id, name: users.name }).from(users).where(eq(users.example, true));
		for (const [who, category, name, landmark, description, closes, prices, promo] of SHOPS) {
			const [person, city, district] = PEOPLE[who];
			const ownerId = people.find((p) => p.name === person)?.id;
			if (!ownerId) continue;
			const kind = businessCategory(category)!;
			const [{ id }] = await tx.insert(businesses).values({ ownerId, name, category, city, district, landmark, description, searchText: normalizeText([name, kind.label, kind.words, description, ...prices.map((p) => p[0])].join(' ')), status: 'approved', reviewedAt: now, example: true, createdAt: now, updatedAt: now }).returning({ id: businesses.id });
			await tx.insert(businessPrices).values(prices.map(([service, price], position) => ({ businessId: id, service, price, position })));
			await tx.insert(businessHours).values(toSlots(Array.from({ length: 7 }, (_, d) => (d === 6 && category !== 'hotel' ? null : { opens: category === 'hotel' ? '00:00' : '08:00', closes }))).map((x) => ({ ...x, businessId: id })));
			if (!promo) continue;
			const [service, normalPrice, ttPrice, conditions] = promo;
			await tx.insert(partnerships).values({ businessId: id, startsOn: congoDate(now), endsOn: congoDate(new Date(now.getTime() + 60 * 86_400_000)), amount: 0, activatedBy: ownerId });
			await tx.insert(promotions).values({ businessId: id, service, normalPrice, ttPrice, conditions, createdAt: now, endsAt: new Date(now.getTime() + 45 * 86_400_000) });
		}
	});
}
