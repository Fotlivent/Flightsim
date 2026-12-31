// Fa que el simulador funcioni sense connexió a l'iPad: serveix el programa des de la memòria cau
// i els mapes des dels paquets que src/install.js ha desat al sistema de fitxers privat del navegador.
let shell = null, maps = null, closedUntil = 0;
const MIME = { png: 'image/png', jpg: 'image/jpeg', json: 'application/json' }, KINDS = { dem: 0, img: 1, bld: 2 };
const none = () => new Response('', { status: 404 });
async function openShell() { const m = await (await caches.open('meta')).match('/versio'); return m ? caches.open('programa-' + await m.text()) : null; }
async function openMaps() {
  try {
    const root = await navigator.storage.getDirectory(), dir = await root.getDirectoryHandle('mapes'), text = async f => (await (await dir.getFileHandle(f)).getFile());
    const info = JSON.parse(await (await text('actual.json')).text()), b = await (await text(info.index.f)).arrayBuffer(), n = new Uint32Array(b, 0, 1)[0];
    return { info, dir, n, K: new Float64Array(b, 8, n), O: new Uint32Array(b, 8 + n * 8, n), L: new Uint32Array(b, 8 + n * 12, n), P: new Uint16Array(b, 8 + n * 16, n), open: new Map() };
  } catch { return null; }
}
const getShell = () => shell ||= openShell(), getMaps = () => maps ||= openMaps();
function piece(m, i, at, len, type) {
  let f = m.open.get(i); if (!f) m.open.set(i, f = m.dir.getFileHandle(m.info.packs[i].f).then(h => h.getFile())); // el fitxer obert es reaprofita
  return f.then(q => new Response(q.slice(at, at + len), { headers: { 'Content-Type': type || 'application/octet-stream' } }), e => { m.open.delete(i); throw e; });
}
// Les fotos molt fines que no són als paquets es demanen al Mac si s'hi arriba; si no respon de seguida, es deixa estar una estona.
async function fine(req) {
  if (!navigator.onLine || Date.now() < closedUntil) return none(); const t = Date.now();
  try { const r = await fetch(req, { signal: AbortSignal.timeout(2000) }); if (Date.now() - t > 1500) closedUntil = Date.now() + 60000; return r.status >= 500 ? none() : r; } catch { closedUntil = Date.now() + 300000; return none(); }
}
async function data(req, p) {
  const m = await getMaps(); if (!m) return fetch(req);
  const e = m.info.files[p]; if (e) return piece(m, ...e, MIME[p.split('.').pop()]);
  const q = p.match(/^\/tiles\/(dem|img|bld)\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.(png|jpg|bin)$/); if (!q) return none();
  const k = (KINDS[q[1]] * 32 + +q[2]) * 2 ** 40 + +q[3] * 2 ** 20 + +q[4]; let a = 0, b = m.n - 1;
  while (a <= b) { const c = (a + b) >> 1, v = m.K[c]; if (v === k) return m.L[c] ? piece(m, m.P[c], m.O[c], m.L[c], MIME[q[5]]) : none(); v < k ? a = c + 1 : b = c - 1; }
  return q[1] === 'img' && +q[2] >= 14 ? fine(req) : none();
}
async function program(req, p) { const s = await getShell(), r = s && await s.match(p === '/' ? '/index.html' : p); return r || fetch(req); }
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data === 'recarrega') { shell = maps = null; closedUntil = 0; e.ports[0]?.postMessage('fet'); } });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.searchParams.has('nou')) return; const p = u.pathname;
  if (p.startsWith('/tiles/') || p.startsWith('/rally/')) e.respondWith(data(e.request, p).catch(none));
  else if (p === '/' || p === '/index.html' || /^\/(src|app|node_modules)\//.test(p)) e.respondWith(program(e.request, p));
});
