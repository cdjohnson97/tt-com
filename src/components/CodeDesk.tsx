'use client';
import { useState, type FormEvent } from 'react';
import { readPromoCode } from '@/actions/businesses';
import { formatPrice } from '@/lib/format';
import { readPromoQr } from '@/lib/promo-qr';
import type { CodeCheck } from '@/lib/server/promos';
import { Field, Problem } from './Field';
import { Scanner } from './Scanner';

/** Le commerce scanne le QR code du client, qui sert aussitôt. S'il tape le code, il voit le prix puis confirme. */
export function CodeDesk() {
	const [code, setCode] = useState('');
	const [found, setFound] = useState<CodeCheck | null>(null);
	const [problem, setProblem] = useState('');
	const [busy, setBusy] = useState(false);
	const [scanning, setScanning] = useState(false);
	async function run(text: string, use: boolean) {
		setBusy(true);
		setProblem('');
		const r = await readPromoCode(text, use).catch(() => ({ ok: false as const, reason: 'Pas de connexion. Vérifiez vos données mobiles, puis réessayez.' }));
		setBusy(false);
		if (r.ok) setFound(r.found);
		else { setProblem(r.reason); setFound(null); }
	}
	const scan = () => { setCode(''); setFound(null); setProblem(''); setScanning(true); };
	const again = () => { setCode(''); setFound(null); setProblem(''); };
	function read(text: string) {
		setScanning(false);
		const seen = readPromoQr(text);
		if (seen) void run(seen, true);
		else setProblem('Ce QR code ne vient pas de TT.com.');
	}
	if (found) return (
		<section className={`card roomy stack ${found.state === 'done' ? 'done' : ''}`} aria-live="polite">
			<span className="chip ok start">{found.state === 'done' ? 'Code accepté' : 'Code valable'}</span>
			<h2>{found.service}</h2>
			<p className="deal"><span className="price">{formatPrice(found.ttPrice)}</span> <s className="soft">{formatPrice(found.normalPrice)}</s></p>
			{found.conditions && <p className="soft">{found.conditions}</p>}
			{found.state === 'valid'
				? <><button className="btn primary full" onClick={() => run(found.code, true)} disabled={busy}>Confirmer et appliquer ce prix</button><button className="btn full" onClick={again}>Annuler</button></>
				: <><p>Le client paie {formatPrice(found.ttPrice)}. Ce code ne peut plus servir.</p><button className="btn primary full" onClick={scan}>Scanner un autre client</button><button className="btn full" onClick={again}>Terminer</button></>}
		</section>
	);
	if (scanning) return <><Scanner onRead={read} onFail={(reason) => { setScanning(false); setProblem(reason); }} /><button className="btn full" onClick={() => setScanning(false)}>Annuler</button></>;
	return (
		<>
			<Problem text={problem} />
			<button className="btn primary full" onClick={scan} disabled={busy}>{busy ? 'Vérification…' : 'Scanner le QR code'}</button>
			<form className="stack" onSubmit={(e: FormEvent) => { e.preventDefault(); void run(code, false); }}>
				<h2>Le scan ne marche pas ?</h2>
				<Field label="Code du client"><input className="code big" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABC234" /></Field>
				<button className="btn full" disabled={busy}>Vérifier le code</button>
			</form>
		</>
	);
}
