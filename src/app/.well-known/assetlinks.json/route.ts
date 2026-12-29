/** Prouve à Android que l'application du Play Store et ce site vont ensemble : elle s'ouvre alors sans barre d'adresse. */
export const dynamic = 'force-dynamic';
export function GET() {
	const { ANDROID_PACKAGE: name, ANDROID_CERT_SHA256: certs } = process.env;
	if (!name || !certs) return new Response(null, { status: 404 });
	return Response.json([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: name, sha256_cert_fingerprints: certs.split(',').map((c) => c.trim()) } }]);
}
