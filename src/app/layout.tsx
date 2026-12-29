import '@fontsource-variable/archivo/wght.css';
import '@fontsource-variable/red-hat-mono/wght.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Bell } from '@/components/Bell';
import { Brand } from '@/components/Brand';
import { InlineScript } from '@/components/InlineScript';
import { Theme } from '@/components/Theme';
import { THEME_START } from '@/lib/theme';
import { Footer } from '@/components/Footer';
import { Counts } from '@/components/Counts';
import { Icon } from '@/components/Icon';
import { Link } from '@/components/Link';
import { BottomNav, NavLinks } from '@/components/NavLinks';
import { ListsProvider } from '@/components/Lists';
import { Place } from '@/components/Place';
import { ServiceWorker } from '@/components/ServiceWorker';
import { Splash } from '@/components/Splash';
import { unreadConversations } from '@/lib/server/chat';
import { getDb } from '@/lib/server/db';
import { publicLists } from '@/lib/server/lists';
import { unreadNotices } from '@/lib/server/notices';
import { getMe } from '@/lib/server/session';
import { trialSite } from '@/lib/server/trial';

export const metadata: Metadata = {
	title: { default: 'TT.com · Services et petits boulots au Congo', template: '%s · TT.com' },
	description: "Trouver du travail ou quelqu'un pour le faire, près de chez soi au Congo.",
	manifest: '/manifest.webmanifest',
	icons: { icon: '/logo.svg', apple: '/icon-apple.png' }
};
export const viewport: Viewport = { themeColor: '#004c9b', viewportFit: 'cover' };

export default async function Layout({ children }: { children: ReactNode }) {
	const me = await getMe();
	const db = await getDb();
	const [messages, avis] = me ? await Promise.all([unreadConversations(db, me.id), unreadNotices(db, me.id)]) : [0, 0];
	return (
		<html lang="fr" suppressHydrationWarning>
			<body><InlineScript html={THEME_START} /><Splash /><Counts initial={{ messages, avis }} signedIn={!!me}>
				<header className="topbar">
					<div className="wrap">
						<Brand />
						<nav aria-label="Menu principal"><NavLinks items={[{ href: '/recherche', label: 'Offres' }, { href: '/commerces', label: 'Commerces' }, { href: '/#comment', label: 'Comment ça marche' }, { href: '/messages', label: 'Messages' }]} /></nav>
						<Place />
						<div className="account"><NavLinks items={[{ href: '/profil', label: me ? 'Mon profil' : 'Se connecter' }]} /></div>
						<Theme />
						{me && <Bell />}
						<Link className="btn primary" href="/publier">Publier<span className="long"> une offre</span></Link>
					</div>
				</header>
				{trialSite() && <p className="trial">Version d'essai : n'y mettez pas de vraies informations.</p>}
				<ListsProvider value={publicLists()}>{children}</ListsProvider>
				<Footer />
				<BottomNav>
					<NavLinks items={[
						{ href: '/', label: 'Accueil', icon: <Icon name="home" size={22} /> },
						{ href: '/recherche', label: 'Recherche', icon: <Icon name="search" size={22} /> },
						{ href: '/publier', label: 'Publier', icon: <span className="plus"><Icon name="add" size={26} /></span> },
						{ href: '/messages', label: 'Messages', icon: <Icon name="chat" size={22} /> },
						{ href: '/profil', label: 'Profil', icon: <Icon name="person" size={22} /> }
					]} />
				</BottomNav>
				<ServiceWorker />
			</Counts></body>
		</html>
	);
}
