// Prepara un tram de ral·li a data/rally: node tools/fetch-rally.mjs [riudecanyes|mussara]. Es pot interrompre i reprendre.
//   carreteres, edificis i murs: OpenStreetMap (ODbL)
//   relleu de 2 m i ortofoto de 25 cm: © Instituto Geográfico Nacional (CC BY 4.0)
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toWorld, toLonLat, lonTile, latTile } from '../src/geo.js';

// ref: carreteres que segueix el tram; via: punts de pas; w: mitja amplada de la calçada segons la carretera
const STAGES = {
  riudecanyes: { dir: '', name: 'Riudecanyes', from: 'Coll de la Teixeta', box: [41.09, 0.86, 41.20, 1.01], len: 16350, ref: /N-420a|T-313/, via: [[41.1705, 0.9365], [41.1318, 0.9643]], w: r => /420/.test(r) ? 3.45 : 3.0 },
  mussara: { dir: 'mussara', name: 'La Mussara', from: "l'Aleixar", box: [41.19, 1.00, 41.29, 1.12], len: 30000, ref: /T-704/, via: [[41.2040, 1.0432], [41.2394, 1.0499], [41.2572, 1.0225]], w: () => 2.95 },
};
const id = process.argv.slice(2).find(a => STAGES[a]) || 'riudecanyes', SG = STAGES[id];
const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data'), DIR = path.join(DATA, 'rally', SG.dir), UA = { 'User-Agent': 'flightsim-tools/1.0' };
const BOX = SG.box, LENGTH = SG.len, STEP = 2, CELL = 512, G = 257;
const hyp = Math.hypot, cl = (v, a, b) => Math.min(b, Math.max(a, v));
await fs.mkdir(path.join(DIR, 'h'), { recursive: true });
async function get(url, opt = {}) {
  for (let k = 0; k < 5; k++) { try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(90000), ...opt }); if (r.status === 404) return null; if (!r.ok) throw new Error(r.status); return Buffer.from(await r.arrayBuffer()); } catch (e) { if (k === 4) throw e; await new Promise(q => setTimeout(q, 700 * 2 ** k)); } }
}
async function pool(list, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) await fn(list[i++]); })); }

// ---------- carreteres ----------
const osmF = path.join(DIR, 'osm.json');
if (!existsSync(osmF)) {
  console.log('Carreteres d’OpenStreetMap…'); const q = `[out:json][timeout:90][bbox:${BOX}];(way[highway];way[barrier];way[building];way[waterway];way[landuse];way[natural];node[highway];node[natural=tree];way[power=line];node[power=tower];);out geom qt;`;
  await fs.writeFile(osmF, await get('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }) }));
}
const osm = JSON.parse(await fs.readFile(osmF)).elements, ways = osm.filter(e => e.type === 'way'), XY = p => toWorld(p.lon, p.lat);
const RE = /^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)(_link)?$/, roads = ways.filter(e => RE.test(e.tags?.highway || '') && e.tags.tunnel !== 'yes');
// camí més curt entre els punts de pas seguint les carreteres del tram, amb el sentit de les rotondes
const P = new Map(), adj = new Map(), link = (a, b, w, e) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push([b, w, e]); };
for (const e of roads) {
  const pref = SG.ref.test(e.tags.ref || '') ? 1 : e.tags.junction ? 1.2 : /_link/.test(e.tags.highway) ? 1.5 : 6, one = e.tags.oneway === 'yes' || e.tags.junction === 'roundabout';
  e.nodes.forEach((n, i) => { P.set(n, XY(e.geometry[i])); if (!i) return; const a = e.nodes[i - 1], d = hyp(P.get(n)[0] - P.get(a)[0], P.get(n)[1] - P.get(a)[1]) * pref; link(a, n, d, e); if (!one) link(n, a, d, e); });
}
const nearest = (lat, lon) => { const [x, z] = toWorld(lon, lat); let b, d = 1e9; for (const e of roads) if (SG.ref.test(e.tags.ref || '')) for (const n of e.nodes) { const p = P.get(n), q = hyp(p[0] - x, p[1] - z); if (q < d) { d = q; b = n; } } return b; };
function shortest(a, b) {
  const D = new Map([[a, 0]]), prev = new Map(), open = new Set([a]);
  while (open.size) { let u, m = 1e18; for (const n of open) if (D.get(n) < m) { m = D.get(n); u = n; } open.delete(u); if (u === b) break; for (const [v, w, e] of adj.get(u) || []) if (m + w < (D.get(v) ?? 1e18)) { D.set(v, m + w); prev.set(v, [u, e]); open.add(v); } }
  const out = []; for (let n = b; n !== a;) { const [u, e] = prev.get(n); out.unshift([n, e]); n = u; } out.unshift([a, out[0][1]]); return out;
}
const stops = SG.via.map(p => nearest(...p)), chain = stops.slice(1).flatMap((b, i) => shortest(stops[i], b).slice(i ? 1 : 0));
// eix a 2 m, suavitzat: OSM dibuixa els revolts amb segments rectes
function resample(pts, step) { const o = []; let s = 0, i = 0, L = [0]; for (let k = 1; k < pts.length; k++) L.push(L[k - 1] + hyp(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])); const T = L.at(-1), n = Math.max(2, Math.round(T / step)); for (let k = 0; k <= n; k++) { s = T * k / n; while (i < L.length - 2 && L[i + 1] < s) i++; const t = (s - L[i]) / Math.max(1e-6, L[i + 1] - L[i]); o.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, i]); } return o; }
function gauss(a, sig, loop) { const n = a.length, r = Math.ceil(sig * 3), w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * ((i - r) / sig) ** 2)); return a.map((_, i) => { let s = 0, t = 0; const R = loop ? r : Math.min(r, i, n - 1 - i); for (let k = -R; k <= R; k++) { s += a[loop ? (i + k + n) % n : i + k] * w[k + r]; t += w[k + r]; } return s / t; }); }
function catmull(p, loop) { const o = [], n = p.length; if (n < 3) return p; for (let i = 0; i < n - 1; i++) { const a = p[i - 1] || (loop ? p[n - 2] : p[i]), b = p[i], c = p[i + 1], d = p[i + 2] || (loop ? p[1] : c), l = hyp(c[0] - b[0], c[1] - b[1]), m = Math.max(1, Math.ceil(l / 1.5)), da = hyp(b[0] - a[0], b[1] - a[1]) || l, dc = hyp(d[0] - c[0], d[1] - c[1]) || l; for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t, q = j => { const m1 = l * (loop || i ? ((c[j] - b[j]) / l * da + (b[j] - a[j]) / da * l) / (da + l) : (c[j] - b[j]) / l), m2 = l * (((d[j] - c[j]) / dc * l + (c[j] - b[j]) / l * dc) / (l + dc)); return (2 * t3 - 3 * t2 + 1) * b[j] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c[j] + (t3 - t2) * m2; }; o.push([q(0), q(1)]); } } o.push(p[n - 1]); return o; }
const line = (pts, loop) => { const r = resample(catmull(pts, loop), STEP); const x = gauss(r.map(p => p[0]), 2.2, false), z = gauss(r.map(p => p[1]), 2.2, false); return x.map((v, i) => [v, z[i]]); };
let main = line(chain.map(([n]) => P.get(n)), false); const full = (main.length - 1) * STEP; main = main.slice(Math.max(0, main.length - 1 - Math.round(LENGTH / STEP)));
console.log(`Tram: ${(full / 1000).toFixed(2)} km disponibles, ${((main.length - 1) * STEP / 1000).toFixed(2)} km fets servir.`);

// amplada: la carretera vella de l'N-420 és més ampla que la T-313
const refAt = (x, z) => { let b = '', d = 25; for (const [n, e] of chain) { const p = P.get(n), q = hyp(p[0] - x, p[1] - z); if (q < d) { d = q; b = e.tags.junction ? 'R' : e.tags.ref || 'L'; } } return b; };
const hw = []; { let last = 3.4; for (const [x, z] of main) { const r = refAt(x, z); if (r) last = r === 'R' ? 3.9 : r === 'L' ? 3.3 : SG.w(r); hw.push(last); } }

// ---------- relleu ----------
const grid = new Map(), K = (i, j) => `${i}_${j}`, cells = new Set(), CH = new Map(); // cel·les a menys de 420 m de l'eix
for (let k = 0; k < main.length; k += 10) for (const a of [-420, 0, 420]) for (const b of [-420, 0, 420]) cells.add(K(Math.floor((main[k][0] + a) / CELL), Math.floor((main[k][1] + b) / CELL)));
{ let i = 0; for (let k = 0; k < main.length; k += 8) { const key = K(Math.floor(main[k][0] / 256), Math.floor(main[k][1] / 256)); if (!CH.has(key)) CH.set(key, []); CH.get(key).push(main[k]); i++; } }
const distR = (x, z) => { const a = Math.floor(x / 256), b = Math.floor(z / 256); let d = 1e9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const p of CH.get(K(a + i, b + j)) || []) d = Math.min(d, hyp(p[0] - x, p[1] - z)); return d; };
let done = 0; console.log(`Relleu de 2 m: ${cells.size} cel·les…`);
await pool([...cells], 6, async key => {
  const f = path.join(DIR, 'h', key + '.raw'); let H;
  if (existsSync(f)) { const b = await fs.readFile(f); H = new Float32Array(b.buffer, b.byteOffset, G * G); } else {
    const [ci, cj] = key.split('_').map(Number), x0 = ci * CELL, z0 = cj * CELL, c = [[-8, -8], [520, -8], [-8, 520], [520, 520]].map(([a, b]) => toLonLat(x0 + a, z0 + b)), lo = c.map(p => p[0]), la = c.map(p => p[1]);
    const t = (await get(`https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=Elevacion4258_2&FORMAT=ArcGrid&SUBSET=Lat(${Math.min(...la).toFixed(6)},${Math.max(...la).toFixed(6)})&SUBSET=Long(${Math.min(...lo).toFixed(6)},${Math.max(...lo).toFixed(6)})`)).toString('latin1');
    const h = n => +t.match(new RegExp(n + '\\s+(-?[\\d.]+)'))[1], nc = h('ncols'), nr = h('nrows'), X0 = h('xllcorner'), Y0 = h('yllcorner'), cs = h('cellsize'), nd = +(t.match(/NODATA_value\s+(\S+)/i)?.[1] ?? -9999), body = t.slice(t.search(/\n\s*-?\d[\d.]*\s+-?\d/)), V = new Float32Array(nc * nr); let i = 0; for (const m of body.matchAll(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)) { if (i >= V.length) break; V[i++] = +m[0]; } if (i < V.length) throw new Error(`relleu incomplet a ${key}: ${i}/${V.length}`);
    // la graella original va per veí més proper: una mitjana curta n'elimina els esglaons
    const at = (u, v) => { const a = cl(u, 0, nc - 1), b = cl(v, 0, nr - 1), q = V[Math.round(b) * nc + Math.round(a)]; return q === nd || q < -50 ? 0 : q; };
    H = new Float32Array(G * G); for (let j = 0; j < G; j++) for (let k = 0; k < G; k++) { const [lon, lat] = toLonLat(x0 + k * 2, z0 + j * 2), u = (lon - X0) / cs - 0.5, v = nr - 0.5 - (lat - Y0) / cs; let s = 0, w = 0; for (let b = Math.ceil(v - 2); b <= v + 2; b++) for (let a = Math.ceil(u - 2); a <= u + 2; a++) { const q = Math.exp(-((a - u) ** 2 + (b - v) ** 2) * 0.7); s += at(a, b) * q; w += q; } H[j * G + k] = s / w; }
    await fs.writeFile(f, Buffer.from(H.buffer));
  }
  grid.set(key, H); process.stdout.write(`\r${++done}/${cells.size} `);
});
const hAt = (x, z) => { const i = Math.floor(x / CELL), j = Math.floor(z / CELL), H = grid.get(K(i, j)); if (!H) return null; const a = (x - i * CELL) / 2, b = (z - j * CELL) / 2, m = Math.min(255, a | 0), n = Math.min(255, b | 0), f = a - m, g = b - n, o = n * G + m; return (H[o] * (1 - f) + H[o + 1] * f) * (1 - g) + (H[o + G] * (1 - f) + H[o + G + 1] * f) * g; };
for (const [key, H] of grid) { // alçada en passos de 2 cm + pes que s'esvaeix cap al relleu general
  const [ci, cj] = key.split('_').map(Number), out = new Uint16Array(G * G), w = new Uint8Array(G * G); for (let j = 0; j < G; j++) for (let k = 0; k < G; k++) { const o = j * G + k; out[o] = cl(Math.round(H[o] * 50), 0, 65535); w[o] = 255 * cl((410 - distR(ci * CELL + k * 2, cj * CELL + j * 2)) / 130, 0, 1); }
  await fs.writeFile(path.join(DIR, 'h', key + '.bin'), Buffer.concat([Buffer.from(out.buffer), Buffer.from(w)]));
}

// ---------- ajust fi: l'eix d'OSM es mou fins al replà que es veu al relleu ----------
const norm = (L, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
function snap(L, W) {
  const off = L.map(([x, z], i) => { const [nx, nz] = norm(L, i); let best = 0, bs = 1e9, w = typeof W === 'number' ? W : W[i]; for (let o = -5; o <= 5; o += 0.5) { let m = 0, lo = 1e9, hi = -1e9, n = 0; for (let t = -w; t <= w; t += w / 3) { const h = hAt(x + nx * (o + t), z + nz * (o + t)); if (h === null) return 0; m += h; n++; lo = Math.min(lo, h); hi = Math.max(hi, h); } const s = (hi - lo) + Math.abs(o) * 0.06; if (s < bs) { bs = s; best = o; } } return best; });
  const s = gauss(off, 9); return L.map(([x, z], i) => { const [nx, nz] = norm(L, i); return [x + nx * s[i], z + nz * s[i]]; });
}
const before = main; main = resample(snap(main, hw), STEP).map(p => [p[0], p[1]]); main = (() => { const x = gauss(main.map(p => p[0]), 2), z = gauss(main.map(p => p[1]), 2); return x.map((v, i) => [v, z[i]]); })(); while (hw.length < main.length) hw.push(hw.at(-1)); hw.length = main.length;
{ const m = main.map((p, i) => { const q = before[Math.min(before.length - 1, i)]; return hyp(p[0] - q[0], p[1] - q[1]); }); console.log(`\nAjust lateral mitjà: ${(m.slice(0, 500).reduce((a, b) => a + b) / 500).toFixed(2)} m`); }
const profile = (L, sig, loop) => { const h = L.map(([x, z], i) => { const [nx, nz] = norm(L, i), v = [-1.5, 0, 1.5].map(o => hAt(x + nx * o, z + nz * o)); return v[1] === null ? null : (v[0] + v[1] + v[2]) / 3; }); for (let i = 0; i < h.length; i++) if (h[i] === null) h[i] = h[i - 1] ?? h.find(v => v !== null) ?? 0; return gauss(h, sig, loop); };
const Y = profile(main, 6);

// ---------- carrers i carreteres que toquen el tram, edificis i murs ----------
const used = new Set(), key2 = (a, b) => a < b ? `${a}|${b}` : `${b}|${a}`; for (let i = 1; i < chain.length; i++) used.add(key2(chain[i - 1][0], chain[i][0]));
const extra = []; for (const e of roads) {
  let run = [], runs = []; for (let i = 0; i < e.nodes.length; i++) { const p = P.get(e.nodes[i]), ok = distR(...p) < 170 && !(i && used.has(key2(e.nodes[i - 1], e.nodes[i]))); if (i && used.has(key2(e.nodes[i - 1], e.nodes[i]))) { if (run.length > 1) runs.push(run); run = [p]; continue; } if (ok) run.push(p); else { if (run.length > 1) runs.push(run); run = []; } } if (run.length > 1) runs.push(run);
  const w = { trunk: 4.2, trunk_link: 3, primary: 3.6, secondary: 3.2, tertiary: 3, tertiary_link: 2.8, unclassified: 2.4, residential: 2.6, living_street: 2.4, service: 1.9 }[e.tags.highway] ?? 2.4, ring = e.tags.junction ? 3.6 : 0;
  for (const r of runs) { const loop = hyp(r[0][0] - r.at(-1)[0], r[0][1] - r.at(-1)[1]) < 0.5, L = line(r, loop), Q = profile(L, 4, loop); if (L.length > 2) extra.push({ hw: ring || w, unp: /unpaved|gravel|ground|dirt/.test(e.tags.surface || '') ? 1 : 0, x: L.map(p => +p[0].toFixed(2)), z: L.map(p => +p[1].toFixed(2)), y: Q.map(v => +v.toFixed(2)) }); }
}
const poly = (e, r) => { const p = e.geometry.map(XY); let d = 1e9; for (const q of p) d = Math.min(d, distR(...q)); return d < r ? p.map(q => [+q[0].toFixed(2), +q[1].toFixed(2)]) : null; };
const builds = [], walls = []; for (const e of ways) {
  if (e.tags?.building) { const p = poly(e, 330); if (p && p.length > 3) { const h = p.map(q => hAt(...q) ?? 1e9), lv = +e.tags['building:levels'] || 0; if (Math.min(...h) < 1e8) builds.push({ p: p.slice(0, -1), y: +Math.min(...h).toFixed(2), t: +Math.max(...h.filter(v => v < 1e8)).toFixed(2), n: lv, k: e.tags.building }); } }
  if (e.tags?.barrier && /wall|fence|guard/.test(e.tags.barrier)) { const p = poly(e, 200); if (p) walls.push({ k: e.tags.barrier, p: p.map(q => [...q, +(hAt(...q) ?? 0).toFixed(2)]) }); }
}
const towers = osm.filter(e => e.type === 'node' && e.tags?.power === 'tower').map(XY).filter(p => distR(...p) < 420).map(p => [+p[0].toFixed(1), +p[1].toFixed(1), +(hAt(...p) ?? 0).toFixed(1)]);
const stage = { id, name: SG.name, from: SG.from, len: (main.length - 1) * STEP, step: STEP, cells: [...cells], x: main.map(p => +p[0].toFixed(2)), z: main.map(p => +p[1].toFixed(2)), y: Y.map(v => +v.toFixed(3)), hw: hw.map(v => +v.toFixed(2)), extra, builds, walls, towers };
await fs.writeFile(path.join(DIR, 'stage.json'), JSON.stringify(stage));
console.log(`Altitud ${Math.min(...Y).toFixed(0)}–${Math.max(...Y).toFixed(0)} m · ${extra.length} vials · ${builds.length} edificis · ${walls.length} murs · ${towers.length} torres`);

// ---------- ortofoto ----------
if (process.argv.includes('--no-img')) process.exit(0);
const pnoa = (z, x, y) => `https://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix=${z}&TileCol=${x}&TileRow=${y}`;
const T = new Set(); for (const [z, R] of [[15, 1500], [16, 900], [17, 480], [18, 300], [19, 150]]) { const s = z === 19 ? 40 : 90; for (let k = 0; k < main.length; k += 20) for (let a = -R; a <= R; a += s) for (let b = -R; b <= R; b += s) { if (a * a + b * b > R * R) continue; const [lon, lat] = toLonLat(main[k][0] + a, main[k][1] + b); T.add(`${z}/${Math.floor(lonTile(lon, z))}/${Math.floor(latTile(lat, z))}`); } }
let bytes = 0, fail = 0; done = 0; const miss = [...T].filter(t => !existsSync(path.join(DATA, 'img', t + '.jpg'))); console.log(`Ortofoto: ${miss.length} rajoles noves de ${T.size}`);
await pool(miss, 10, async t => { try { const b = await get(pnoa(...t.split('/'))), f = path.join(DATA, 'img', t + '.jpg'); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f + '.part', b); await fs.rename(f + '.part', f); bytes += b.length; } catch { fail++; } if (++done % 50 === 0) process.stdout.write(`\r${done}/${miss.length} · ${(bytes / 1e6).toFixed(0)} MB `); });
console.log(`\nFet: ${(bytes / 1e6).toFixed(0)} MB d’imatge, ${fail} errors.`); if (fail) process.exitCode = 1;
