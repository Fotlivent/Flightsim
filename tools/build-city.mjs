// Converteix els edificis del Cadastre en malles per rajola (data/bld/z/x/y.bin), amb
// menys detall com més lluny. Les parets mitgeres tapades pel veí no s'escriuen.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { ShapeUtils, Vector2 } from 'three';
import { toWorld, lonTile, latTile, tileLon, tileLat } from '../src/geo.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), IN = path.join(ROOT, 'data/cadastre'), OUT = path.join(ROOT, 'data/bld');
export const UNIT = { 16: 0.02, 15: 0.02, 14: 0.04, 13: 0.08 };
// UTM 31N (GRS80) → longitud i latitud
const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep = e2 / (1 - e2), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
export function utm(E, N) {
  const x = E - 5e5, mu = N / k0 / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256)), p = mu + (1.5 * e1 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + 151 * e1 ** 3 / 96 * Math.sin(6 * mu);
  const s = Math.sin(p), c = Math.cos(p), t = (s / c) ** 2, C = ep * c * c, n = a / Math.sqrt(1 - e2 * s * s), r = a * (1 - e2) / (1 - e2 * s * s) ** 1.5, d = x / (n * k0);
  const lat = p - n * (s / c) / r * (d * d / 2 - (5 + 3 * t + 10 * C - 4 * C * C - 9 * ep) * d ** 4 / 24 + (61 + 90 * t + 298 * C + 45 * t * t) * d ** 6 / 720), lon = (d - (1 + 2 * t + C) * d ** 3 / 6 + (5 - 2 * C + 28 * t - 3 * C * C + 8 * ep + 24 * t * t) * d ** 5 / 120) / c;
  return [3 + lon * 180 / Math.PI, lat * 180 / Math.PI];
}
const height = n => 4.2 + (n - 1) * 3.05;
async function* parts(file) {
  let buf = ''; for await (const c of fs.createReadStream(file, { encoding: 'utf8', highWaterMark: 1 << 20 })) {
    buf += c; const L = buf.split('</gml:featureMember>'); buf = L.pop();
    for (const s of L) { const i = s.indexOf('numberOfFloorsAboveGround>'); if (i < 0) continue; const n = parseInt(s.slice(i + 26)); if (!(n > 0)) continue; const rings = []; for (const m of s.matchAll(/<gml:(exterior|interior)>[\s\S]*?<gml:posList[^>]*>([^<]+)</g)) { const v = m[2].trim().split(/\s+/).map(Number), r = []; for (let q = 0; q + 3 < v.length; q += 2) r.push([v[q], v[q + 1]]); if (r.length > 2) rings.push({ hole: m[1] === 'interior', r }); } for (const q of rings) if (!q.hole) yield { n: Math.min(n, 60), r: q.r, holes: rings.length < 12 && rings.filter(x => !x.hole).length === 1 ? rings.filter(x => x.hole).map(x => x.r) : [] }; }
  }
}
const area = r => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; };
class Grow { constructor(T, n = 1024) { this.a = new T(n); this.n = 0; } push(...v) { if (this.n + v.length > this.a.length) { const b = new this.a.constructor(this.a.length * 2); b.set(this.a); this.a = b; } for (const x of v) this.a[this.n++] = x; } get v() { return this.a.subarray(0, this.n); } }
const c16 = x => Math.max(-32768, Math.min(32767, Math.round(x)));
// Mínims per nivell: superfície, alçada del volum, paret vista, llargada de paret i tolerància del contorn (m)
const LOD = { 16: [4, 0, 0.4, 0.35, 0.12], 15: [28, 0, 2.4, 1, 0.4], 14: [80, 7, 5.5, 4, 1.2], 13: [190, 10, 9, 8, 2.5] };
// Treu del contorn els punts que gairebé no el mouen
function thin(r, tol) { const o = r.slice(); for (let i = 0; o.length > 4 && i < o.length;) { const a = o[(i + o.length - 1) % o.length], b = o[i], c = o[(i + 1) % o.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) < tol * L) o.splice(i, 1); else i++; } return o; }
async function town(file, tiles) {
  const P = [], E = new Map(), kk = p => Math.round(p[0] * 4) + ',' + Math.round(p[1] * 4), key = (p, q) => { const x = kk(p), y = kk(q); return x < y ? x + '|' + y : y + '|' + x; };
  for await (const p of parts(file)) { p.a = Math.abs(area(p.r)); if (p.a < 4) continue; p.id = P.length; for (const [q, r] of [p.r, ...p.holes].entries()) { if ((area(r) > 0) === (q > 0)) r.reverse(); } for (const r of [p.r, ...p.holes]) for (let i = 0; i < r.length; i++) { const k = key(r[i], r[(i + 1) % r.length]), v = E.get(k); v ? v.push(p.id) : E.set(k, [p.id]); } P.push(p); }
  const W = q => toWorld(...utm(q[0], q[1]));
  for (const p of P) {
    let cx = 0, cy = 0; for (const q of p.r) { cx += q[0] / p.r.length; cy += q[1] / p.r.length; } const [lon, lat] = utm(cx, cy), h = height(p.n), R = [p.r, ...p.holes].map(r => { const w = r.map(W); return { w, u: r }; });
    const seed = (Math.abs(Math.round(cx * 7.3) * 31 + Math.round(cy * 3.1) * 17)) % 251, walls = [];
    for (const { w, u } of R) for (let i = 0; i < w.length; i++) { const j = (i + 1) % w.length, L = Math.hypot(w[j][0] - w[i][0], w[j][1] - w[i][1]); if (L < 0.35) continue; let lo = -5, party = 0; const nb = E.get(key(u[i], u[j])); if (nb && nb.length > 1) for (const o of nb) if (o !== p.id) { const hn = height(P[o].n); if (hn >= h - 0.1) { lo = 1e9; break; } lo = Math.max(lo, hn - 2.5); party = 1; } if (lo < h) walls.push([w[i], w[j], L, lo, party]); }
    const tri = tol => { const Q = R.map(q => thin(q.w, tol)), C = Q.map(q => q.map(v => new Vector2(v[0], v[1]))); let T = []; try { T = ShapeUtils.triangulateShape(C[0], C.slice(1)); } catch {} return { v: Q.flat(), t: T }; };
    for (const z of [16, 15, 14, 13]) {
      const [mA, mH, mE, mL, tol] = LOD[z]; if (p.a < mA || h < mH) continue; const tx = Math.floor(lonTile(lon, z)), ty = Math.floor(latTile(lat, z)), k = `${z}/${tx}/${ty}`; let t = tiles.get(k);
      if (!t) { const [ox, oz] = toWorld(tileLon(tx + 0.5, z), tileLat(ty + 0.5, z)); tiles.set(k, t = { z, ox, oz, A: new Grow(Int16Array), B: new Grow(Uint8Array), i: new Grow(Uint32Array), p: [] }); }
      const U = 1 / UNIT[z], v0 = t.A.n / 4, put = (q, y, u, flag, len) => { t.A.push(c16((q[0] - t.ox) * U), c16(y * U), c16((q[1] - t.oz) * U), c16(u * 25)); t.B.push(seed, p.n, flag, len); };
      for (const [A, B, L, lo, party] of walls) { if (h - lo < mE || L < mL) continue; const o = t.A.n / 4, fl = party ? 2 : 1, q = Math.min(255, Math.round(L * 4)); put(A, lo, 0, fl, q); put(B, lo, L, fl, q); put(B, h, L, fl, q); put(A, h, 0, fl, q); t.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
      const r = tri(tol), o = t.A.n / 4; for (const q of r.v) put(q, h, 0, 0, 0); for (const c of r.t) { const [A, B, C] = c.map(k => r.v[k]), up = (B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]) > 0; t.i.push(o + c[0], o + c[up ? 1 : 2], o + c[up ? 2 : 1]); } if (t.A.n / 4 > v0) { const c = W([cx, cy]); t.p.push((c[0] - t.ox) * U, (c[1] - t.oz) * U, v0); }
    }
  }
  return P.length;
}
// capçalera: vèrtexs, índexs, edificis | Int16×4 | Uint8×4 | Uint32 índexs | edificis: x, z, primer vèrtex
function encode(t) { const nv = t.A.n / 4, ni = t.i.n, np = t.p.length / 3, b = new ArrayBuffer(12 + nv * 12 + ni * 4 + np * 12); new Uint32Array(b, 0, 3).set([nv, ni, np]); new Int16Array(b, 12, nv * 4).set(t.A.v); new Uint8Array(b, 12 + nv * 8, nv * 4).set(t.B.v); new Uint32Array(b, 12 + nv * 12, ni).set(t.i.v); new Int32Array(b, 12 + nv * 12 + ni * 4, np * 3).set(t.p.map(Math.round)); return Buffer.from(b); }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const G = process.argv.slice(2), files = fs.readdirSync(IN).filter(f => f.endsWith('.gml') && (!G.length || G.some(g => f.includes(g)))), all = new Map(); let bytes = 0;
  for (const f of files) { const t0 = Date.now(), n = await town(path.join(IN, f), all); console.log(f.slice(14, 19), n, 'volums', ((Date.now() - t0) / 1000).toFixed(0) + ' s'); }
  if (!G.length) fs.rmSync(OUT, { recursive: true, force: true }); // reconstrucció completa: fora les rajoles velles
  const st = {}; for (const [k, t] of all) { const b = encode(t), p = path.join(OUT, k + '.bin'); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b); bytes += b.length; const s = st[t.z] ||= { n: 0, tri: 0, max: 0 }; s.n++; s.tri += t.i.n / 3; s.max = Math.max(s.max, t.i.n / 3); } console.log((bytes / 1e6).toFixed(0), 'MB', JSON.stringify(st));
}
