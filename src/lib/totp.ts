import { createHmac } from 'node:crypto';
/** Codes à 6 chiffres des applications d'authentification (RFC 6238) : un nouveau toutes les 30 secondes. */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function toBase32(bytes: Buffer): string {
	const bits = [...bytes].map((b) => b.toString(2).padStart(8, '0')).join('');
	return (bits.match(/.{1,5}/g) ?? []).map((b) => ALPHABET[parseInt(b.padEnd(5, '0'), 2)]).join('');
}
export function fromBase32(text: string): Buffer {
	const bits = [...text.replace(/\s/g, '').toUpperCase()].map((c) => ALPHABET.indexOf(c).toString(2).padStart(5, '0')).join('');
	return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
}
export const stepAt = (now: Date) => Math.floor(now.getTime() / 30_000);
export function totpCode(key: string, step: number): string {
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(step));
	const mac = createHmac('sha1', fromBase32(key)).update(counter).digest();
	return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
