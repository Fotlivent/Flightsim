// Geometria del tram de ral·li, compartida pel generador de rajoles i per la física: relleu de
// 2 m, eix de la carretera i vials veïns, i com la calçada talla el terreny.
const CELL = 512, G = 257, Q = 48, cl = (v, a, b) => Math.min(b, Math.max(a, v)), sm = t => (t = cl(t, 0, 1), t * t * (3 - 2 * t));
// diversos trams vistos com un de sol, per a les rajoles que en toquen més d'un
export const joined = L => L.length < 2 ? L[0] || null : { cellKey: (x, z) => L[0].cellKey(x, z), load: k => Promise.all(L.map(g => g.load(k))), fine: (x, z, o) => { for (const g of L) { const f = g.fine(x, z, o); if (f) return f; } return null; }, carve: (x, z, h, sp) => { for (const g of L) h = g.carve(x, z, h, sp); return h; }, around: (x, z, R, f) => { for (const g of L) g.around(x, z, R, f); }, width: (r, k) => L[0].width(r, k) };
export class RallyGeo {
  constructor(s, dir = '') {
    this.dir = dir; this.s = s; this.cells = new Set(s.cells); this.h = new Map(); this.hash = new Map(); const n = s.x.length;
    // via 0 = tram; la resta, carrers i rotondes que hi toquen
    this.roads = [{ x: s.x, z: s.z, y: s.y, hw: s.hw, main: true }, ...s.extra.map(e => ({ ...e, w: e.hw }))]; let r = [1e9, 1e9, -1e9, -1e9];
    this.roads.forEach((R, k) => { for (let i = 0; i < R.x.length - 1; i++) { const X = R.x[i], Z = R.z[i], key = (Math.floor(X / Q) + 4096) * 8192 + Math.floor(Z / Q) + 4096; let l = this.hash.get(key); if (!l) this.hash.set(key, l = []); l.push(k, i); r = [Math.min(r[0], X), Math.min(r[1], Z), Math.max(r[2], X), Math.max(r[3], Z)]; } });
    this.box = r; this.n = n; this.bank = new Float32Array(n); this.curv = new Float32Array(n); const { x, z } = s;
    for (let i = 3; i < n - 3; i++) { const a = Math.atan2(z[i] - z[i - 3], x[i] - x[i - 3]), b = Math.atan2(z[i + 3] - z[i], x[i + 3] - x[i]); this.curv[i] = Math.atan2(Math.sin(b - a), Math.cos(b - a)) / 6; }
    for (let i = 0; i < n; i++) { let t = 0, w = 0; for (let k = -7; k <= 7; k++) { const j = i + k; if (j < 0 || j >= n) continue; t += this.curv[j]; w++; } this.bank[i] = cl(t / w * 1.5, -0.055, 0.055); } // peralt: la vora de fora puja
  }
  near(x, z, m = 0) { const b = this.box; return x > b[0] - m && x < b[2] + m && z > b[1] - m && z < b[3] + m; }
  cellKey(x, z) { return `${Math.floor(x / CELL)}_${Math.floor(z / CELL)}`; }
  async load(key) { if (this.h.has(key) || !this.cells.has(key)) return; this.h.set(key, null); const r = await fetch(`/rally/${this.dir}h/${key}.bin`); if (!r.ok) return; const b = await r.arrayBuffer(); this.h.set(key, { h: new Uint16Array(b, 0, G * G), w: new Uint8Array(b, G * G * 2) }); }
  // relleu fi [alçada, pes 0–1]; null si no n'hi ha
  fine(x, z, o) {
    const H = this.h.get(this.cellKey(x, z)); if (!H) return null; const a = (x / CELL - Math.floor(x / CELL)) * 256, b = (z / CELL - Math.floor(z / CELL)) * 256, i = a | 0, j = b | 0, f = a - i, g = b - j, k = j * G + i, l = A => (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + G] * (1 - f) + A[k + G + 1] * f) * g; o[0] = l(H.h) / 50; o[1] = l(H.w) / 255; return o;
  }
  // punt més proper de cada via dins de R metres: crida f(via, índex, t, distància amb signe, cota de l'eix)
  around(x, z, R, f) {
    const n = Math.ceil((R + 3) / Q), a = Math.floor(x / Q) + 4096, b = Math.floor(z / Q) + 4096, best = this._b ||= new Map(), V = this._v ||= new Float64Array(5 * 256); best.clear(); let m = 0; // memòria reaprofitada: es crida milers de cops per segon
    for (let i = a - n; i <= a + n; i++) for (let j = b - n; j <= b + n; j++) { const l = this.hash.get(i * 8192 + j); if (!l) continue; for (let q = 0; q < l.length; q += 2) { const r = this.roads[l[q]], k = l[q + 1], X = r.x[k], Z = r.z[k], dx = r.x[k + 1] - X, dz = r.z[k + 1] - Z, L2 = dx * dx + dz * dz || 1e-6, t = cl(((x - X) * dx + (z - Z) * dz) / L2, 0, 1), px = x - X - dx * t, pz = z - Z - dz * t, d2 = px * px + pz * pz; if (d2 > R * R) continue; const id = l[q] * 100000 + (l[q] ? 0 : k >> 4), e = best.get(id); if (e !== undefined && d2 >= V[e + 3]) continue; let w = e; if (w === undefined) { if (m >= 1280) continue; best.set(id, w = m); m += 5; } V[w] = l[q]; V[w + 1] = k; V[w + 2] = t; V[w + 3] = d2; V[w + 4] = (dx * (z - Z) - dz * (x - X)) / Math.sqrt(L2); } }
    for (let w = 0; w < m; w += 5) { const r = this.roads[V[w]], k = V[w + 1], t = V[w + 2], d2 = V[w + 3], s = V[w + 4]; f(r, k, t, Math.sign(s || 1) * Math.sqrt(d2), r.y[k] + (r.y[k + 1] - r.y[k]) * t); }
  }
  // cota de la calçada a una distància lateral s (positiva = dreta del sentit de la marxa)
  deck(r, k, t, s, y) { if (r.main) { const b = this.bank[k] + (this.bank[k + 1] - this.bank[k]) * t; return y - s * b - Math.abs(s) * 0.012 * (1 - Math.min(1, Math.abs(b) / 0.03)); } return y - 0.03 - Math.abs(s) * 0.01; }
  width(r, k) { return r.main ? r.hw[k] : r.w; }
  // Terreny tallat per les calçades. sp = separació de vèrtexs: les malles gruixudes baixen una mica
  // més perquè cap triangle no travessi l'asfalt.
  carve(x, z, h, sp = 0) {
    let lim = 1e9, wt = 0, tgt = 0; const R = 9 + sp;
    this.around(x, z, R, (r, k, t, s, y) => { const w = this.width(r, k) + 0.9, d = Math.abs(s); if (d < w + sp * 0.8) lim = Math.min(lim, this.deck(r, k, t, Math.sign(s) * Math.min(d, w), y) - 0.14 - sp * 0.05); const q = 1 - sm((d - w) / 4.5); if (q > wt) { wt = q; tgt = this.deck(r, k, t, Math.sign(s) * Math.min(d, w), y) - 0.12; } });
    return wt ? Math.min(lim, h + (tgt - h) * wt) : Math.min(lim, h);
  }
  // Superfície sota una roda: { y, road, s, i, edge } — asfalt, voral de grava o terreny
  surface(x, z, ground, o) {
    let bd = 1e9, bm = 1e9; o.road = null; o.kind = 2; o.i = -1; this.around(x, z, 14, (r, k, t, s, y) => { const w = this.width(r, k), d = Math.abs(s) - w; if (r.main && d < 9 && d < bm) { bm = d; o.i = k + t; o.s = s; o.w = w; } const e = r.main && d <= 0 ? d - 50 : d; if (e < bd && d < 1.1) { bd = e; o.road = r; o.y = this.deck(r, k, t, s, y) - (d > 0 ? Math.min(0.12, d * 0.11) : 0); o.kind = d <= 0 ? (r.unp ? 1 : 0) : 1; } }); if (!o.road) o.y = ground; return o;
  }
}
