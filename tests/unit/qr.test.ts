import jsQR from 'jsqr';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { promoQrText, readPromoQr } from '../../src/lib/promo-qr';
import { drawQr } from '../../src/lib/qr';

describe('QR code des prix réservés', () => {
	it('se relit après avoir été dessiné, même petit', async () => {
		const { size, path } = drawQr(promoQrText('ABC234'), 'Q', 4);
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><rect width="100%" height="100%" fill="#fff"/><path d="${path}"/></svg>`;
		for (const width of [120, 480]) {
			const { data, info } = await sharp(Buffer.from(svg)).resize(width).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
			const text = jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
			expect(readPromoQr(text ?? '')).toBe('ABC234');
		}
	});
	it('refuse un QR code venu d’ailleurs', () => {
		for (const text of ['', 'ABC234', 'https://exemple.com', 'TT:ABC23', 'TT:ABC2345', 'TT:ABC23O1', 'TT:abc234']) expect(readPromoQr(text)).toBeNull();
	});
});
