import { cookies } from 'next/headers';
import { userFromSession } from '@/lib/server/auth';
import { getConversation, messagesSince } from '@/lib/server/chat';
import { getDb } from '@/lib/server/db';
import { live } from '@/lib/server/live';
import { isId } from '@/lib/server/session';

const CHECK = 15_000;
const LIFE = 10 * 60_000;
// Deux messages écrits au même instant peuvent arriver dans le désordre : on relit toujours les dernières secondes.
const OVERLAP = 10_000;

/** Envoie les nouveaux messages d'une discussion dès qu'ils arrivent. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	const token = (await cookies()).get('session')?.value;
	const db = await getDb();
	const me = token ? await userFromSession(db, token) : null;
	if (!me || !isId(id) || !(await getConversation(db, me.id, id))) return new Response(null, { status: 404 });

	const asked = Number(request.headers.get('last-event-id') ?? new URL(request.url).searchParams.get('depuis'));
	let last = Number.isFinite(asked) && asked > 0 ? Math.min(asked, Date.now()) : Date.now();
	const seen = new Set<string>();
	const text = new TextEncoder();
	let stop = () => {};
	const body = new ReadableStream<Uint8Array>({
		start(out) {
			let busy = false, again = false, done = false;
			stop = () => {
				if (done) return;
				done = true;
				live.off(id, pump);
				clearInterval(timer);
				clearTimeout(end);
				try { out.close(); } catch { /* déjà fermé par le navigateur */ }
			};
			const pump = async () => {
				if (busy) { again = true; return; }
				busy = true;
				try {
					do {
						again = false;
						for (const m of await messagesSince(db, id, new Date(last - OVERLAP))) {
							if (done) return;
							if (seen.has(m.id)) continue;
							seen.add(m.id);
							last = Math.max(last, m.createdAt.getTime());
							const data = { key: m.clientKey, mine: m.authorId === me.id, body: m.body, at: m.createdAt.getTime() };
							out.enqueue(text.encode(`id: ${last}\ndata: ${JSON.stringify(data)}\n\n`));
						}
					} while (again && !done);
				} catch {
					stop();
				} finally {
					busy = false;
				}
			};
			const check = async () => {
				// Une déconnexion faite depuis un autre appareil coupe aussi la discussion ouverte.
				if (!(await userFromSession(db, token!).catch(() => null))) return stop();
				if (done) return;
				out.enqueue(text.encode(': toujours là\n\n'));
				await pump();
			};
			const timer = setInterval(() => void check().catch(stop), CHECK);
			const end = setTimeout(stop, LIFE);
			live.on(id, pump);
			request.signal.addEventListener('abort', stop);
			out.enqueue(text.encode('retry: 3000\n\n'));
			void pump();
		},
		cancel: () => stop()
	});
	return new Response(body, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' } });
}
