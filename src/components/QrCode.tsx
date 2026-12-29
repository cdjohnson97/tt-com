type Props = { size: number; path: string; label: string; className?: string };
export function QrCode({ size, path, label, className = '' }: Props) {
	return <svg className={`qr ${className}`} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges"><path d={path} /></svg>;
}
