import { getDb } from '@/lib/server/db';
import { readyCodes } from '@/lib/server/promos';
import { getMe } from '@/lib/server/session';
/** Les codes encore valables, pour savoir quand l'un d'eux vient d'être scanné. */
export async function GET() {
	const me = await getMe();
	if (!me) return new Response(null, { status: 401 });
	return new Response(await readyCodes(await getDb(), me.id), { headers: { 'Cache-Control': 'no-store' } });
}
