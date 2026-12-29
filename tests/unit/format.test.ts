import { describe, expect, it } from 'vitest';
import { formatPlace, formatPrice, timeAgo } from '../../src/lib/format';
import { normalizePhone } from '../../src/lib/phone';
import { normalizeText } from '../../src/lib/text';

describe('affichage', () => {
	it('sépare les milliers', () => {
		expect(formatPrice(15000)).toBe('15\u00a0000\u00a0FCFA');
		expect(formatPrice(500)).toBe('500\u00a0FCFA');
		expect(formatPrice(1250000)).toBe('1\u00a0250\u00a0000\u00a0FCFA');
	});
	it('associe ville et quartier', () => {
		expect(formatPlace('Brazzaville', 'Bacongo')).toBe('Brazzaville · Bacongo');
	});
	it('dit depuis quand', () => {
		const now = new Date('2026-12-22T14:00:00Z');
		expect(timeAgo(new Date('2026-12-22T13:45:00Z'), now)).toBe('Il y a 15 min');
		expect(timeAgo(new Date('2026-12-22T11:00:00Z'), now)).toBe('Il y a 3 h');
		expect(timeAgo(new Date('2026-12-21T09:00:00Z'), now)).toBe('Hier');
	});
	it('change de jour à minuit au Congo, pas à minuit UTC', () => {
		// Il est 00 h 30 le 22 au Congo ; l'offre date de 22 h 30 le 21.
		expect(timeAgo(new Date('2026-12-21T21:30:00Z'), new Date('2026-12-21T23:30:00Z'))).toBe('Hier');
	});
});

describe('numéro de téléphone', () => {
	it.each(['06 612 45 89', '066124589', '+242 06 612 45 89', '00242066124589', '242066124589'])('accepte %s', (n) => {
		expect(normalizePhone(n)).toBe('+242066124589');
	});
	it.each(['123', '', '07 612 45 89', '+33 6 12 34 56 78', '06612458a', '0661245899'])('refuse « %s »', (n) => {
		expect(normalizePhone(n)).toBeNull();
	});
});

it('ignore accents, majuscules et ponctuation', () => {
	expect(normalizeText('  Ménage & Électricité, Tié-Tié ')).toBe('menage electricite tie tie');
});
