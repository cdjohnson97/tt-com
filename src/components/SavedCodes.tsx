'use client';
import { useEffect } from 'react';
export type SavedCode = { code: string; service: string; business: string; price: string; until: string; expires: number; qr: { size: number; path: string } };
/** Garde les codes valables sur le téléphone, pour les montrer sans connexion. Effacés à la déconnexion. */
export function SavedCodes({ codes }: { codes: SavedCode[] }) {
	const data = JSON.stringify(codes);
	useEffect(() => { try { localStorage.setItem('tt-codes', data); } catch { /* stockage plein ou refusé */ } }, [data]);
	return null;
}
