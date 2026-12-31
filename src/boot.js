// Arrencada: a l'ordinador engega el simulador directament; a l'iPad, abans comprova si hi ha els mapes descarregats.
import { APP } from './device.js';
if (APP) await (await import('./install.js')).ready();
await import('./main.js');
