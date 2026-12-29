import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { Link } from './Link';
export const MenuList = ({ items }: { items: { href: string; icon: string; label: string; extra?: ReactNode }[] }) => (
	<ul className="menu">{items.map((i) => <li key={i.href}><Link href={i.href}><Icon name={i.icon} /><span>{i.label}</span>{i.extra}<Icon name="chevron_right" /></Link></li>)}</ul>
);
