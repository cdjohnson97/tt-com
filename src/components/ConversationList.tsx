import { timeAgo } from '@/lib/format';
import type { ConversationSummary } from '@/lib/server/chat';
import { Link } from './Link';
import { Avatar } from './Person';
export const ConversationList = ({ items, current }: { items: ConversationSummary[]; current?: string }) => (
	<ul className="menu talks">
		{items.map((c) => (
			<li key={c.id}>
				<Link href={`/messages/${c.id}`} aria-current={c.id === current ? 'page' : undefined}>
					<Avatar name={c.name} photo={c.photo} size={44} />
					<span className="talk-text">
						<span className="between"><b>{c.name}</b><span className="small soft">{timeAgo(c.lastMessageAt)}</span></span>
						<span className="small soft cut">{c.title}</span>
						<span className="between"><span className={`cut${c.unread ? ' strong' : ''}`}>{c.preview}</span>{c.unread > 0 && c.id !== current && <span className="badge">{c.unread > 9 ? '9+' : c.unread}<span className="sr"> non lus</span></span>}</span>
					</span>
				</Link>
			</li>
		))}
	</ul>
);
