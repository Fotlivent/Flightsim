import { toWorld } from './geo.js';
// Llindars reals (OurAirports, domini públic). Elevacions en peus.
const RAW = [
  ['LEBL', 'Barcelona – El Prat', [['06L', 41.293244, 2.067251, 8, '24R', 41.305735, 2.103751, 10, 60], ['06R', 41.282311, 2.074342, 8, '24L', 41.292218, 2.103282, 8, 60], ['02', 41.287737, 2.08483, 7, '20', 41.309293, 2.094668, 12, 45]], 1],
  ['LEGE', 'Girona – Costa Brava', [['01', 41.894901, 2.75826, 403, '19', 41.915699, 2.76612, 469, 45]], 1],
  ['LERS', 'Reus', [['07', 41.1441, 1.15586, 231, '25', 41.152, 1.18315, 234, 45]], 1],
  ['LEDA', 'Lleida – Alguaire', [['13', 41.735657, 0.524481, 1163, '31', 41.72022, 0.546319, 1168, 60]], 1],
  ['LELL', 'Sabadell', [['13', 41.523346, 2.100731, 485, '31', 41.517643, 2.110748, 445, 30]], 0],
  ['LESU', 'La Seu d’Urgell – Andorra', [['03', 42.336159, 1.406678, 2628, '21', 42.345936, 1.4146, 2628, 28]], 0],
  ['LECD', 'La Cerdanya', [['07', 42.3844985, 1.86016, 3583, '25', 42.3883019, 1.87318, 3586, 23]], 0],
  ['LEAP', 'Empuriabrava', [['17', 42.263787, 3.108244, 6, '35', 42.25685, 3.111036, 6, 21]], 0],
  ['LEPA', 'Palma – Son Sant Joan', [['06L', 39.5471, 2.71073, 15, '24R', 39.5625, 2.74319, 8, 45], ['06R', 39.5413017, 2.73174, 24, '24L', 39.5553017, 2.76153, 8, 45]], 1],
  ['LESB', 'Son Bonet', [['05', 39.5965004, 2.69887, 115, '23', 39.6023, 2.70779, 146, 23]], 0],
  ['LEIB', 'Eivissa', [['06', 38.8669014, 1.35887, 13, '24', 38.8787003, 1.38738, 16, 45]], 1],
  ['LEMH', 'Menorca', [['01', 39.8512573, 4.216322, 278, '19', 39.8721657, 4.220619, 303, 45]], 1],
];
const FT = 0.3048;
export const AIRPORTS = RAW.map(([id, name, rws, big]) => {
  const runways = rws.map(([n1, la1, lo1, e1, n2, la2, lo2, e2, width]) => {
    const [ax, az] = toWorld(lo1, la1), [bx, bz] = toWorld(lo2, la2);
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    return { n1, n2, ax, az, bx, bz, ea: e1 * FT, eb: e2 * FT, len, ux, uz, width, heading: Math.atan2(ux, -uz) };
  });
  const x = runways.reduce((s, r) => s + (r.ax + r.bx) / 2, 0) / runways.length;
  const z = runways.reduce((s, r) => s + (r.az + r.bz) / 2, 0) / runways.length;
  const rad = Math.max(...runways.map(r => Math.max(Math.hypot(r.ax - x, r.az - z), Math.hypot(r.bx - x, r.bz - z)))) + 900;
  return { id, name, runways, big: !!big, x, z, rad, elev: runways[0].ea };
});

const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
// Aplana el terreny al voltant de les pistes. list = aeroports propers al punt.
export function flatten(h, x, z, list) {
  let sw = 0, sh = 0, keep = 1;
  for (const a of list) for (const r of a.runways) {
    const dx = x - r.ax, dz = z - r.az;
    const t = dx * r.ux + dz * r.uz, side = Math.abs(dx * -r.uz + dz * r.ux);
    const over = Math.max(0, -t - 90, t - r.len - 90), lat = Math.max(0, side - r.width / 2 - 70);
    const w = 1 - smooth(Math.hypot(over, lat) / (a.big ? 420 : 260));
    if (w <= 0) continue;
    const k = Math.min(1.1, Math.max(-0.1, t / r.len));
    const w2 = w ** 4 / (1.0001 - w * w);
    sw += w2; sh += w2 * (r.ea + (r.eb - r.ea) * k); keep = Math.min(keep, 1 - w);
  }
  return sw ? h * keep + (sh / sw) * (1 - keep) : h;
}
export const airportsNear = (x, z, r) => AIRPORTS.filter(a => Math.hypot(a.x - x, a.z - z) < a.rad + r);
export const PLACES = [
  ['Barcelona', 2.17, 41.39, 9], ['Girona', 2.82, 41.98, 4], ['Lleida', 0.62, 41.61, 4], ['Tarragona', 1.25, 41.12, 4], ['Reus', 1.106, 41.155, 3], ['Tortosa', 0.52, 40.81, 2.5], ['Manresa', 1.83, 41.725, 3], ['Vic', 2.255, 41.93, 2.5], ['Figueres', 2.96, 42.266, 2.5], ['Olot', 2.49, 42.18, 2], ['Igualada', 1.617, 41.58, 2.5], ['Mataró', 2.445, 41.54, 3.5], ['Sabadell', 2.107, 41.547, 5], ['Vilafranca', 1.697, 41.346, 2.2], ['Sitges', 1.81, 41.237, 2], ['Puigcerdà', 1.928, 42.43, 1.6], ['La Seu d’Urgell', 1.457, 42.358, 1.6], ['Tàrrega', 1.14, 41.647, 2], ['Balaguer', 0.805, 41.79, 2], ['Tremp', 0.895, 42.167, 1.4], ['Vielha', 0.795, 42.702, 1.3], ['Lloret de Mar', 2.845, 41.70, 2.5], ['Roses', 3.178, 42.264, 2], ['Cadaqués', 3.277, 42.289, 1], ['Palamós', 3.13, 41.85, 2], ['Berga', 1.845, 42.10, 1.6], ['Amposta', 0.58, 40.71, 2], ['Andorra la Vella', 1.52, 42.507, 2.5], ['Perpinyà', 2.895, 42.698, 4.5],
  ['Palma', 2.65, 39.575, 6], ['Inca', 2.91, 39.72, 2], ['Manacor', 3.21, 39.57, 2.2], ['Alcúdia', 3.12, 39.85, 2], ['Sóller', 2.715, 39.766, 1.3], ['Maó', 4.265, 39.89, 2.5], ['Ciutadella', 3.837, 40.0, 2.5], ['Eivissa', 1.433, 38.908, 3], ['Sant Antoni', 1.303, 38.98, 2.4], ['Formentera', 1.43, 38.70, 1.5],
].map(([name, lon, lat, r]) => { const [x, z] = toWorld(lon, lat); return { name, x, z, r: r * 1000 }; });
export const PEAKS = [
  ['Montserrat', 1.812, 41.605, 1236], ['Pica d’Estats', 1.398, 42.667, 3143], ['Aneto', 0.657, 42.631, 3404], ['Puigmal', 2.117, 42.383, 2910], ['Canigó', 2.457, 42.519, 2784], ['Pedraforca', 1.703, 42.24, 2506], ['Matagalls', 2.386, 41.808, 1697], ['Mont Caro', 0.343, 40.803, 1441], ['Sant Llorenç del Munt', 2.018, 41.641, 1104], ['Cap de Creus', 3.316, 42.319, 80], ['Illes Medes', 3.224, 42.047, 80], ['Delta de l’Ebre', 0.75, 40.72, 20],
  ['Puig Major', 2.797, 39.807, 1436], ['Cap de Formentor', 3.212, 39.961, 210], ['Monte Toro', 4.113, 39.985, 358], ['Cabrera', 2.94, 39.145, 172], ['Es Vedrà', 1.197, 38.867, 382], ['Sa Dragonera', 2.323, 39.587, 350], ['Tibidabo', 2.119, 41.422, 512],
].map(([name, lon, lat, h]) => { const [x, z] = toWorld(lon, lat); return { name, x, z, h, peak: true }; });
