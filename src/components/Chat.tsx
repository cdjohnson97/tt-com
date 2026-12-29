'use client';
import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { readChat, sendChat } from '@/actions/exchanges';
import { clock, dayLabel } from '@/lib/format';
import { Icon } from './Icon';

export type ChatMessage = { key: string; mine: boolean; body: string; at: number };
type Shown = ChatMessage & { state?: 'sending' | 'failed'; reason?: string };

export function Chat({ id, initial, closed }: { id: string; initial: ChatMessage[]; closed?: string }) {
	const [list, setList] = useState<Shown[]>(initial);
	const [text, setText] = useState('');
	const end = useRef<HTMLDivElement>(null);
	const latest = useRef(initial.at(-1)?.at ?? 0);

	// Le même message peut revenir par l'envoi et par le flux : sa clé évite de l'afficher deux fois.
	const receive = (m: ChatMessage) => setList((old) => {
		const at = old.findIndex((o) => o.key === m.key && o.mine === m.mine);
		return (at < 0 ? [...old, m] : old.map((o, i) => (i === at ? m : o))).sort((a, b) => a.at - b.at);
	});

	useEffect(() => {
		let source: EventSource | undefined, retry: ReturnType<typeof setTimeout> | undefined;
		// Téléphone rangé ou autre onglet : on coupe, pour ne dépenser ni données ni batterie.
		const connect = () => {
			clearTimeout(retry);
			source?.close();
			if (document.visibilityState !== 'visible') return;
			source = new EventSource(`/messages/${id}/flux?depuis=${latest.current || 1}`);
			source.onmessage = (e) => {
				const m = JSON.parse(e.data) as ChatMessage;
				const fresh = m.at > latest.current;
				latest.current = Math.max(latest.current, m.at);
				receive(m);
				if (!m.mine && fresh) void readChat(id).catch(() => {});
			};
			source.onerror = () => { if (source?.readyState === EventSource.CLOSED) retry = setTimeout(connect, 15_000); };
		};
		connect();
		document.addEventListener('visibilitychange', connect);
		return () => { clearTimeout(retry); source?.close(); document.removeEventListener('visibilitychange', connect); };
	}, [id]);
	useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [list.length]);

	async function send(m: Shown) {
		setList((old) => [...old.filter((o) => o.key !== m.key), { ...m, state: 'sending' }]);
		const result = await sendChat(id, m.body, m.key).catch(() => ({ ok: false as const, reason: 'Pas de connexion.' }));
		// Si le flux l'a déjà confirmé, il n'est plus « en envoi » et on n'y touche pas.
		setList((old) => old.map((o) => (o.key === m.key && o.state ? { ...o, state: result.ok ? undefined : 'failed', reason: result.ok ? undefined : result.reason } : o)));
	}
	function submit() {
		const body = text.trim();
		if (!body) return;
		setText('');
		void send({ key: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, mine: true, body, at: Date.now() });
	}
	// Sur ordinateur, Entrée envoie ; au téléphone, elle va à la ligne.
	const onKeyDown = (e: KeyboardEvent) => {
		if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || !matchMedia('(hover: hover)').matches) return;
		e.preventDefault();
		submit();
	};

	return (
		<>
			<ol className="talk" role="log" aria-label="Messages">
				{list.map((m, i) => {
					const day = dayLabel(new Date(m.at));
					return (
						<Fragment key={`${m.mine}${m.key}`}>
							{(i === 0 || dayLabel(new Date(list[i - 1].at)) !== day) && <li className="day" suppressHydrationWarning>{day}</li>}
							<li className={`bubble${m.mine ? ' mine' : ''}${m.state === 'failed' ? ' failed' : ''}`}>
								<p>{m.body}</p>
								{m.state === 'failed'
									? <button className="again" onClick={() => send(m)}><span role="alert">Échec. {m.reason}</span> <u>Réessayer</u></button>
									: <span className="small when" suppressHydrationWarning>{m.state === 'sending' ? 'Envoi…' : `${clock(new Date(m.at))}${m.mine ? ' · Envoyé' : ''}`}</span>}
							</li>
						</Fragment>
					);
				})}
			</ol>
			<div ref={end} className="talk-end" />
			{closed ? <p className="composer soft">{closed}</p> : (
				<form className="composer" onSubmit={(e) => { e.preventDefault(); submit(); }}>
					<textarea aria-label="Votre message" rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} maxLength={2000} placeholder="Écrire un message" />
					<button className="btn primary" aria-label="Envoyer"><Icon name="send" /></button>
				</form>
			)}
		</>
	);
}
