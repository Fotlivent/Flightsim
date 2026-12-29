// Servidor local sense dependències: fitxers estàtics + memòria cau de rajoles.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)), PORT = Number(process.env.PORT) || 5151;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const PUBLIC = ['src/', 'node_modules/three/', 'index.html'];
const pnoa = (z, x, y) => `https://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix=${z}&TileCol=${x}&TileRow=${y}`;
const inflight = new Map();

function streamTile(z, x, y, file) {
  const key = `${z}/${x}/${y}`;
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    const r = await fetch(pnoa(z, x, y), { signal: AbortSignal.timeout(9000) });
    if (!r.ok) throw new Error('upstream ' + r.status);
    let b = Buffer.from(await r.arrayBuffer());
    // Fora d'Espanya i al mar l'IGN torna rajoles planes o ampliades: no serveixen.
    if (b.length < 3600) b = Buffer.alloc(0);
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.part`;
    await fs.writeFile(tmp, b); await fs.rename(tmp, file);
    return b;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
async function manifest() {
  const out = {};
  for (const [k, z] of [['dem', 11], ['dem', 12], ['img', 12], ['img', 13], ['bld', 13], ['bld', 14], ['bld', 15], ['bld', 16]]) {
    const list = [];
    const dir = path.join(ROOT, 'data', k, String(z));
    for (const x of await fs.readdir(dir).catch(() => [])) for (const f of await fs.readdir(path.join(dir, x))) if (/^\d+\.(png|jpg|bin)$/.test(f)) list.push(`${x}/${parseInt(f)}`);
    out[k + z] = list;
  }
  return JSON.stringify(out);
}
const server = http.createServer(async (req, res) => {
  const send = (code, body = '', type = 'text/plain', cache = 'no-cache') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': cache }); res.end(body); };
  try {
    if (req.method !== 'GET') return send(405);
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html';
    if (p === 'tiles/manifest.json') return send(200, await manifest(), MIME['.json']);
    const m = p.match(/^tiles\/(dem|img|bld)\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.(png|jpg|bin)$/);
    if (m) {
      const [, kind, z, x, y, ext] = m, file = path.join(ROOT, 'data', kind, z, x, `${y}.${ext}`);
      let b = await fs.readFile(file).catch(() => null);
      if (!b && kind === 'img' && +z >= 14 && +z <= 18) b = await streamTile(+z, +x, +y, file).catch(() => null);
      return b?.length ? send(200, b, MIME['.' + ext] || 'application/octet-stream', 'public, max-age=604800') : send(404);
    }
    p = path.posix.normalize(p);
    if (!PUBLIC.some(a => p === a || (a.endsWith('/') && p.startsWith(a)))) return send(404);
    return send(200, await fs.readFile(path.join(ROOT, p)), MIME[path.extname(p)] || 'application/octet-stream');
  } catch (e) { send(e.code === 'ENOENT' ? 404 : 500); }
});
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `El port ${PORT} ja està ocupat. Prova: PORT=5252 npm start` : e.message); process.exit(1); });
server.listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}/`;
  console.log(`\n  P-51D Mustang · Catalunya i Balears\n  ${url}\n  (Ctrl+C per aturar)\n`);
  if (process.argv.includes('--open')) exec(`open "${url}"`);
});
