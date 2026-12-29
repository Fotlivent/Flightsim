// Baixa les dades obertes de relleu i imatge a data/. Es pot interrompre i reprendre.
//   relleu:   AWS Terrain Tiles (terrarium)  z5..11 + z12 on hi ha muntanya
//   satèl·lit: Sentinel-2 cloudless 2016 (EOX, CC BY 4.0)  z5..13
// El detall z14+ (PNOA © IGN) el demana server.mjs en vol i el desa a data/img.
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const WIDE = [-4.5, 35.8, 9.0, 46.2];     // horitzó llunyà, z<=8
const MID = [-1.2, 37.6, 5.6, 43.9];      // z9..10
const CORE = [-0.15, 38.55, 4.45, 42.95]; // Catalunya + Balears, z11+
const lon2x = (l, z) => Math.floor((l + 180) / 360 * 2 ** z);
const lat2y = (l, z) => Math.floor((1 - Math.asinh(Math.tan(l * Math.PI / 180)) / Math.PI) / 2 * 2 ** z);
const box = z => (z <= 8 ? WIDE : z <= 10 ? MID : CORE);
function* tiles(z) {
  const [w, s, e, n] = box(z);
  for (let y = lat2y(n, z); y <= lat2y(s, z); y++) for (let x = lon2x(w, z); x <= lon2x(e, z); x++) yield [z, x, y];
}
const demUrl = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const imgUrl = (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/GoogleMapsCompatible/${z}/${y}/${x}.jpg`;
let bytes = 0, done = 0, failed = 0;

async function get(url, file) {
  if (existsSync(file)) { done++; return fs.readFile(file); }
  for (let k = 0; k < 4; k++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (r.status === 404) break;
      if (!r.ok) throw new Error(r.status);
      const b = Buffer.from(await r.arrayBuffer());
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file + '.part', b);
      await fs.rename(file + '.part', file);
      bytes += b.length; done++;
      return b;
    } catch { await new Promise(r => setTimeout(r, 500 * 2 ** k)); }
  }
  failed++;
  return null;
}
async function pool(list, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) await fn(list[i++]); }));
}
// Descodificador PNG mínim (8 bits, RGB/RGBA, sense entrellaçat): n'hi ha prou per a terrarium.
export function decodeTerrarium(buf) {
  let p = 8, w = 0, h = 0, ch = 3; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = d[9] === 6 ? 4 : 3; }
    if (type === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), st = w * ch, out = new Float32Array(w * h);
  let prev = new Uint8Array(st), cur = new Uint8Array(st);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (st + 1)];
    for (let i = 0; i < st; i++) {
      const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v = raw[y * (st + 1) + 1 + i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v;
    }
    for (let x = 0; x < w; x++) out[y * w + x] = cur[x * ch] * 256 + cur[x * ch + 1] + cur[x * ch + 2] / 256 - 32768;
    [prev, cur] = [cur, prev];
  }
  return out;
}

const land = new Set(), hilly = new Set();
const timer = setInterval(() => process.stdout.write(`\r${done} rajoles · ${(bytes / 1e6).toFixed(0)} MB · ${failed} errors   `), 1000);
const demList = []; for (let z = 5; z <= 11; z++) demList.push(...tiles(z));
await pool(demList, 24, async ([z, x, y]) => {
  const b = await get(demUrl(z, x, y), path.join(ROOT, 'dem', `${z}/${x}/${y}.png`));
  if (z !== 11 || !b) return;
  const h = decodeTerrarium(b);
  for (let qy = 0; qy < 2; qy++) for (let qx = 0; qx < 2; qx++) {
    let lo = 1e9, hi = -1e9;
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const v = h[(qy * 128 + j) * 256 + qx * 128 + i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    const k = `${x * 2 + qx}/${y * 2 + qy}`;
    if (hi > 0.5) land.add(k);
    if (hi - Math.max(lo, 0) > 330) hilly.add(k);
  }
});
await pool([...hilly].map(k => k.split('/').map(Number)), 24, ([x, y]) => get(demUrl(12, x, y), path.join(ROOT, 'dem', `12/${x}/${y}.png`)));
const imgList = [];
for (let z = 5; z <= 13; z++) for (const t of tiles(z)) {
  if (z >= 12) { const s = z - 12; if (!land.has(`${t[1] >> s}/${t[2] >> s}`)) continue; }
  imgList.push(t);
}
await pool(imgList, 16, ([z, x, y]) => get(imgUrl(z, x, y), path.join(ROOT, 'img', `${z}/${x}/${y}.jpg`)));
clearInterval(timer);
console.log(`\nFet: ${done} rajoles, ${(bytes / 1e6).toFixed(0)} MB nous, ${failed} errors.`);
if (failed) process.exitCode = 1;
