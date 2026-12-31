// Servidor local sense dependències: fitxers estàtics + memòria cau de rajoles.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { exec } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { manifest } from './tools/manifest.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url)), PORT = Number(process.env.PORT) || 5151;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const PUBLIC = ['src/', 'node_modules/three/', 'index.html', 'app/', 'sw.js'];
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
// Fitxers del programa que l'iPad desa per funcionar sense connexió; la versió canvia si en canvia algun.
const SHELL = ['index.html', 'app/manifest.webmanifest', 'app/icon-180.png', 'app/icon-512.png', 'node_modules/three/build/three.module.js', 'node_modules/three/build/three.core.js', 'node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', 'node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js'];
async function appInfo() {
  const src = (await fs.readdir(path.join(ROOT, 'src'), { recursive: true })).filter(f => /\.(js|css)$/.test(f)).map(f => `src/${f.split(path.sep).join('/')}`).sort(), files = [...SHELL, ...src], h = createHash('sha256');
  for (const f of files) h.update(f).update(await fs.readFile(path.join(ROOT, f)));
  const pack = await fs.readFile(path.join(ROOT, 'data/pack/pack.json'), 'utf8').then(JSON.parse).catch(() => null);
  return JSON.stringify({ version: h.digest('hex').slice(0, 12), files: files.map(f => '/' + f), pack: pack && { id: pack.id, size: pack.size } });
}
const server = http.createServer(async (req, res) => {
  const send = (code, body = '', type = 'text/plain', cache = 'no-cache') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': cache }); res.end(body); };
  try {
    if (req.method !== 'GET') return send(405);
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html';
    if (p === 'tiles/manifest.json') return send(200, JSON.stringify(await manifest(ROOT)), MIME['.json']);
    if (p === 'app.json') return send(200, await appInfo(), MIME['.json'], 'no-store');
    const k = p.match(/^pack\/(pack\.json|[0-9a-f]{20}\.(?:bin|idx))$/); if (k) return send(200, await fs.readFile(path.join(ROOT, 'data/pack', k[1])), MIME[path.extname(k[1])] || 'application/octet-stream', 'no-store');
    const m = p.match(/^tiles\/(dem|img|bld)\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.(png|jpg|bin)$/);
    if (m) {
      const [, kind, z, x, y, ext] = m, file = path.join(ROOT, 'data', kind, z, x, `${y}.${ext}`);
      let b = await fs.readFile(file).catch(() => null);
      if (!b && kind === 'img' && +z >= 14 && +z <= 19) b = await streamTile(+z, +x, +y, file).catch(() => null);
      return b?.length ? send(200, b, MIME['.' + ext] || 'application/octet-stream', 'public, max-age=604800') : send(404);
    }
    const q = p.match(/^rally\/((?:mussara\/)?(?:stage\.json|h\/-?\d{1,5}_-?\d{1,5}\.bin))$/); if (q) return send(200, await fs.readFile(path.join(ROOT, 'data/rally', q[1])), MIME[path.extname(q[1])] || 'application/octet-stream');
    p = path.posix.normalize(p);
    if (!PUBLIC.some(a => p === a || (a.endsWith('/') && p.startsWith(a)))) return send(404);
    return send(200, await fs.readFile(path.join(ROOT, p)), MIME[path.extname(p)] || 'application/octet-stream');
  } catch (e) { send(e.code === 'ENOENT' ? 404 : 500); }
});
let port = PORT;
const openPage = () => { if (process.argv.includes('--open')) exec(`open "http://localhost:${port}/"`); };
server.on('error', async e => {
  if (e.code !== 'EADDRINUSE') { console.error(e.message); process.exit(1); }
  // Port ocupat: si ja hi ha el simulador, s'aprofita; si és un altre programa, es prova el port següent.
  const page = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(3000) }).then(r => r.text()).catch(() => '');
  if (page.includes('<title>Simulador de vol · Catalunya i Balears</title>')) {
    console.log(`\n  El simulador ja estava engegat: http://localhost:${port}/\n  Ja pots tancar aquesta finestra.\n`);
    return openPage();
  }
  if (port >= PORT + 10) { console.error(`Els ports ${PORT}-${port} estan ocupats.`); process.exit(1); }
  server.listen(++port, '127.0.0.1');
});
server.on('listening', () => {
  console.log(`\n  Simulador de vol · Catalunya i Balears\n  http://localhost:${port}/\n  (Ctrl+C per aturar)\n`);
  openPage();
});
server.listen(port, '127.0.0.1');
