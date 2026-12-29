import { readPhoto } from '@/lib/server/photos';
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
	const photo = await readPhoto((await params).name);
	if (!photo) return new Response(null, { status: 404 });
	return new Response(new Uint8Array(photo), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' } });
}
