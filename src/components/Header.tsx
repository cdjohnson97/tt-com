import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { Bell } from './Bell';
import { Brand } from './Brand';
import { Link } from './Link';
import { Theme } from './Theme';

type Props = { title?: string; back?: string; narrow?: boolean; children?: ReactNode };
export function Header({ title, back, narrow, children }: Props) {
	return (
		<header className={`head${narrow ? ' narrow' : ''}${title ? '' : ' home'}`}>
			<div className="row">
				{back ? <Link className="back" href={back} aria-label="Retour"><Icon name="arrow_back" /></Link> : <Brand />}
				{title && <h1>{title}</h1>}
			</div>
			{children}
			{!title && <div className="head-end"><Theme /><Bell /></div>}
		</header>
	);
}
