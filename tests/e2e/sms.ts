import { readFileSync } from 'node:fs';

/** Dernier code envoyé à ce numéro. */
export function lastCode(phone: string) {
	const lines = readFileSync('test-results/sms.txt', 'utf8').split('\n').filter((l) => l.startsWith(`+242${phone.replace(/\s/g, '')} `));
	return lines.at(-1)!.match(/code est (\d{6})/)![1];
}
