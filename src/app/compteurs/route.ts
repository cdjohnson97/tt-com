import { unreadConversations } from '@/lib/server/chat';
import { getDb } from '@/lib/server/db';
import { unreadNotices } from '@/lib/server/notices';
import { getMe } from '@/lib/server/session';
export async function GET() {
	const me = await getMe();
	const db = await getDb();
	const [messages, avis] = me ? await Promise.all([unreadConversations(db, me.id), unreadNotices(db, me.id)]) : [0, 0];
	return Response.json({ messages, avis }, { headers: { 'Cache-Control': 'no-store' } });
}
