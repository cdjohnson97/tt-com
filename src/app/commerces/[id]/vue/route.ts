import { randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { congoDate } from '@/lib/format';
import { hash } from '@/lib/server/auth';
import { countVisit } from '@/lib/server/businesses';
import { getDb } from '@/lib/server/db';
import { allow } from '@/lib/server/limits';
import { clientIp, cookie, getMe, isId } from '@/lib/server/session';
/** Compte une visite. L'empreinte change chaque jour : elle ne permet pas de suivre quelqu'un. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	if (!isId(id) || !['same-origin', null].includes(request.headers.get('sec-fetch-site'))) return new Response(null, { status: 400 });
	const jar = await cookies(), db = await getDb(), me = await getMe(), ip = await clientIp();
	if (ip && !(await allow(db, `vue:${hash('ip', ip)}`, 500, 86_400_000))) return new Response(null, { status: 429 });
	let visitor = me?.id ?? jar.get('visiteur')?.value;
	if (!visitor) jar.set('visiteur', (visitor = randomUUID()), cookie(86_400));
	await countVisit(db, id, hash('visite', `${congoDate(new Date())}:${visitor}`), me?.id);
	return new Response(null, { status: 204 });
}
