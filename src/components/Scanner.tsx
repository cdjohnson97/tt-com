'use client';
import { useEffect, useRef, useState } from 'react';

type Reader = (video: HTMLVideoElement) => Promise<string | null>;
type Detector = { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> };

/** Le lecteur chargé seulement sur les téléphones qui n'en ont pas un. */
async function ownReader(): Promise<Reader> {
	const { default: jsQR } = await import('jsqr');
	const canvas = document.createElement('canvas'), draw = canvas.getContext('2d', { willReadFrequently: true })!;
	return async (video) => {
		const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
		const w = (canvas.width = Math.round(video.videoWidth * scale)), h = (canvas.height = Math.round(video.videoHeight * scale));
		draw.drawImage(video, 0, 0, w, h);
		return jsQR(draw.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })?.data ?? null;
	};
}
async function bestReader(): Promise<Reader> {
	const Native = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
	const known = await Native?.getSupportedFormats().catch((): string[] => []);
	if (!Native || !known?.includes('qr_code')) return ownReader();
	const detector = new Native({ formats: ['qr_code'] });
	let spare: Reader | undefined;
	return async (video) => {
		if (spare) return spare(video);
		try {
			return (await detector.detect(video))[0]?.rawValue ?? null;
		} catch {
			spare = await ownReader();
			return null;
		}
	};
}
const whyNot = (e: unknown) => {
	const name = e instanceof DOMException ? e.name : '';
	if (name === 'NotAllowedError') return "L'appareil photo est bloqué. Autorisez-le dans les réglages du navigateur, ou tapez le code.";
	if (name === 'NotFoundError') return "Aucun appareil photo trouvé. Tapez le code du client.";
	return "L'appareil photo ne s'ouvre pas. Réessayez, ou tapez le code du client.";
};

/** Ouvre l'appareil photo et rend le premier QR code lu. L'image ne quitte jamais le téléphone. */
export function Scanner({ onRead, onFail }: { onRead: (text: string) => void; onFail: (reason: string) => void }) {
	const video = useRef<HTMLVideoElement>(null);
	const call = useRef({ onRead, onFail });
	const [ready, setReady] = useState(false);
	useEffect(() => { call.current = { onRead, onFail }; });
	useEffect(() => {
		let over = false, stream: MediaStream | undefined, timer: ReturnType<typeof setTimeout> | undefined;
		const stop = () => { over = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
		(async () => {
			if (!navigator.mediaDevices) throw new Error('Appareil photo indisponible');
			stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 } } });
			if (over) return stop();
			const v = video.current!;
			v.srcObject = stream;
			await v.play();
			const read = await bestReader();
			if (over) return;
			setReady(true);
			const look = async () => {
				const text = v.videoWidth ? await read(v) : null;
				if (over) return;
				if (text) { stop(); return call.current.onRead(text); }
				timer = setTimeout(() => void look().catch(fail), 200);
			};
			await look();
		})().catch(fail);
		function fail(e: unknown) {
			if (over) return;
			stop();
			call.current.onFail(whyNot(e));
		}
		return stop;
	}, []);
	return (
		<div className="stack">
			<div className="scanner"><video ref={video} playsInline muted aria-label="Image de l'appareil photo" /></div>
			<p className="soft" role="status">{ready ? 'Placez le QR code du client dans le cadre.' : "Ouverture de l'appareil photo…"}</p>
		</div>
	);
}
