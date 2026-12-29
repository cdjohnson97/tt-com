import { encode } from 'uqr';
/** Dessin d'un QR code : la taille du carré et le tracé de ses cases noires. */
export function drawQr(text: string, ecc: 'L' | 'Q' = 'L', border = 2) {
	const { data, size } = encode(text, { border, ecc });
	return { size, path: data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('') };
}
