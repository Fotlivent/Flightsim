import * as THREE from 'three';
import { surf } from './mustang.js';
import { rbox } from './finish.js';
import { mirrorMat } from './carkit.js';
import { emblem } from './mgb.js';
import { plain } from './cockpitparts.js';
import { scale, lin, lerp } from './dials.js';
import { ClassicCockpit } from './classiccockpit.js';
// Habitacle de l'MGB del 1969: tauler de xapa negra arrugada, rellotges de cèrcol cromat, volant de
// filferros, ràdio, seients de pell negra amb vivó blanc i túnel entapissat. Tot obert al cel.
const PI = Math.PI, INK = '#f1f0e8', G = '"Gill Sans", "Avenir Next", Arial', X = -0.330, DY = -0.085;
const SC = { rpm: scale([[0, -132], [1000, -96], [7000, 120]]), kmh: lin(0, 200, -130, 130), wat: lin(30, 120, -50, 50), oip: lin(0, 7, -50, 50), fue: lin(0, 50, -50, 50) };
const F = [t => { t.dial(SC.rpm, 0, 7000, 1000, 200, { div: 100, px: 48, nr: 70 }); t.arc(SC.rpm(5500), SC.rpm(6000), '#e6b020', 224, 16); t.arc(SC.rpm(6000), SC.rpm(7000), '#d8261c', 224, 16); t.txt('RPM', 92, 36); t.txt('× 100', 132, 26); }, t => { t.dial(SC.kmh, 0, 200, 20, 5, { px: 44, nr: 66 }); t.txt('km/h', 96, 34); }, null, t => { t.dial(SC.wat, 30, 120, 30, 10, { r: 214, px: 52, nr: 72 }); t.txt('AIGUA', 92, 38); t.txt('°C', 132, 28); }, null, t => { t.dial(SC.oip, 0, 7, 3.5, 0.5, { r: 214, px: 52, nr: 72, nonum: 1 }); t.num(-50, 142, '0', 54); t.num(50, 142, '7', 54); t.txt('OLI', 92, 38); t.txt('bar', 132, 28); }, t => { t.dial(SC.fue, 0, 50, 25, 12.5, { r: 214, nonum: 1 }); t.num(-50, 142, 'B', 54); t.num(0, 146, '½', 54); t.num(50, 142, 'P', 54); t.txt('BENZINA', 100, 32); }, t => { for (let i = 0; i < 60; i++) t.tick(i * 6, i % 5 ? 214 : 190, 232, i % 5 ? 4 : 10); t.num(0, 146, '12', 62); t.num(90, 150, '3', 62); t.num(180, 150, '6', 62); t.num(270, 150, '9', 62); }].map(f => f || (() => { }));
export class MgbCockpit extends ClassicCockpit {
  constructor(root) {
    super(root, { faces: F, ink: INK, scales: SC, x: -X, pan: 0, bezel: 'steel', num: '', cap: true, suit: 0x26406a, navy: 0xd8cfb6, helm: 0xffffff, vol: { r: 0.196, y: 0.815, z: -0.075, tilt: 0.36, rim: 'knob', t: 0.0100, wire: true, emb: emblem }, lev: { x: 0.0, y: 0.470, z: -0.02, h: 0.150, hx: 0.095, hy: 0.455, hz: 0.36 }, col: { seat: 0x101012, flock: 0x111113, floor: 0x18181a, belt: 0x111113, suede: 0x101012 } });
    this.g.position.y += DY;
  }
  quadre({ P, K, M, I, led }) {
    M.chrome = M.steel; P.position.z = -0.2285; P.rotation.x = -0.20; const { label } = K; I(1, -0.092, 0.006, 0.0520, 'kmh', { len: 0.86 }); I(0, 0.092, 0.006, 0.0520, 'rpm', { len: 0.86 }); I(5, 0.0, 0.032, 0.0255, 'oip'); I(3, 0.0, -0.030, 0.0255, 'wat'); this.lo = led(-0.024, 0.0615, '#ff7a20', 0.004); this.lb = led(0.024, 0.0615, '#3a78ff', 0.004); this.lh = led(0.160, -0.048, '#ff2414', 0.0045); for (const [x, t] of [[-0.158, 'LLUMS'], [0.160, 'FRE']]) label(t, 0.022, 0.006, x, -0.060, 0.0, P, { ...plain, font: G }); K.toggle(-0.158, -0.042, P, true);
  }
  consola({ g, mt, M, K, add, cyl, box, label, led }) {
    // centre: benzina, rellotge, palanques, calefacció i ràdio amb altaveu
    const C = new THREE.Group(); C.position.set(-0.010, 0.880, -0.234); C.rotation.x = -0.22; g.add(C); mt.inst(C, 6, -0.052, 0.022, 0.0255, 'fue', {}); const c = mt.inst(C, 7, 0.030, 0.022, 0.0255, 'clkM', {}); this.h.clkH = mt.needle(0.014, 0.0015, 0.003, c, 0.0044); this.lf = led(-0.052, 0.056, '#ffb020', 0.004); ['EIXUGA', 'VENTIL.', 'MAPA'].forEach((t, i) => { const x = -0.058 + i * 0.036; K.toggle(x, -0.030, C, i === 1); label(t, 0.031, 0.0066, x, -0.0475, 0.0, C, { ...plain, font: G }); }); cyl(0.0105, 0.014, M.steel, 0.062, -0.030, 0.004, C, PI / 2); add(rbox(0.003, 0.020, 0.014), M.steel, 0.062, -0.030, 0.016, C);
    const S = new THREE.Group(); S.position.set(-0.010, 0.735, -0.262); S.rotation.x = -0.10; g.add(S); add(rbox(0.225, 0.165, 0.05), M.black, 0, 0, -0.030, S); add(rbox(0.182, 0.050, 0.008), M.steel, 0, 0.040, -0.004, S); add(rbox(0.120, 0.026, 0.003), M.knob, 0, 0.046, 0.0016, S); label('88  92  96  100  104  108', 0.112, 0.012, 0, 0.050, 0.0036, S, { bg: '#1c1e16', fg: '#e8dfa8', line: false, font: G }); add(rbox(0.0018, 0.022, 0.001), M.nm, 0.018, 0.047, 0.0045, S); for (const s of [-1, 1]) { cyl(0.0115, 0.016, M.steel, s * 0.076, 0.040, 0.006, S, PI / 2); cyl(0.0075, 0.018, M.knob, s * 0.076, 0.040, 0.012, S, PI / 2); } for (let i = 0; i < 5; i++) add(rbox(0.018, 0.0085, 0.008), M.white, -0.044 + i * 0.022, 0.0235, 0.002, S);
    for (let i = 0; i < 9; i++) box(0.170, 0.0036, 0.006, M.steel, 0, 0.000 - i * 0.0085, -0.002, S); this.fuse0 = S; return C;
  }
  ruta() { this.trip = new THREE.Group(); this.g.add(this.trip); }
  dash({ add, box, cyl, label }, M) {
    // xapa negra d'arrugat fi, amb el llavi superior encoixinat i la guantera amb pany cromat
    const w = 0.625, bow = x => -0.012 * (x / w) ** 4; add(surf(44, 14, (u, v) => { const x = lerp(-w, w, u), y = lerp(0.955, 0.798, v); return [x, y + bow(x), -0.252 + (0.955 - y) * 0.20 - 0.030 * (x / w) ** 4]; }), M.black); add(surf(44, 12, (u, v) => { const x = lerp(-w, w, u), a = lerp(-0.4, PI, v); return [x, 0.958 + Math.cos(a) * 0.017 + bow(x), -0.262 - 0.030 * (x / w) ** 4 + Math.sin(a) * 0.024]; }), M.flock); add(surf(24, 6, (u, v) => { const x = lerp(-w, w, u); return [x, lerp(0.972, 0.990, v) + bow(x) - 0.02 * v * (x / w) ** 2, lerp(-0.262, -0.53, v)]; }), M.flock);
    add(surf(44, 8, (u, v) => { const x = lerp(-w, w, u), a = v * PI; return [x, 0.795 + Math.cos(a) * 0.010 + bow(x), -0.224 + Math.sin(a) * 0.010 - 0.030 * (x / w) ** 4]; }), M.flock); { const q = add(rbox(0.300, 0.105, 0.007), M.black, 0.380, 0.872, -0.232, undefined, -0.20); q.name = 'guantera'; add(rbox(0.306, 0.0022, 0.004), M.gap, 0.380, 0.9255, -0.240, undefined, -0.2); cyl(0.010, 0.014, M.steel, 0.380, 0.910, -0.229, undefined, PI / 2 - 0.2); const e = label('MGB', 0.062, 0.020, 0.480, 0.838, -0.2205, undefined, { bg: '#141416', fg: '#d9dde0', line: false, font: G }); e.rotation.x = -0.2; }
    for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.030, 24, 14, 0, 2 * PI, 0, PI / 2).rotateX(PI / 2), M.knob, s * 0.585, 0.905, -0.268); add(new THREE.TorusGeometry(0.030, 0.0035, 8, 28), M.steel, s * 0.585, 0.905, -0.262); }
  }
  terra({ M, box, X: x0 }) {
    for (const s of [-1, 1]) { box(0.48, 0.010, 1.42, M.floor, s * 0.36, 0.262, 0.02); box(0.36, 0.006, 0.46, M.rubber, s * 0.34, 0.271, -0.26); for (let i = 0; i < 8; i++) box(0.33, 0.004, 0.010, M.rubber, s * 0.34, 0.276, -0.45 + i * 0.055); } box(1.20, 0.60, 0.012, M.floor, 0, 0.55, -0.725); box(0.060, 0.17, 0.008, M.alu, x0 - 0.170, 0.360, -0.60, undefined, -0.5);
  }
  palanca(T) { const { box, add, M } = T; box(0.235, 0.215, 1.45, M.floor, 0, 0.355, 0.10); box(0.205, 0.055, 0.26, M.flock, 0, 0.480, 0.30); add(rbox(0.13, 0.006, 0.14), M.steel, 0, 0.4635, -0.02); super.palanca(T); }
  shell({ add, box, cyl, pipe }, M) {
    for (const s of [-1, 1]) {
      // panell de porta de vinil negre amb vivó cromat, maneta, manovella i bossa
      add(surf(22, 8, (u, v) => { const z = lerp(-0.43, 0.70, u), y = lerp(0.26, 0.905, v); return [s * (0.622 - 0.010 * Math.sin(v * PI)), y, z]; }), M.flock); for (const y of [0.62, 0.80]) box(0.004, 0.005, 0.92, M.steel, s * 0.6115, y, 0.10); for (let i = 0; i < 9; i++) box(0.0035, 0.165, 0.0025, M.knob, s * 0.6115, 0.710, -0.28 + i * 0.095); add(surf(20, 8, (u, v) => { const a = v * PI; return [s * (0.606 - Math.sin(a) * 0.014), 0.888 + Math.cos(a) * 0.017, lerp(-0.35, 0.58, u)]; }), M.flock);
      cyl(0.017, 0.010, M.steel, s * 0.608, 0.745, 0.12, undefined, 0, 0, PI / 2); box(0.010, 0.012, 0.085, M.steel, s * 0.600, 0.740, 0.16, undefined, 0.1); cyl(0.0085, 0.024, M.knob, s * 0.590, 0.736, 0.198, undefined, 0, 0, PI / 2); box(0.012, 0.018, 0.078, M.steel, s * 0.602, 0.815, -0.10); pipe([[s * 0.606, 0.790, 0.28], [s * 0.575, 0.782, 0.31], [s * 0.575, 0.782, 0.43], [s * 0.606, 0.790, 0.46]], 0.0075, M.knob); add(surf(14, 6, (u, v) => { const a = u * PI; return [s * (0.606 - Math.sin(a) * 0.028), lerp(0.31, 0.46, v), 0.02 - Math.cos(a) * 0.20]; }), M.flock);
    }
    for (const s of [-1, 1]) { box(0.010, 0.62, 0.34, M.floor, s * 0.600, 0.58, -0.575); box(0.10, 0.62, 0.010, M.floor, s * 0.60, 0.58, -0.41); }
    // mampara, safata del darrere amb una manta i una cistella
    box(1.22, 0.60, 0.012, M.flock, 0, 0.62, 0.945, undefined, 0.06); add(surf(16, 10, (u, v) => { const x = lerp(-0.60, 0.60, u); return [x, lerp(0.505, 0.920, v), lerp(0.88, 0.955, v)]; }), M.flock); box(1.20, 0.012, 0.30, M.floor, 0, 0.500, 0.86);
    // retrovisor al tirant del parabrisa
    add(rbox(0.180, 0.050, 0.013), M.steel, 0, 1.165, -0.300, undefined, 0.10, -0.17); { const pg = new THREE.PlaneGeometry(0.168, 0.041), u = pg.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, 0.22 + u.getX(i) * 0.56, 0.14 + u.getY(i) * 0.62); this.mir = add(pg, mirrorMat(), 0.0012, 1.1645, -0.2925, undefined, 0.10, -0.17); this.mir.castShadow = false; } cyl(0.0042, 0.03, M.steel, 0, 1.165, -0.318, undefined, PI / 2);
  }
  // butaca baixa de pell amb canals verticals i vivó blanc
  seat(x, { add, box, cyl }, M) {
    const cush = (cx, cy, cz, w, h, d, rx) => { add(surf(40, 24, (u, v) => { const a = u * 2 * PI, b = (v - 0.5) * PI, p = (q, n) => Math.sign(q) * Math.abs(q) ** n, c = Math.cos(b) ** 0.30, X0 = p(Math.cos(a), 0.36) * c * w / 2, Z0 = p(Math.sin(a), 0.36) * c * d / 2, k = Math.abs(X0) < w * 0.33 ? 0.0045 * Math.abs(Math.sin(X0 / w * PI * 9)) * (Math.abs(Z0) < d * 0.40 ? 1 : 0) : 0, Y0 = p(Math.sin(b), 0.55) * h / 2 - (b > 0 ? k : 0) - (b > 0 ? 0.018 * (1 - (X0 / w * 2) ** 2) : 0), C = Math.cos(rx), S = Math.sin(rx); return [cx + X0, cy + Y0 * C - Z0 * S, cz + Y0 * S + Z0 * C]; }), M.seat); const pts = []; for (let i = 0; i <= 44; i++) { const a = i / 44 * 2 * PI, p = q => Math.sign(q) * Math.abs(q) ** 0.36, X0 = p(Math.cos(a)) * w * 0.472, Z0 = p(Math.sin(a)) * d * 0.472, Y0 = h * 0.36, C = Math.cos(rx), S = Math.sin(rx); pts.push(new THREE.Vector3(cx + X0, cy + Y0 * C - Z0 * S, cz + Y0 * S + Z0 * C)); } pts.pop(); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 90, 0.0042, 6), M.white); };
    cush(x, 0.425, 0.44, 0.46, 0.130, 0.48, 0.10); cush(x, 0.700, 0.735, 0.46, 0.120, 0.56, -PI / 2 + 0.30); box(0.42, 0.10, 0.44, M.black, x, 0.325, 0.46); for (const s of [-1, 1]) cyl(0.016, 0.014, M.steel, x + s * 0.236, 0.45, 0.66, undefined, 0, 0, PI / 2);
  }
}
