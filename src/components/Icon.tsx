import { ICONS } from '@/lib/icons';
export function Icon({ name, size = 20 }: { name: string; size?: number }) {
	return <svg width={size} height={size} viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d={ICONS[name]} /></svg>;
}
