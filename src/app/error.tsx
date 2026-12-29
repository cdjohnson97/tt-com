'use client';
export default function ErrorPage() {
	return <main className="page tight wrap narrow"><h1>Un problème est survenu</h1><p>Vérifiez votre connexion, puis réessayez.</p><button className="btn primary" onClick={() => location.reload()}>Réessayer</button></main>;
}
