// Ajunta les rajoles de data/ en paquets grans a data/pack/ perquè l'iPad se'ls pugui descarregar.
// Copiar 100.000 fitxers solts d'un a un seria lentíssim; en paquets de 16-32 MB va a la velocitat de la wifi.
// Es pot repetir sempre que hi hagi mapes nous: el nom de cada paquet surt del seu contingut i l'iPad només baixa els que canvien.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { manifest } from './manifest.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), DATA = path.join(ROOT, 'data'), OUT = path.join(DATA, 'pack');
const KINDS = ['dem', 'img', 'bld'], MAX = 32 << 20, MIN = 16 << 20;
await fs.mkdir(OUT, { recursive: true });
const packs = [], rec = [], files = {}; let bufs = [], size = 0;
async function flush() {
  if (!size) return; const b = Buffer.concat(bufs, size), hash = createHash('sha256').update(b).digest('hex'), f = `${hash.slice(0, 20)}.bin`, to = path.join(OUT, f);
  if ((await fs.stat(to).catch(() => null))?.size !== b.length) { await fs.writeFile(to + '.part', b); await fs.rename(to + '.part', to); }
  packs.push({ f, size: b.length, hash }); bufs = []; size = 0; process.stdout.write(`\r${packs.length} paquets`);
}
// torna [paquet, inici, llargada]
async function add(b, cut) { if (size && (size + b.length > MAX || (cut && size > MIN))) await flush(); const at = [packs.length, size, b.length]; if (b.length) { bufs.push(b); size += b.length; } return at; }
const nums = async d => (await fs.readdir(d).catch(() => [])).filter(n => /^\d+(\.(png|jpg|bin))?$/.test(n)).sort((a, b) => parseInt(a) - parseInt(b));
for (const [ki, kind] of KINDS.entries()) for (const z of await nums(path.join(DATA, kind))) {
  for (const x of await nums(path.join(DATA, kind, z))) {
    const dir = path.join(DATA, kind, z, x), list = await nums(dir);
    for (let i = 0; i < list.length; i += 64) {
      const part = list.slice(i, i + 64), B = await Promise.all(part.map(f => fs.readFile(path.join(dir, f))));
      // el tall depèn de la rajola i no del que hi ha abans: afegir-ne de noves només refà els paquets de la vora
      for (const [j, f] of part.entries()) { const y = parseInt(f); rec.push([(ki * 32 + +z) * 2 ** 40 + +x * 2 ** 20 + y, ...await add(B[j], (+x * 31 + y * 17) % 97 === 0)]); }
    }
  }
  await flush();
}
const walk = async (d, rel) => { for (const e of (await fs.readdir(d, { withFileTypes: true }).catch(() => [])).sort((a, b) => a.name < b.name ? -1 : 1)) { const p = path.join(d, e.name), r = `${rel}/${e.name}`; if (e.isDirectory()) await walk(p, r); else if (/^\/rally\/((mussara\/)?(stage\.json|h\/-?\d{1,5}_-?\d{1,5}\.bin))$/.test(r)) files[r] = await add(await fs.readFile(p)); } };
await walk(path.join(DATA, 'rally'), '/rally');
files['/tiles/manifest.json'] = await add(Buffer.from(JSON.stringify({ ...await manifest(ROOT), offline: true }))); await flush();
// índex binari ordenat: nombre de rajoles (u32 + farciment), claus f64, inicis u32, llargades u32, paquets u16
rec.sort((a, b) => a[0] - b[0]); const n = rec.length, ix = new ArrayBuffer(8 + n * 18), K = new Float64Array(ix, 8, n), O = new Uint32Array(ix, 8 + n * 8, n), L = new Uint32Array(ix, 8 + n * 12, n), P = new Uint16Array(ix, 8 + n * 16, n);
new Uint32Array(ix, 0, 1)[0] = n; rec.forEach((r, i) => { K[i] = r[0]; P[i] = r[1]; O[i] = r[2]; L[i] = r[3]; });
const ib = Buffer.from(ix), ih = createHash('sha256').update(ib).digest('hex'), index = { f: `${ih.slice(0, 20)}.idx`, size: ib.length, hash: ih }; await fs.writeFile(path.join(OUT, index.f), ib);
await fs.writeFile(path.join(OUT, 'pack.json'), JSON.stringify({ id: ih.slice(0, 12), size: packs.reduce((s, p) => s + p.size, ib.length), tiles: n, index, packs, files }));
const keep = new Set(['pack.json', index.f, ...packs.map(p => p.f)]); for (const f of await fs.readdir(OUT)) if (!keep.has(f) && /^[0-9a-f]{20}\.(bin|idx)(\.part)?$/.test(f)) await fs.rm(path.join(OUT, f));
console.log(`\r${packs.length} paquets, ${n} rajoles, ${(packs.reduce((s, p) => s + p.size, 0) / 1e9).toFixed(2)} GB a data/pack/`);
