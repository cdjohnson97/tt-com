'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Badge } from './Counts';
import { Link } from './Link';

export function NavLinks({ items }: { items: { href: string; label: string; icon?: ReactNode }[] }) {
	const path = usePathname();
	const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));
	return items.map((i) => <Link key={i.href} href={i.href} aria-current={active(i.href) ? 'page' : undefined}>{i.icon}{i.label}{i.href === '/messages' && <Badge of="messages" />}</Link>);
}

/** Les pages de connexion et de détail ont leur propre barre en bas sur téléphone. */
export function BottomNav({ children }: { children: ReactNode }) {
	return /^\/(connexion|inscription|offres\/|messages\/|commerces\/)/.test(usePathname()) ? null : <nav className="bottomnav" aria-label="Navigation principale">{children}</nav>;
}
