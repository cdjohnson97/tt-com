'use client';
import { useEffect } from 'react';
/** Signale qu'une vraie personne a ouvert la fiche, pour le bilan du commerce. */
export function Seen({ id }: { id: string }) {
	useEffect(() => { void fetch(`/commerces/${id}/vue`, { method: 'POST', keepalive: true }).catch(() => {}); }, [id]);
	return null;
}
