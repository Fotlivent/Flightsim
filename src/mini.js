import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surf } from './mustang.js';
import { skin, decal } from './tomcat.js';
import { rbox } from './finish.js';
import { lerp, cl } from './airframe.js';
import { workshop, CarModel, ss, one, seq, LET } from './carkit.js';
import { shape, shell, wipers, plan } from './carshell.js';
// Mini Cooper S de ral·li (1966), per fora: vermell amb sostre blanc, graella ovalada cromada, quatre fars
// suplementaris, soldadures exteriors, frontisses vistes, aletes negres i rodes de deu polzades.
const PI = Math.PI, V3 = THREE.Vector3, Z0 = -1.30, Z1 = 1.90, XM = 0.76, Y0 = 0.08, Y1 = 1.38, R = 0.252, RA = 0.284, ZF = -0.77, ZR = 1.266, RED = '#860206', WH = '#e9e7de', INK = '#101114', SP = { specularIntensity: 0.25 }; // sense vel blanquinós sota el vernís
const Q = {
  Z0, Z1, R, RA, ZF, ZR, FS: -1.075, FD: 0.145, FN: 3.1, RS: 1.66, RD: 0.135, RN: 3.4, fl: 0.018, fr: 0.09, crown: 0.042, tuck: 0.006, bulge: 0.012, sill: 0.190, zf: 0.655, ad: 0.23, sideV: 22, noLip: true, ws: [-0.445, -0.085, 0.115, 0.055], rw: [1.445, 1.185, 0.040, 0.030], bow: 0.040, wr: [0.13, 0.87, 0.16, 0.88],
  wid: one([[-1.075, 0.655], [-0.9, 0.672], [-0.45, 0.690], [0.2, 0.698], [0.9, 0.694], [1.35, 0.680], [1.66, 0.650]]), belt: one([[-1.075, 0.690], [-1.0, 0.728], [-0.8, 0.782], [-0.55, 0.828], [-0.42, 0.852], [0, 0.868], [0.8, 0.874], [1.3, 0.872], [1.5, 0.846], [1.66, 0.802]]),
  prof: one([[0.18, -0.050], [0.24, -0.022], [0.34, -0.006], [0.46, 0], [0.60, -0.002], [0.70, -0.010], [0.80, -0.026], [0.88, -0.048]]),
  roofE: one([[-0.085, 1.222], [0.10, 1.250], [0.45, 1.264], [0.85, 1.256], [1.185, 1.222]]), roofW: one([[-0.085, 0.532], [0.3, 0.552], [0.8, 0.548], [1.185, 0.512]]),
  win: [[[-0.300, 0.055], [0.465, 0.055], [0.455, 0.905], [-0.020, 0.905]], [[0.555, 0.055], [1.290, 0.055], [1.130, 0.88], [0.545, 0.905]]],
}, H = shape(Q), { sx, screen, rearW, belt, fz, rz } = H, FS = Q.FS, FN = Q.FN, RS = Q.RS;
export const roofY = H.roofY, roofE = Q.roofE, roofW = Q.roofW;
const nose = one([[-1.222, 0.652], [-1.19, 0.705], [-1.13, 0.752], [-1.075, 0.776], [-0.95, 0.808], [-0.7, 0.842], [-0.44, 0.868]]);
// capó bombat al mig i aletes més baixes als costats
const bonnet = (x, z) => { const q = Math.max(z, FS), w = sx(q, belt(q)), a = cl(Math.abs(x / w), 0, 1), b = z < FS ? belt(FS) - (FS - z) * 0.35 : belt(z), c = nose(z); return lerp(c + 0.010 * (1 - (a / 0.72) ** 2), b, ss(0.60, 1, a)); };
const deck = (x, z) => { const a = cl(Math.abs(x) / 0.66, 0, 1); return lerp(0.905, 0.800, ss(1.45, 1.80, z)) + 0.012 * (1 - a ** 2.6) - 0.045 * ss(0.8, 1, a); };

function sideSkin() {
  const W = 4096, HH = 2048, hh = HH / 2; return skin(W, HH, 81, RED, k => { for (const s of [-1, 1]) {
    const o = s > 0 ? hh : 0, X = z => (s < 0 ? z - Z0 : Z1 - z) / (Z1 - Z0) * W, Y = y => o + (Y1 - y) / (Y1 - Y0) * hh, m = W / (Z1 - Z0), n = hh / (Y1 - Y0), { A } = k; A.save(); A.beginPath(); A.rect(0, o, W, hh); A.clip();
    const g = A.createLinearGradient(0, Y(0.9), 0, Y(0.2)); g.addColorStop(0, 'rgba(255,255,255,.04)'); g.addColorStop(1, 'rgba(30,0,0,.40)'); A.fillStyle = g; A.fillRect(0, o, W, hh);
    // el sostre blanc comença a la canal
    A.fillStyle = WH; A.fillRect(0, o, W, Y(1.205) - o);
    A.fillStyle = '#f3f1e8'; A.beginPath(); A.ellipse(X(0.10), Y(0.545), 0.225 * m, 0.225 * n, 0, 0, 7); A.fill(); k.word('17', X(0.10), Y(0.535), 0.30 * n, INK, 0, 'Futura, "Gill Sans", Arial', 1, '700');
    const L = (q, w = 4) => { for (let i = 1; i < q.length; i++) k.line(X(q[i - 1][0]), Y(q[i - 1][1]), X(q[i][0]), Y(q[i][1]), w, 0.95); }; L([[-0.36, 0.86], [-0.375, 0.60], [-0.36, 0.235], [0.45, 0.235], [0.485, 0.30], [0.505, 0.875]]); L([[0.505, 0.875], [0.50, 1.215]]); L([[-0.36, 0.86], [-0.05, 1.20]]);
    k.word('COOPER S', X(-0.62), Y(0.735), 0.034 * n, '#d9dce0', 0, '"Gill Sans", Arial', 1.1, '700'); A.fillStyle = '#e08a1a'; A.beginPath(); A.arc(X(-0.55), Y(0.655), 0.014 * n, 0, 7); A.fill();
    for (let i = 0; i < 900; i++) { const c = k.rnd() < 0.5 ? ZF : ZR, z = c + 0.24 + k.rnd() ** 2 * 0.9, y = 0.18 + k.rnd() ** 2.2 * 0.4; A.fillStyle = `rgba(${115 + k.rnd() * 40},${92 + k.rnd() * 30},${66 + k.rnd() * 25},${0.04 + k.rnd() * 0.16})`; const q = 1 + k.rnd() * 4; A.beginPath(); A.ellipse(X(z), Y(y), q * 1.5, q, 0, 0, 7); A.fill(); }
    const d = A.createLinearGradient(0, Y(0.38), 0, Y(0.16)); d.addColorStop(0, 'rgba(140,112,82,0)'); d.addColorStop(1, 'rgba(96,66,44,.30)'); A.fillStyle = d; A.fillRect(0, Y(0.5), W, 0.42 * n); A.restore();
  } });
}
function topSkin() {
  const W = 2048, HH = 4096; return skin(W, HH, 87, RED, k => { const X = x => (x + XM) / (2 * XM) * W, Y = z => (z - Z0) / (Z1 - Z0) * HH, m = W / (2 * XM), n = HH / (Z1 - Z0), { A } = k;
    A.fillStyle = WH; A.fillRect(0, Y(-0.20), W, 1.445 * n); // sostre blanc
    for (const s of [-1, 1]) { A.fillStyle = WH; A.save(); A.beginPath(); A.moveTo(X(s * 0.17), Y(-1.24)); A.lineTo(X(s * 0.29), Y(-1.24)); A.lineTo(X(s * 0.32), Y(-0.46)); A.lineTo(X(s * 0.20), Y(-0.46)); A.fill(); A.restore(); k.line(X(s * 0.475), Y(-1.13), X(s * 0.545), Y(-0.54), 6, 0.95); k.line(X(s * 0.46), Y(1.50), X(s * 0.44), Y(1.78), 5, 0.95); }
    k.line(X(-0.475), Y(-1.13), X(0.475), Y(-1.13), 6, 0.9); A.strokeStyle = 'rgba(8,8,10,.95)'; A.lineWidth = 6; A.beginPath(); A.moveTo(X(-0.545), Y(-0.54)); A.quadraticCurveTo(X(0), Y(-0.62), X(0.545), Y(-0.54)); A.stroke(); A.fillStyle = INK; A.beginPath(); A.moveTo(X(-0.40), Y(-0.60)); A.quadraticCurveTo(X(0), Y(-0.67), X(0.40), Y(-0.60)); A.lineTo(X(0.30), Y(-0.86)); A.lineTo(X(-0.30), Y(-0.86)); A.fill();
    k.word('17', X(0), Y(0.55), 0.34 * n, INK, 0, 'Futura, "Gill Sans", Arial', 1, '700');
    for (let i = 0; i < 260; i++) { A.fillStyle = `rgba(40,28,24,${0.2 + k.rnd() * 0.4})`; const q = 1 + k.rnd() * 2.2; A.fillRect(X((k.rnd() - 0.5) * 1.2), Y(-1.2 + k.rnd() ** 2 * 0.6), q, q); } });
}
function faceSkin() {
  const W = 4096, HH = 1536; return skin(W, HH, 91, RED, k => { const n = HH / (Y1 - Y0), m = W / 2 / (2 * XM), Y = y => (Y1 - y) * n, { A } = k, B = x => W / 2 + (x + XM) * m;
    const L = (q, w = 5) => { for (let i = 1; i < q.length; i++) k.line(B(q[i - 1][0]), Y(q[i - 1][1]), B(q[i][0]), Y(q[i][1]), w, 0.95); }; L([[-0.44, 0.79], [-0.45, 0.50], [-0.40, 0.455], [0.40, 0.455], [0.45, 0.50], [0.44, 0.79]]);
    for (const s of [-1, 1]) { A.fillStyle = '#1b1c20'; A.beginPath(); A.arc(B(s * 0.60), Y(0.40), 0.012 * n, 0, 7); A.fill(); } k.word('MINI COOPER S', B(-0.22), Y(0.755), 0.026 * n, '#dfe2e6', 0, '"Gill Sans", Arial', 1.1, '700');
    for (let i = 0; i < 700; i++) { A.fillStyle = `rgba(45,30,24,${0.15 + k.rnd() * 0.4})`; const q = 1 + k.rnd() * 3; A.fillRect(k.rnd() * W, Y(0.2 + k.rnd() ** 2 * 0.5), q, q); } const d = A.createLinearGradient(0, Y(0.38), 0, Y(0.16)); d.addColorStop(0, 'rgba(140,112,82,0)'); d.addColorStop(1, 'rgba(96,66,44,.32)'); A.fillStyle = d; A.fillRect(0, Y(0.5), W, 0.42 * n); });
}

export class MiniModel extends CarModel {
  constructor() {
    super(); const W0 = workshop(this, 'mini', `if (abs(p.x) < .640 && p.z > -.46 && p.z < 1.46 && p.y > .18 && p.y < 1.25) { float a = mix(.32, .92, smoothstep(.35, 1.08, p.y)); a *= mix(.6, 1., smoothstep(-.46, -.20, p.z)); return a * mix(1., .75, smoothstep(.45, 1.4, p.z)); } for (int i = 0; i < 2; i++) { float d = length(p.yz - vec2(.27, i == 0 ? ${ZF.toFixed(2)} : ${ZR.toFixed(2)})); if (d < .32 && abs(p.x) < .655) return .34; } return mix(.52, 1., smoothstep(.12, .52, p.y));`, { Z0, Z1, XM, Y0, Y1, R, ZF, ZR, rim: 0xd9d6cc }), { root, std, paint, T, black, trim, dark, steel, chrome, alu, rubber, burnt, mesh, box, wire, rod, grid, pan, lens, bulb, G, flute, lamp } = W0;
    Object.assign(T, { side: paint({ ...sideSkin(), ...SP }), top: paint({ ...topSkin(), ...SP }), face: paint({ ...faceSkin(), ...SP }) }); T.top.clearcoat = 0.30; T.side.clearcoat = 0.45; T.face.clearcoat = 0.6; const body = paint({ color: 0x860206, ...SP }), white = paint({ color: 0xe4e2d8 }), leather = std({ color: 0x2c1a10, roughness: 0.8, kind: 'rubber' });
    shell(W0, { ...Q, self: this, body, frame: chrome, gutter: white }, H);
    for (const s of [-1, 1]) {
      // soldadures exteriors: del parabrisa a l'aleta i del vidre del darrere al para-xocs
      const seam = p => { mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(a => new V3(...a))), 30, 0.0075, 6), body); }; seam(seq(0.845, 0.27, 9).map(y => [s * (sx(-0.44, y) + 0.004), y, -0.44 - 0.030 * (0.845 - y)])); seam(seq(0.840, 0.30, 9).map(y => [s * (sx(1.50, y) + 0.002), y, 1.515 + 0.05 * (0.84 - y)]));
      // frontisses de la porta, maneta i tapa de gasolina
      for (const y of [0.40, 0.70]) { box(0.020, 0.034, 0.075, body, s * (sx(-0.36, y) + 0.008), y, -0.375); mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.048, 12), chrome, root, s * (sx(-0.36, y) + 0.018), y, -0.362); } { const x = s * (sx(0.40, 0.745) + 0.024); box(0.012, 0.013, 0.115, chrome, x, 0.745, 0.395); for (const z of [0.345, 0.435]) box(0.022, 0.014, 0.015, chrome, x - s * 0.010, 0.745, z); }
      mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.020, 24).rotateZ(PI / 2), chrome, root, s * (sx(1.42, 0.735) + 0.006), 0.735, 1.42);
      // aletins negres reblats a cada pas de roda i estrep cromat
      for (const c of [ZF, ZR]) { const f = (e, o) => surf(34, 6, (u, v) => { const a = lerp(-0.10, PI + 0.10, u), r = RA + lerp(-0.004, 0.034, 1 - v) * 1, y = R + Math.sin(a) * r, z = c + Math.cos(a) * r, w = Math.sin(v * PI / 2) ** 0.8; return [s * (sx(z, Math.max(0.19, y)) - 0.004 + w * 0.054 + o), y - 0.004 * w, z]; }); mesh(f(0, 0), black); for (let i = 0; i < 9; i++) { const a = lerp(0.1, PI - 0.1, i / 8), y = R + Math.sin(a) * (RA + 0.040), z = c + Math.cos(a) * (RA + 0.040); mesh(new THREE.SphereGeometry(0.0055, 8, 6), steel, root, s * (sx(z, y) + 0.001), y, z); } const m = box(0.17, 0.20, 0.006, rubber, s * 0.655, 0.175, c + RA + 0.022, root, 0.12); m.name = 'para-fang'; }
      box(0.018, 0.016, 1.42, chrome, s * (sx(0.2, 0.2) + 0.006), 0.198, 0.25);
      // retrovisor d'aleta, rodó i cromat
      { const z = -0.72, x = s * 0.60, y = bonnet(x, z); rod([x, y - 0.01, z], [x + s * 0.018, y + 0.095, z + 0.03], 0.0065, chrome); mesh(new THREE.SphereGeometry(0.052, 26, 14, 0, 2 * PI, 0, PI / 2).rotateX(-PI / 2).scale(1, 1, 0.8), chrome, root, x + s * 0.02, y + 0.115, z + 0.045); mesh(new THREE.CircleGeometry(0.048, 28), std({ color: 0xb8c4cc, metalness: 1, roughness: 0.03 }), root, x + s * 0.02, y + 0.115, z + 0.047); }
      // finestra corredissa: muntant central i passadors
      { const a = H.side(s, 0.09, 0.07, -0.002), b = H.side(s, 0.10, 0.89, -0.002); rod(a, b, 0.0055, chrome); }
    }
    // --- capó, tapeta del parabrisa i corretges de cuir
    const den = [-1, -0.985, -0.96, -0.92, -0.86, ...seq(-0.80, 0.80, 28), 0.86, 0.92, 0.96, 0.985, 1];
    pan(grid(den, seq(0, 1, 30), (a, v) => { const z = lerp(fz(a), -0.44 - (1 - a * a) * 0.10, v ** 1.25), q = Math.max(z, FS), w = sx(q, belt(q)), x = a * w; return [x, bonnet(x, z), z]; }), 'top');
    mesh(surf(24, 3, (u, v) => { const a = u * 2 - 1, z = lerp(-0.475, -0.43, v) - (1 - a * a) * 0.11; return [a * 0.655, belt(-0.44) + 0.026 * (1 - a * a) - v * 0.012, z]; }), black); for (const x of [-0.24, 0.24]) { box(0.16, 0.004, 0.030, dark, x, bonnet(x, -0.60) + 0.006, -0.60, root, 0.12); for (let i = 0; i < 9; i++) box(0.004, 0.008, 0.032, black, x - 0.072 + i * 0.018, bonnet(x, -0.60) + 0.008, -0.60, root, 0.12); }
    for (const s of [-1, 1]) { const x = s * 0.40; mesh(surf(4, 14, (u, v) => { const z = lerp(-0.93, -1.150, v); return [x + (u - 0.5) * 0.026, bonnet(x, z) + 0.007, z]; }), leather); const y = bonnet(x, -1.14); box(0.032, 0.006, 0.026, chrome, x, y + 0.010, -1.12, root, 0.5); }
    pan(grid(den, seq(0, 1, 12), (a, v) => { const p = rearW((a + 1) / 2, 0), z = lerp(p[2], rz(a), v), w = lerp(Math.abs(p[0] / (a || 1)), sx(RS, belt(RS)), Math.min(1, v * 1.3)), x = a * w; return [x, lerp(p[1], deck(x, z), Math.min(1, v * 3)), z]; }), 'top');
    for (const s of [-1, 1]) box(0.030, 0.012, 0.07, chrome, s * 0.27, deck(0.27, 1.755) + 0.004, 1.755, root, 0.4);

    // --- morro: carcassa de la graella, fars rodons i bigotis cromats
    const WF = sx(FS, belt(FS)), face = (a, y, e = 0) => { const z = fz(a), top = bonnet(a * WF, z), t = ss(0.44, 0.70, y); return [a * sx(FS, Math.min(y, belt(FS))), Math.min(y, top), z + 0.022 * t * plan(a, FN) - 0.02 * (1 - ss(0.20, 0.34, y)) * -1 - e]; };
    const gy = [0.365, 0.590], gw = y => { const t = (y - gy[0]) / (gy[1] - gy[0]); return lerp(0.545, 0.640, Math.sin(cl(t, 0, 1) * PI * 0.62)); };
    pan(grid([-1, -0.985, -0.96, -0.93, ...seq(-0.90, 0.90, 72), 0.93, 0.96, 0.985, 1], [...seq(0.200, 0.72, 27), 0.90], (a, y) => { const p = face(a, y); if (Math.hypot(Math.abs(p[0]) - 0.545, p[1] - 0.612) < 0.104) p[2] += 0.10; return p; }), 'front'); // forat per als fars
    // graella: fons fosc, malla de barres ondulades i marc
    const gp = (t, y, e) => { const w = gw(y) / 0.66 * 0.96; return face(t * w, y, e); }; mesh(grid(seq(-1, 1, 24), seq(gy[0], gy[1], 8), (t, y) => gp(t, y, 0.006)), dark);
    { const b = []; for (let i = 0; i < 11; i++) { const y = lerp(gy[0] + 0.012, gy[1] - 0.012, i / 10), pts = seq(-0.985, 0.985, 26).map((t, j) => { const p = gp(t, y, 0.013); return new V3(p[0], p[1] + (j % 2 ? 0.003 : -0.003), p[2]); }); b.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.0032, 5)); } for (let i = -9; i <= 9; i++) { const pts = seq(gy[0], gy[1], 6).map(y => new V3(...gp(i / 9.6, y, 0.012))); b.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.0022, 5)); } mesh(mergeGeometries(b), chrome); const fr = [...seq(-1, 1, 24).map(t => gp(t, gy[0], 0.012)), ...seq(gy[0], gy[1], 6).slice(1, -1).map(y => gp(1, y, 0.012)), ...seq(1, -1, 24).map(t => gp(t, gy[1], 0.012)), ...seq(gy[1], gy[0], 6).slice(1, -1).map(y => gp(-1, y, 0.012))]; mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fr.map(p => new V3(...p)), true, 'catmullrom', 0.2), 160, 0.0085, 8), chrome); for (const s of [-1, 1]) wire([gp(s * 0.99, gy[1] - 0.002, 0.016), gp(s * 1.06, gy[1] - 0.018, 0.010), [s * (sx(-1.06, 0.55) + 0.004), 0.548, -1.055], [s * (sx(-1.0, 0.52) + 0.004), 0.520, -1.010]], 0.0075, chrome); }
    { const t = mesh(new THREE.CircleGeometry(0.034, 28).rotateY(PI), std({ map: decal(256, 256, (x, w, h) => { x.fillStyle = '#d9dde0'; x.fillRect(0, 0, w, h); x.fillStyle = '#0f3d22'; x.beginPath(); x.arc(128, 128, 104, 0, 7); x.fill(); x.fillStyle = '#d9dde0'; x.font = '800 62px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('MINI', 128, 132); }), roughness: 0.3 }), root, 0, 0.668, fz(0) + 0.002); t.rotation.x = 0.35; t.castShadow = false; }
    root.updateMatrixWorld(true); for (const s of [-1, 1]) { const x = s * 0.545, y = 0.612, z = -1.175; mesh(surf(36, 6, (u, v) => { const a = u * 2 * PI, r = lerp(0.122, 0.101, ss(0, 1, v)); return [x + Math.cos(a) * r, y + Math.sin(a) * r, lerp(-1.095, z - 0.006, v ** 0.8)]; }), body); mesh(new THREE.TorusGeometry(0.0935, 0.0115, 10, 44), chrome, root, x, y, z - 0.006); lamp(x, y, z - 0.004, 0.087, bulb); mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.022, 20).rotateX(PI / 2), std({ color: 0xd87a14, roughness: 0.14 }), root, s * 0.590, 0.432, -1.140); mesh(new THREE.TorusGeometry(0.028, 0.004, 8, 24), chrome, root, s * 0.590, 0.432, -1.150); }
    // --- barra amb els quatre fars suplementaris, sempre muntats (tapats de dia amb una lona blanca)
    this.pod = new THREE.Group(); root.add(this.pod); this.podM = bulb.clone(); this.fogs = new THREE.Group(); root.add(this.fogs); rod([-0.44, 0.350, -1.285], [0.44, 0.350, -1.285], 0.010, chrome); for (const x of [-0.355, -0.125, 0.125, 0.355]) { const y = 0.452, z = -1.312, r = 0.083; mesh(new THREE.SphereGeometry(r * 1.03, 26, 14, 0, 2 * PI, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.85), Math.abs(x) > 0.2 ? chrome : black, root, x, y, z + 0.004); mesh(new THREE.TorusGeometry(r, 0.0075, 8, 40), chrome, root, x, y, z); rod([x, 0.372, z + 0.02], [x, 0.350, z + 0.027], 0.010, steel); const n0 = G.children.length; lamp(x, y, z, r * 0.96, this.podM, this.pod); while (G.children.length > n0) this.pod.add(G.children[n0]); const c = mesh(new THREE.CircleGeometry(r * 0.985, 32).rotateY(PI), std({ map: decal(256, 256, (q, w, h) => { q.fillStyle = '#e8e5da'; q.fillRect(0, 0, w, h); q.strokeStyle = '#1a1b1f'; q.lineWidth = 16; q.beginPath(); q.moveTo(48, 48); q.lineTo(208, 208); q.moveTo(208, 48); q.lineTo(48, 208); q.stroke(); }), roughness: 0.75, kind: 'cloth' }), this.fogs, x, y, z - 0.009); c.castShadow = false; }
    // --- para-xocs cromats amb topes
    const bump = (y, zf, dir, wB) => { mesh(surf(40, 8, (u, v) => { const a = u * 2 - 1, t = v * PI, o = Math.sin(t) * 0.022, z = zf(a) + dir * (o + 0.018); return [a * wB, y + Math.cos(t) * 0.036, z]; }), chrome); mesh(surf(40, 1, (u, v) => { const a = u * 2 - 1; return [a * wB, y + (v ? -0.036 : 0.036), zf(a) + dir * 0.018]; }), dark); }; bump(0.292, a => fz(a * 0.985, 0.004), -1, 0.668); bump(0.330, a => rz(a * 0.985, 0.004), 1, 0.662); for (const s of [-1, 1]) for (const [z, y, d] of [[fz(0.42) - 0.050, 0.305, -1], [rz(0.42) + 0.050, 0.343, 1]]) mesh(new THREE.CapsuleGeometry(0.017, 0.075, 6, 14).scale(1, 1, 0.9), chrome, root, s * 0.285, y, z + d * 0.004);
    // --- cua: tapa del maleter, pilots drets i matrícula
    const WR = sx(RS, belt(RS)), tail = (a, y, e = 0) => { const t = ss(0.40, 0.80, y); return [a * sx(RS, y), y, rz(a) - 0.030 * t * plan(a, 4) + e]; }; pan(grid(den, [0.24, 0.30, 0.38, 0.46, 0.54, 0.62, 0.70, 0.76, 1], (a, y) => y > 0.99 ? [a * WR, deck(a * WR, rz(a) - 0.03), rz(a) - 0.032 * plan(a, 4)] : tail(a, y)), 'rear'); mesh(grid(seq(-0.9, 0.9, 6), [0, 1], (a, v) => [a * WR, 0.24 - v * 0.02, rz(a) - v * 0.3]), dark);
    this.brk = new THREE.MeshStandardMaterial({ color: 0x8e0d10, emissive: 0xff1a10, emissiveIntensity: 0, roughness: 0.12, side: THREE.DoubleSide }); this.tail = this.brk.clone(); this.rev = new THREE.MeshStandardMaterial({ color: 0xd8d8d2, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.15, side: THREE.DoubleSide });
    for (const s of [-1, 1]) { const z = rz(0.87) + 0.006, x = s * 0.560, g = (y, h, m, w = 0.074, d = 0.030, e = 0) => { const q = mesh(rbox(w, h, d), m, root, x, y, z + e); q.rotation.y = s * 0.28; return q; }; g(0.590, 0.190, chrome, 0.090, 0.026, -0.008); g(0.648, 0.058, std({ color: 0xc96a12, roughness: 0.14 })); g(0.587, 0.056, this.tail); g(0.527, 0.056, this.brk); }
    { const m = (t, w, h) => std({ map: decal(1024, Math.round(1024 * h / w), (x, W, HH) => { x.fillStyle = '#0c0d0f'; x.fillRect(0, 0, W, HH); x.strokeStyle = '#d8d8d0'; x.lineWidth = 6; x.strokeRect(8, 8, W - 16, HH - 16); x.fillStyle = '#e8e8e0'; x.font = `700 ${HH * 0.42}px ${LET}`; x.textAlign = 'center'; x.textBaseline = 'middle'; const l = t.split('/'); l.forEach((q, i) => { if (l.length < 2) x.font = `700 ${HH * 0.8}px ${LET}`; x.fillText(q, W / 2, HH * (l.length < 2 ? 0.54 : 0.28 + i * 0.46)); }); }), roughness: 0.4 }); mesh(new THREE.PlaneGeometry(0.46, 0.092), m('T·MC 1966', 0.46, 0.092), root, 0, 0.215, -1.245).rotation.y = PI; box(0.30, 0.225, 0.012, black, 0, 0.605, 1.782, root, -0.03); mesh(new THREE.PlaneGeometry(0.285, 0.21), m('T·MC/1966', 0.285, 0.21), root, 0, 0.605, 1.790).rotation.x = -0.03; box(0.10, 0.030, 0.036, chrome, 0, 0.735, 1.785); mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 18).rotateX(PI / 2), chrome, root, 0, 0.482, 1.80); box(0.026, 0.05, 0.02, this.rev, 0.30, 0.44, 1.812); }
    for (const x of [-0.05, 0.05]) { mesh(new THREE.CylinderGeometry(0.023, 0.022, 0.16, 20, 1, true).rotateX(PI / 2), chrome, root, x, 0.185, 1.79); mesh(new THREE.CircleGeometry(0.020, 16), dark, root, x, 0.185, 1.80); }
    // --- eixugaparabrises, antena, protector i fons
    wipers(this, W0, [[-0.36, 0.34, chrome], [0.06, 0.34, chrome]], screen, PI / 2 - Math.atan2(0.37, 0.38), 0.65); rod([-0.44, 1.24, -0.03], [-0.44, 1.70, 0.17], 0.002, steel);
    // portaequipatge amb dues rodes de recanvi
    { for (const x of [-0.36, 0.36]) rod([x, 1.335, 0.32], [x, 1.335, 1.02], 0.009, black); for (const z of [0.34, 0.56, 0.78, 1.00]) rod([-0.44, 1.342, z], [0.44, 1.342, z], 0.008, black); for (const x of [-0.42, 0.42]) for (const z of [0.36, 0.98]) rod([x, 1.265, z], [x, 1.342, z], 0.007, black); }
    mesh(grid(seq(-0.56, 0.56, 2), seq(-1.02, 1.6, 6), (x, z) => [x, 0.165, z]), dark); mesh(surf(6, 8, (u, v) => [lerp(-0.30, 0.30, u), 0.120 + (v < 0.35 ? (0.35 - v) ** 2 * 0.9 : 0), lerp(-1.16, -0.38, v)]), alu); wire([[0, 0.17, -0.5], [0, 0.15, 0.3], [0, 0.16, 1.2], [0, 0.185, 1.74]], 0.022, burnt);
    // --- llantes de magnesi de vuit forats, molt petites
    W0.wheels(sh => { for (let k = 0; k < 8; k++) { const h = new THREE.Path(), a = k * PI / 4; h.absellipse(Math.cos(a) * 0.083, Math.sin(a) * 0.083, 0.0165, 0.0125, 0, 2 * PI, false, a); sh.holes.push(h); } }, 0.632, { rr: 0.136, W: 0.082, lugs: 4 });
    W0.finishCar(0, 0.185, 1.87, { hw: 0.50, hl: 1.18, tw: 0.63 }); this.groups.push(this.fogs); void flute; void lens;
    this.view = { eye: [-0.300, 1.095, 0.37], tilt: -0.05, dist: 4.9, up: 0.82, wing: [-0.02, 1.0, -0.62, 0], half: 2.7, inHalf: 1.5, sil: 2.6 };
  }
  update(ac, dt, light, inside) { super.update(ac, dt, light, inside); this.fogs.visible = !this.pod.visible; }
}
