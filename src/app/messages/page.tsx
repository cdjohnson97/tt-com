import type { Metadata } from 'next';
import { ConversationList } from '@/components/ConversationList';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { conversationsOf } from '@/lib/server/chat';
import { getDb } from '@/lib/server/db';
import { getMe } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Messages' };
export default async function Messages() {
	const me = await getMe();
	const items = me ? await conversationsOf(await getDb(), me.id) : [];
	return (
		<><Header title="Messages" narrow />
			<main className="page tight wrap narrow">
				{items.length > 0 ? <ConversationList items={items} /> : me
					? <><h2>Aucune discussion</h2><p className="soft">Répondez à une offre pour commencer à discuter.</p><Link className="btn primary" href="/recherche">Voir les offres</Link></>
					: <><h2>Connectez-vous pour discuter</h2><p className="soft">Vos échanges restent dans TT.com. Votre numéro n'est jamais montré.</p><Link className="btn primary" href="/connexion?suite=%2Fmessages">Se connecter</Link></>}
			</main></>
	);
}
