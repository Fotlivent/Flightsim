import * as THREE from 'three';
import { surf } from './mustang.js';
import { cutGlass, lerp, cl } from './airframe.js';
import { ss, seq } from './carkit.js';
// Closca paramètrica d'un cotxe: costats amb passos de roda, muntants, vidres, sostre i estreps.
// Cada cotxe hi posa les seves corbes; el morro, la cua i els detalls els fa ell mateix.
const PI = Math.PI, V3 = THREE.Vector3;
export const plan = (a, n) => (1 - Math.abs(cl(a, -1, 1)) ** n) ** (1 / n);
// q.ws / q.rw: lluna i vidre del darrere → z a baix, z a dalt, volta a baix, volta a dalt
export function shape(q) {
  const { ZF, ZR, R, RA, wid, belt, prof, roofE, roofW, FS, FD, FN, RS, RD, RN, crown = 0.055, tuck = 0.016, bulge = 0.026, ws, rw, bow = 0.055, fl = 0.05, fr = 0.18 } = q;
  const flare = q.flare || ((z, y) => { let f = 0; for (const c of [ZF, ZR]) f = Math.max(f, fl * (1 - ss(RA + 0.02, RA + fr, Math.hypot(z - c, (y - R) * (y > R ? 1 : 0.5))))); return f; }), sx = (z, y) => wid(z) + prof(y, z) + flare(z, y), half = z => sx(z, belt(z)) - tuck;
  const roofY = (x, z) => roofE(z) + crown * (1 - Math.abs(cl(x / roofW(z), -1, 1)) ** 2.2), zA = t => lerp(ws[0], ws[1], t), zC = t => lerp(rw[0], rw[1], t);
  const side = (s, z, t, e = 0) => [s * (lerp(half(z), roofW(z), t) + bulge * Math.sin(t * PI) - e), lerp(belt(z), roofE(z), t), z];
  const screen = (u, v) => { const a = u * 2 - 1, z = lerp(ws[0], ws[1], v) - (1 - a * a) * lerp(ws[2], ws[3], v), w = lerp(half(ws[0]), roofW(ws[1]), v); return [a * w, lerp(belt(ws[0]), roofE(ws[1]), v) + (1 - a * a) * bow * v, z]; };
  const rearW = (u, v) => { const a = u * 2 - 1, z = lerp(rw[0], rw[1], v) + (1 - a * a) * lerp(rw[2], rw[3], v), w = lerp(half(rw[0]), roofW(rw[1]), v); return [a * w, lerp(belt(rw[0]), roofE(rw[1]), v) + (1 - a * a) * lerp(0.012, bow, v), z]; };
  const fz = (a, d = 0) => FS - (FD + d) * plan(a, FN), rz = (a, d = 0) => RS + (RD + d) * plan(a, RN);
  return { sx, side, screen, rearW, roofY, roofE, roofW, zA, zC, fz, rz, belt, flare, half };
}
// polígon amb les cantonades arrodonides i les arestes partides en trossos curts (r i pas en metres)
const fillet = (p, r, st = 0.05) => { const o = [], n = p.length, L = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), M = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], C = p.map((c, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n], A = M(c, a, Math.min(0.45, r / L(c, a))), B = M(c, b, Math.min(0.45, r / L(c, b))); return seq(0, 1, 7).map(t => M(M(A, c, t), M(c, B, t), t)); }); C.forEach((c, i) => { o.push(...c); const a = c[7], b = C[(i + 1) % n][0], k = Math.max(1, Math.ceil(L(a, b) / st)); for (let j = 1; j < k; j++) o.push(M(a, b, j / k)); }); return o; };
export function shell(W0, q, H) {
  const { root, black, trim, dark, rubber, mesh, box, wire, rod, grid, pan, gl } = W0, { ZF, ZR, R, RA, FS, RS, belt, ws, rw, sill = 0.205, zf = 0.76, ad = 0.42 } = q, { sx, side, screen, rearW, roofY, roofE, roofW, zA, zC } = H, body = q.body, up = q.upper || 'side';
  const cols = []; { const arch = c => [[c - RA, 0], ...seq(PI, 0, 26).map(a => [c + Math.cos(a) * RA, 1]), [c + RA, 0]]; cols.push(...seq(FS, ZF - RA, 6).slice(0, -1).map(z => [z, 0]), ...arch(ZF), ...seq(ZF + RA, ZR - RA, 26).slice(1, -1).map(z => [z, 0]), ...arch(ZR), ...seq(ZR + RA, RS, 8).slice(1).map(z => [z, 0])); }
  const lo = ([z, a]) => { if (!a) return sill; const c = Math.abs(z - ZF) < RA + 0.01 ? ZF : ZR; return Math.max(sill, R + Math.sqrt(Math.max(0, RA * RA - (z - c) ** 2))); }, den = q.sideV || 26;
  for (const s of [-1, 1]) {
    pan(surf(cols.length - 1, den, (u, v) => { const c = cols[Math.round(u * (cols.length - 1))], y = lerp(lo(c), belt(c[0]), v); return [s * sx(c[0], y), y, c[0]]; }), 'side', s);
    for (const c of [ZF, ZR]) {
      mesh(surf(30, 3, (u, v) => { const a = lerp(-0.12, PI + 0.12, u), y = R + Math.sin(a) * RA, z = c + Math.cos(a) * RA; return [s * (sx(z, Math.max(sill, y)) - v * ad), y, z]; }), trim); mesh(new THREE.CircleGeometry(RA, 30, -0.12, PI + 0.24).rotateY(PI / 2), dark, root, s * (zf - ad + 0.09), R, c);
      if (!q.noLip) mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seq(-0.1, PI + 0.1, 30).map(a => { const y = R + Math.sin(a) * RA, z = c + Math.cos(a) * RA; return new V3(s * (sx(z, Math.max(sill, y)) - 0.002), y, z); })), 50, 0.006, 6), q.lip || body); if (q.flaps) { const f = box(0.22, 0.24, 0.007, rubber, s * (zf + 0.005), 0.205, c + RA + 0.03, root, 0.12); f.name = 'para-fang'; }
    }
    if (!roofE) continue;
    const S2 = e => { const pts = p => { const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.06)); for (let j = 0; j < n; j++) o.push(new THREE.Vector2(lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n))); } return o; }, F = 2.4, k = p => p.map(([z, t]) => [z, t / F]), sh = new THREE.Shape(pts(k([[zA(0), 0], [zC(0), 0], [zC(1), 1], [zA(1), 1]]))); for (const w of q.win) sh.holes.push(new THREE.Path((q.rad ? fillet(k(w), q.rad).map(p => new THREE.Vector2(...p)) : pts(k(w))).reverse())); const g = new THREE.ShapeGeometry(sh), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setXYZ(i, ...side(s, P.getX(i), P.getY(i) * F, e)); g.computeVertexNormals(); return g; };
    const uv = S2(0); if (up === 'side') pan(uv, 'side', s); else mesh(uv, up); mesh(S2(0.032), black);
    for (const w of q.win) { const rd = q.rad && fillet(w.map(([z, t]) => [z, t / 2.4]), q.rad).map(([z, t]) => [z, t * 2.4]), lp = rd ? [w[0]] : [...w, w[0]], pt = rd ? rd.map(([z, t]) => new V3(...side(s, z, t, -0.001))) : []; for (let i = 1; i < lp.length; i++) for (let j = 0; j < 8; j++) pt.push(new V3(...side(s, lerp(lp[i - 1][0], lp[i][0], j / 8), lerp(lp[i - 1][1], lp[i][1], j / 8), -0.001))); mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pt, true, 'catmullrom', 0.05), rd ? 170 : 90, 0.0075, 6), q.frame || trim); const A = w[0], B = w[1], C = w[w.length - 2], D = w[w.length - 1]; gl(grid(seq(0, 1, 8), seq(0, 1, 6), (u, v) => side(s, lerp(lerp(A[0], B[0], u), lerp(D[0], C[0], u), v), lerp(lerp(A[1], B[1], u), lerp(D[1], C[1], u), v), 0.006)), q.self.glassS ||= cutGlass(0.24)); }
    wire(seq(ws[1] - 0.01, rw[1] + 0.01, 14).map(z => [s * (roofW(z) + 0.005), roofE(z) + 0.003, z]), 0.009, q.gutter || trim); wire([side(s, zA(0), 0, -0.004), side(s, zA(0.5), 0.5, -0.004), side(s, zA(1), 1, -0.004)], 0.011, q.gutter || trim);
  }
  if (roofE) {
    const roof = (e = 0) => surf(28, 28, (u, v) => { const a = u * 2 - 1, z = lerp(ws[1] - (1 - a * a) * ws[3], rw[1] + (1 - a * a) * rw[3], v); return [a * roofW(z) * (1 - e), roofY(a * roofW(z), z) - e, z]; }); pan(roof(), 'top'); mesh(roof(0.024), black);
    const wr = q.wr || [0.10, 0.90, 0.10, 0.92], us = [0, wr[0] / 2, ...seq(wr[0], wr[1], 14), (1 + wr[1]) / 2, 1], vs = [0, ...seq(wr[2], wr[3], 9), 1], RW = 1.25, RH = 0.42, hole = q.rad && fillet([[wr[0], wr[2]], [wr[1], wr[2]], [wr[1], wr[3]], [wr[0], wr[3]]].map(([u, v]) => [u * RW, v * RH]), q.radR || q.rad), gR = hole ? (() => { const sh = new THREE.Shape(fillet([[0, 0], [RW, 0], [RW, RH], [0, RH]], 0.0001).map(p => new THREE.Vector2(...p))); sh.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(...p)).reverse())); const g = new THREE.ShapeGeometry(sh), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setXYZ(i, ...rearW(P.getX(i) / RW, P.getY(i) / RH)); g.computeVertexNormals(); return g; })() : grid(us, vs, rearW, (u, v) => !(u > wr[0] && u < wr[1] && v > wr[2] && v < wr[3])); pan(gR, q.rearMat || 'top'); mesh(gR.clone().translate(0, -0.012, -0.022), black);
    { const f = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], pt = hole ? hole.map(([x, y]) => { const p = rearW(x / RW, y / RH); return new V3(p[0], p[1] + 0.002, p[2] + 0.004); }) : []; for (let i = 1; i < (hole ? 0 : 5); i++) for (let j = 0; j < 10; j++) { const p = rearW(lerp(wr[0], wr[1], lerp(f[i - 1][0], f[i][0], j / 10)), lerp(wr[2], wr[3], lerp(f[i - 1][1], f[i][1], j / 10))); pt.push(new V3(p[0], p[1] + 0.002, p[2] + 0.004)); } mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pt, true, 'catmullrom', 0.05), hole ? 200 : 90, hole ? 0.0125 : 0.009, 8), q.frame2 || trim); if (hole) mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pt.map(p => p.clone().add(new V3(0, 0.003, 0.0105))), true, 'catmullrom', 0.05), 200, 0.0032, 6), q.frame || trim); }
    gl(surf(24, 14, (u, v) => screen(u, v))); gl(surf(20, 10, (u, v) => { const p = rearW(lerp(wr[0], wr[1], u), lerp(wr[2], wr[3], v)); return [p[0], p[1] - (q.rad ? 0.004 : 0.002), p[2] - (q.rad ? 0.007 : 0.002)]; }), q.self.glassD = cutGlass(0.30)); for (const v of [0, 1]) wire(seq(0, 1, 18).map(u => screen(u, v)), 0.010, q.frame2 || trim);
  }
  void rod;
}
// eixugaparabrises: parelles [x, llargada, u]; tilt = inclinació de la lluna
export function wipers(self, W0, L, screen, tilt, half) {
  const { mesh, black, rubber, steel, root } = W0; self.wip = L.map(([x, l, m = black]) => { const p = screen((x + half) / (2 * half), 0.015), g = new THREE.Group(); g.position.set(p[0], p[1] + 0.016, p[2] - 0.012); g.rotation.x = -tilt; root.add(g); const a = new THREE.Group(); g.add(a); mesh(new THREE.BoxGeometry(0.009, l * 0.72, 0.007), m, a, 0, l * 0.36, 0.010); mesh(new THREE.BoxGeometry(0.007, l, 0.011), rubber, a, 0, l * 0.62, 0); mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.022, 14).rotateX(PI / 2), steel, a); return a; }); self.wa = 0; self.flame = 0;
}
