import { sql } from 'drizzle-orm';
import { getDb } from '@/lib/server/db';
/** L'hébergeur appelle cette adresse pour savoir si l'application et la base répondent. */
export const dynamic = 'force-dynamic';
export async function GET() {
	try {
		await (await getDb()).execute(sql`select 1`);
		return new Response('ok');
	} catch {
		return new Response('base indisponible', { status: 503 });
	}
}
