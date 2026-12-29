import { EventEmitter } from 'node:events';
/** Réveille les discussions ouvertes sur ce serveur. Avec plusieurs serveurs, la vérification régulière du flux prend le relais. */
const store = globalThis as unknown as { ttLive?: EventEmitter };
export const live = (store.ttLive ??= new EventEmitter().setMaxListeners(0));
