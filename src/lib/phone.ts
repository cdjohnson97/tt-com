/** Numéro congolais (+242 suivi de 9 chiffres) au format international, ou null s'il est invalide. */
export function normalizePhone(raw: string): string | null {
	if (!/^[\d\s+().-]+$/.test(raw)) return null;
	let digits = raw.replace(/\D/g, '');
	if (digits.startsWith('00242')) digits = digits.slice(5);
	else if (digits.startsWith('242') && digits.length === 12) digits = digits.slice(3);
	return /^0[456]\d{7}$/.test(digits) ? `+242${digits}` : null;
}

export function displayPhone(phone: string): string {
	const m = phone.match(/^\+242(\d{2})(\d{3})(\d{2})(\d{2})$/);
	return m ? `+242 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : phone;
}
