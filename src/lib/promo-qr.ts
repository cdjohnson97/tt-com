/** Ce que contient le QR code d'un client. Court, donc facile à lire même avec un appareil photo modeste. */
export const promoQrText = (code: string) => `TT:${code}`;
/** Le code lu, ou null si ce QR code ne vient pas de TT.com. */
export const readPromoQr = (text: string) => /^TT:([A-Z2-9]{6})$/.exec(text.trim())?.[1] ?? null;
