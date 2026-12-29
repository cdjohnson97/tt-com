import type { Page } from '@playwright/test';
/** Remplace l'appareil photo par un film du dessin donné. La lecture du QR code, elle, est bien réelle. */
export const film = (page: Page, qr: { size: number; path: string }) =>
	page.evaluate(({ size, path }) => {
		navigator.mediaDevices.getUserMedia = async () => {
			const canvas = document.createElement('canvas');
			canvas.width = 640; canvas.height = 480;
			const draw = canvas.getContext('2d')!;
			const paint = () => {
				draw.setTransform(1, 0, 0, 1, 0, 0);
				draw.fillStyle = '#8a8f9c'; draw.fillRect(0, 0, 640, 480);
				// Un peu penché, comme un téléphone tenu à la main.
				draw.translate(320, 240); draw.rotate(0.12); draw.scale(300 / size, 300 / size); draw.translate(-size / 2, -size / 2);
				draw.fillStyle = '#fff'; draw.fillRect(0, 0, size, size);
				draw.fillStyle = '#000'; draw.fill(new Path2D(path));
			};
			paint();
			setInterval(paint, 100);
			return canvas.captureStream(10);
		};
	}, qr);
export const noCamera = (page: Page) =>
	page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('non', 'NotAllowedError'); }; });
