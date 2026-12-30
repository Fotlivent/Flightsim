import * as THREE from 'three';
import { rbox, tube, placard } from './finish.js';
// Peces de cabina compartides i equipament detallat de cada avió. Tot és estàtic: es penja
// directament del grup de la cabina i es fon en una sola malla per material.
const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
export function kit(g, M) {
  const add = (geo, m, x = 0, y = 0, z = 0, p = g, rx = 0, ry = 0, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); q.castShadow = q.receiveShadow = true; p.add(q); return q; };
  const temp = [];
  const K = {
    add, box: (w, h, d, m, x, y, z, p, rx, ry, rz) => add(rbox(w, h, d), m, x, y, z, p, rx, ry, rz),
    cyl: (r, h, m, x, y, z, p, rx = 0, ry = 0, rz = 0, r2 = r, n = 20) => add(new THREE.CylinderGeometry(r, r2, h, n), m, x, y, z, p, rx, ry, rz),
    pipe: (pts, r, m, p) => add(tube(pts, r), m, 0, 0, 0, p),
    // tub corrugat (oxigen, anti-G): el radi oscil·la al llarg de la corba
    hose(pts, r, m, pitch = 0.0095) { const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), L = c.getLength(), n = Math.min(420, Math.round(L / pitch * 4)), geo = new THREE.TubeGeometry(c, n, r, 10), P = geo.attributes.position, a = V(), b = V(); for (let i = 0; i <= n; i++) { c.getPointAt(i / n, a); const k = 1 + 0.13 * Math.cos(i * PI / 2); for (let j = 0; j <= 10; j++) { const o = i * 11 + j; b.fromBufferAttribute(P, o).sub(a).multiplyScalar(k).add(a); P.setXYZ(o, b.x, b.y, b.z); } } geo.computeVertexNormals(); return add(geo, m); },
    coil(a, b, turns, R, r, m) { const A = V(...a), B = V(...b), d = B.clone().sub(A), u = V(0, 1, 0).cross(d).normalize(), w = d.clone().normalize().cross(u), pts = []; for (let i = 0; i <= turns * 10; i++) { const t = i / turns / 10, q = i / 10 * 2 * PI, p = A.clone().addScaledVector(d, t).addScaledVector(u, Math.cos(q) * R).addScaledVector(w, Math.sin(q) * R); p.y -= Math.sin(t * PI) * 0.05; pts.push(p); } return add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 16, r, 5), m); },
    // grup orientat cap a dins de la cabina: +z local mira al pilot
    side(s, x, y, z, tilt = 0) { const q = new THREE.Group(); q.position.set(s * x, y, z); q.rotation.set(0, -s * PI / 2, 0); q.rotateX(tilt); g.add(q); temp.push(q); return q; },
    at(x, y, z, rx = 0, ry = 0) { const q = new THREE.Group(); q.position.set(x, y, z); q.rotation.set(rx, ry, 0); g.add(q); temp.push(q); return q; },
    screw(x, y, z, p = g, r = 0.0032) { K.cyl(r, 0.0016, M.steel, x, y, z, p, PI / 2, 0, 0, r, 12); K.add(new THREE.BoxGeometry(r * 1.5, r * 0.3, 0.0006), M.black, x, y, z + 0.0009, p, 0, 0, (x * 977 + y * 1371) % 3); },
    plate(w, h, m, p, d = 0.004) { K.box(w, h, d, m, 0, 0, 0, p); for (const a of [-1, 1]) for (const b of [-1, 1]) K.screw(a * (w / 2 - 0.007), b * (h / 2 - 0.007), d / 2 + 0.0006, p); },
    toggle(x, y, p, up = true, guard) { K.cyl(0.0062, 0.0035, M.steel, x, y, 0.0035, p, PI / 2, 0, 0, 0.0062, 6); K.cyl(0.0018, 0.017, M.steel, x, y + (up ? 0.0035 : -0.0035), 0.0115, p, PI / 2 + (up ? -0.42 : 0.42), 0, 0, 0.0027, 10); if (guard) { for (const s of [-1, 1]) K.box(0.0016, 0.026, 0.014, M.red, x + s * 0.0085, y, 0.008, p); K.box(0.0186, 0.02, 0.0018, M.red, x, y + 0.004, 0.0155, p, -0.18); } },
    knob(x, y, p, r = 0.009, a = 0, m = M.knob) { K.cyl(r, 0.012, m, x, y, 0.008, p, PI / 2, 0, 0, r * 1.06, 14); K.cyl(r * 1.35, 0.003, M.black, x, y, 0.003, p, PI / 2); K.add(new THREE.BoxGeometry(r * 0.22, r * 0.95, 0.0008), M.nm, x - Math.sin(a) * r * 0.45, y + Math.cos(a) * r * 0.45, 0.0146, p, 0, 0, a); },
    breaker(x, y, p, out) { K.cyl(0.0046, 0.003, M.steel, x, y, 0.003, p, PI / 2, 0, 0, 0.0046, 6); K.cyl(0.0033, out ? 0.011 : 0.007, M.knob, x, y, 0.0065, p, PI / 2, 0, 0, 0.0033, 10); if (out) K.cyl(0.0034, 0.0014, M.nm, x, y, 0.007, p, PI / 2); },
    label(t, w, h, x, y, z, p = g, o) { const q = placard(Array.isArray(t) ? t : [t], w, h, o); q.position.set(x, y, z); p.add(q); return q; },
    clamp(x, y, z, r) { K.box(r * 0.8, r * 3, r * 1.4, M.steel, x, y, z); },
    done() { g.updateMatrixWorld(true); for (const q of temp) { for (const c of [...q.children]) g.attach(c); g.remove(q); } },
  }; return K;
}
export const plain = { bg: '#111315', line: false };

export function mustangKit(g, M) {
  const K = kit(g, M), { box, cyl, pipe, side, at, label } = K, wx = 0.386;
  // estructura vista: llistons, reblons i mampara
  for (const s of [-1, 1]) {
    for (const y of [0.405, 0.17, -0.1]) box(0.012, 0.022, 1.42, M.dgreen, s * 0.396, y, 0.30);
    for (const y of [0.412, 0.398, 0.177, 0.163]) for (let i = 0; i < 40; i++) K.add(new THREE.SphereGeometry(0.0024, 6, 4), M.green, s * 0.3895, y, -0.38 + i * 0.035);
    // feixos de cables amb brides
    const c = s < 0 ? [[0.352, 0.0048], [0.340, 0.0036], [0.331, 0.0036]] : [[0.448, 0.005], [0.437, 0.0036], [0.428, 0.003], [0.420, 0.003]];
    for (const [y, r] of c) pipe([[s * 0.375, y - 0.03, -0.55], [s * 0.384, y, -0.3], [s * 0.384, y + 0.002, 0.1], [s * 0.384, y - 0.004, 0.6], [s * 0.36, y - 0.02, 0.98]], r, y > 0.44 ? M.steel : M.black);
    for (let i = 0; i < 6; i++) box(0.012, 0.045, 0.011, M.steel, s * 0.386, c[1][0] + 0.002, -0.22 + i * 0.2);
    pipe([[s * 0.33, 0.52, -0.5], [s * 0.372, 0.515, -0.25], [s * 0.378, 0.51, 0.3], [s * 0.36, 0.5, 0.95]], 0.0085, M.steel); // carril de la cúpula
  }
  // --- esquerra: caixa de compensadors, radiadors i mapes
  { const p = side(-1, wx - 0.02, 0.09, 0.27); box(0.30, 0.15, 0.035, M.black, 0, 0, -0.02, p); for (const a of [-1, 1]) for (const b of [-1, 1]) K.screw(a * 0.14, b * 0.065, -0.002, p); label(['ELEVATOR TAB', 'NOSE UP — DOWN'], 0.066, 0.022, 0.08, 0.060, -0.0015, p); label(['RUDDER TAB', 'L — R'], 0.052, 0.02, -0.075, -0.052, -0.0015, p); }
  { const p = side(-1, wx - 0.004, 0.265, 0.27, -0.12); K.plate(0.20, 0.078, M.black, p); ['COOLANT', 'OIL RAD', 'FLUOR', 'LANDING'].forEach((t, i) => { K.toggle(-0.072 + i * 0.048, 0.006, p, i !== 2, i < 1); label(t, 0.04, 0.0085, -0.072 + i * 0.048, -0.021, 0.0026, p, plain); }); label('AUTO · OPEN · CLOSE', 0.09, 0.0085, -0.05, 0.031, 0.0026, p, plain); }
  { const p = side(-1, wx, -0.06, 0.52, -0.1); box(0.24, 0.2, 0.03, M.belt, 0, 0, 0.004, p); box(0.24, 0.05, 0.036, M.belt, 0, 0.078, 0.006, p); for (const a of [-0.07, 0.07]) cyl(0.006, 0.004, M.steel, a, 0.06, 0.026, p, PI / 2); box(0.19, 0.03, 0.012, M.paper, 0.0, 0.108, 0.002, p, 0, 0, 0.03); label(['MAPS · CHECK LIST'], 0.09, 0.014, 0, -0.03, 0.0205, p, { bg: '#6d6747', fg: '#1a1a14', line: false }); }
  { const p = side(-1, wx - 0.002, 0.045, -0.13); label(['LANDING GEAR', 'UP', 'DOWN'], 0.055, 0.045, -0.055, 0.02, 0.004, p); label(['FLAPS', '0 10 20 30 40 50'], 0.075, 0.024, -0.33, 0.115, 0.004, p); }
  // --- dreta: quadre elèctric, regulador d'oxigen i ràdio
  { const p = side(1, wx - 0.012, 0.30, -0.16, -0.1); box(0.215, 0.135, 0.03, M.black, 0, 0, -0.016, p); K.plate(0.215, 0.135, M.panel, p); label('CIRCUIT BREAKERS', 0.085, 0.0095, 0, 0.056, 0.0026, p, plain); for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) K.breaker(-0.084 + i * 0.021, 0.038 - r * 0.021, p, r === 1 && i === 6); ['BATT', 'GEN', 'PITOT', 'POS LT', 'RECOG'].forEach((t, i) => { K.toggle(-0.08 + i * 0.04, -0.033, p, i !== 4, i === 1); label(t, 0.032, 0.0085, -0.08 + i * 0.04, -0.056, 0.0026, p, plain); }); }
  { const p = side(1, wx - 0.03, -0.02, -0.18); box(0.13, 0.15, 0.06, M.dgreen, 0, 0, -0.01, p); cyl(0.036, 0.012, M.black, 0, 0.02, 0.024, p, PI / 2); cyl(0.031, 0.004, M.nm, 0, 0.02, 0.0305, p, PI / 2); box(0.003, 0.024, 0.002, M.red, 0.004, 0.03, 0.0335, p, 0, 0, -0.5); label(['OXYGEN', 'AUTO-MIX  ON · OFF'], 0.09, 0.022, 0, -0.05, 0.0206, p); K.knob(0.045, -0.02, p, 0.011, 1, M.red); }
  K.hose([[0.335, -0.09, -0.16], [0.335, -0.21, -0.05], [0.31, -0.2, 0.15], [0.27, -0.02, 0.34], [0.23, 0.06, 0.46]], 0.0135, M.rubber); cyl(0.017, 0.03, M.steel, 0.335, -0.09, -0.165);
  { const p = side(1, 0.337, 0.24, 0.08); label(['RADIO SET', 'A   B   C   D'], 0.07, 0.022, -0.02, 0.055, 0.004, p); label('OFF · T · R · REM', 0.09, 0.011, 0, -0.075, 0.004, p, plain); K.knob(0.06, 0.02, p, 0.012, 0.7); K.knob(0.06, -0.018, p, 0.009, -0.6); }
  pipe([[0.345, 0.155, 0.1], [0.35, 0.04, 0.12], [0.37, -0.06, 0.2], [0.38, -0.2, 0.25]], 0.006, M.black); pipe([[0.345, 0.155, 0.13], [0.352, 0.06, 0.16], [0.374, -0.04, 0.24], [0.382, -0.2, 0.3]], 0.0045, M.black);
  { const p = side(1, 0.35, 0.375, 0.3); cyl(0.052, 0.006, M.black, 0, 0, -0.004, p, PI / 2, 0, 0, 0.052, 32); label(['CANOPY', 'PULL TO RELEASE'], 0.066, 0.02, 0, -0.068, 0.0, p, { bg: '#7a120d', fg: '#f3ead2' }); }
  { const p = side(1, wx, 0.08, 0.5); label(['TYPE P-51D-25-NA', 'MATRÍCULA EC-P51', 'INGLEWOOD, CALIF.', 'FUEL 100/130 OCTANE'], 0.12, 0.075, 0, 0, 0.004, p, { bg: '#a9abaa', fg: '#1d2022' }); box(0.2, 0.13, 0.05, M.belt, -0.01, -0.17, 0.0, p); label('FIRST AID', 0.08, 0.02, -0.01, -0.16, 0.0262, p, { bg: '#6d6747', fg: '#7c1410', line: false }); }
  // --- quadre d'instruments: juntes, cargols i làmpades de braç
  { const p = at(0, 0.36, -0.36, -0.12); for (const [x, y] of [[-0.362, -0.195], [0.362, -0.195], [-0.372, 0.03], [0.372, 0.03], [-0.2, 0.153], [0.2, 0.153], [0, 0.166], [-0.12, -0.196], [0.12, -0.196], [-0.29, 0.105], [0.3, 0.115]]) { cyl(0.0085, 0.003, M.rubber, x, y, 0.0015, p, PI / 2); K.screw(x, y, 0.0038, p, 0.0046); } for (const s of [-1, 1]) box(0.0014, 0.24, 0.0008, M.gap, s * 0.112 - 0.004, -0.09 + 0.0, 0.0003, p); box(0.32, 0.0014, 0.0008, M.gap, 0, 0.0265, 0.0003, p); label(['MAX DIVE 505 MPH', 'GEAR 170 · FLAPS 165'], 0.066, 0.021, 0.02, -0.148, 0.0015, p); label('SPIN: STICK FWD, OPP. RUDDER', 0.1, 0.0095, -0.18, -0.178, 0.0012, p, plain); }
  for (const s of [-1, 1]) { pipe([[s * 0.384, 0.40, 0.03], [s * 0.374, 0.47, 0.02], [s * 0.362, 0.50, -0.01]], 0.0045, M.black); cyl(0.0095, 0.045, M.black, s * 0.356, 0.505, -0.035, g, PI / 2, 0, 0, 0.012); cyl(0.0125, 0.004, M.red, s * 0.356, 0.505, -0.058, g, PI / 2); }
  // --- visor K-14: cos fos, lents, tambor d'abast i suport
  { const p = at(0, 0.61, -0.42); box(0.155, 0.035, 0.13, M.black, 0.005, -0.018, 0, p); box(0.06, 0.05, 0.11, M.panel, -0.052, 0.022, -0.002, p); cyl(0.034, 0.018, M.black, 0.02, 0.006, 0.0, p, 0, 0, 0, 0.037, 32); cyl(0.0255, 0.0025, M.lens, 0.02, 0.0165, 0, p, 0, 0, 0, 0.0255, 32); cyl(0.016, 0.02, M.knob, -0.09, 0.018, 0.01, p, 0, 0, PI / 2, 0.016, 16); for (const s of [-1, 1]) box(0.003, 0.09, 0.012, M.black, 0.015 + s * 0.045, 0.05, -0.02, p, -0.75); label(['K-14A', 'GYRO · FIXED'], 0.045, 0.014, -0.052, 0.022, 0.0535, p, plain); pipe([[0.06, -0.02, 0.05], [0.09, -0.05, 0.06], [0.1, -0.09, 0.03]], 0.005, M.black); }
  // --- terra de fusta, taloneres i desgast
  for (let i = 0; i < 7; i++) box(0.098, 0.012, 1.0, M.wood, -0.306 + i * 0.102, -0.346, 0.16); for (const s of [-1, 1]) { box(0.115, 0.006, 0.42, M.metal, s * 0.17, -0.337, -0.22); for (let i = 0; i < 6; i++) box(0.10, 0.004, 0.007, M.steel, s * 0.17, -0.333, -0.38 + i * 0.06); }
  // --- seient: galeres, sivella i coixins cosits
  for (const s of [-1, 1]) { box(0.03, 0.17, 0.42, M.dgreen, s * 0.225, -0.11, 0.52); pipe([[s * 0.2, 0.44, 0.80], [s * 0.21, 0.1, 0.74], [s * 0.22, -0.18, 0.7]], 0.011, M.steel); box(0.046, 0.007, 0.26, M.belt, s * 0.12, -0.135, 0.46, g, 0, s * 0.55, s * -0.1); box(0.05, 0.01, 0.034, M.steel, s * 0.075, -0.128, 0.385, g, 0, s * 0.55); }
  for (let i = 0; i < 3; i++) box(0.40, 0.012, 0.004, M.black, 0, 0.0 + i * 0.13, 0.722 + i * 0.018, g, -0.14); box(0.07, 0.012, 0.05, M.steel, 0, -0.128, 0.36);
  K.done();
}

export function tomcatKit(g, M, P, TILT) {
  const K = kit(g, M), { box, cyl, pipe, side, at, label } = K;
  // --- quadre: juntes entre subquadres, cargols quart de volta i botoneres dels tubs
  { const p = at(...P, TILT); for (const [x, y, w, h] of [[-0.133, 0.02, 0.0014, 0.37], [0.133, 0.02, 0.0014, 0.37], [-0.287, -0.045, 0.30, 0.0014], [0.29, -0.020, 0.31, 0.0014], [0.225, 0.095, 0.0014, 0.21]]) box(w, h, 0.0008, M.gap, x, y, 0.0003, p); for (const s of [-1, 1]) for (const [x, y] of [[0.425, 0.11], [0.425, -0.11], [0.143, 0.2], [0.143, -0.165], [0.33, 0.182], [0.128, -0.36], [0.143, 0.02]]) K.screw(s * x, y, 0.0014, p, 0.0038);
    for (const [y, L] of [[0.098, ['A/A', 'A/G', 'CRUISE', 'LDG', 'T.O.']], [-0.125, ['NAV', 'TID', 'ECM', 'CRS', 'HDG']]]) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { box(0.0065, 0.013, 0.006, i === 3 && s < 0 && y > 0 ? M.lit : M.knob, s * 0.0985, y - 0.066 + i * 0.033, 0.018, p); if (s > 0) label(L[i], 0.017, 0.0055, 0.1125, y - 0.066 + i * 0.033, 0.0014, p, { bg: '#3f3e3a', fg: '#dfe2da', line: false }); }
    box(0.16, 0.05, 0.008, M.black, 0, -0.285, 0.003, p); ['VDI', 'HSD', 'HUD', 'ECM'].forEach((t, i) => { K.knob(-0.057 + i * 0.038, -0.278, p, 0.0085, i * 0.9 - 1); label(t, 0.03, 0.007, -0.057 + i * 0.038, -0.301, 0.0076, p, plain); }); box(0.16, 0.04, 0.008, M.black, 0, -0.342, 0.003, p); ['ARM', 'JETT', 'GND'].forEach((t, i) => { K.toggle(-0.045 + i * 0.045, -0.338, p, i !== 2, i < 2); label(t, 0.03, 0.007, -0.045 + i * 0.045, -0.358, 0.0076, p, plain); });
    label(['MAX 777 KIAS · GEAR 280 · FLAPS 225'], 0.12, 0.0085, -0.29, -0.052, 0.0012, p, plain); }
  // --- laterals: feixos, tèrmics, anses i butxaques
  for (const s of [-1, 1]) {
    for (const [y, r] of [[0.625, 0.006], [0.611, 0.0045], [0.600, 0.0045], [0.590, 0.0035]]) pipe([[s * 0.44, y - 0.04, -5.6], [s * 0.545, y, -5.3], [s * 0.548, y, -4.8], [s * 0.548, y - 0.003, -4.2], [s * 0.53, y - 0.03, -3.9]], r, r > 0.005 ? M.steel : M.black); for (let i = 0; i < 6; i++) box(0.012, 0.055, 0.012, M.steel, s * 0.55, 0.607, -5.25 + i * 0.2);
    for (let i = 0; i < 9; i++) box(0.01, 0.2, 0.018, M.grey, s * 0.558, 0.54, -5.2 + i * 0.15); for (let i = 0; i < 34; i++) K.add(new THREE.SphereGeometry(0.0026, 6, 4), M.grey, s * 0.552, 0.50, -5.25 + i * 0.036);
    pipe([[s * 0.47, 0.70, -5.18], [s * 0.45, 0.75, -5.16], [s * 0.45, 0.75, -5.02], [s * 0.47, 0.70, -5.0]], 0.0085, M.yel); // anses de la vora
    pipe([[s * 0.52, 0.71, -5.36], [s * 0.53, 0.7, -4.6], [s * 0.53, 0.7, -4.0]], 0.011, M.rubber); // junta de pressurització
  }
  { const p = side(1, 0.545, 0.535, -4.62, -0.12); K.plate(0.30, 0.085, M.black, p); for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) K.breaker(-0.132 + i * 0.024, 0.022 - r * 0.022, p, r === 2 && i === 4); }
  { const p = side(-1, 0.545, 0.545, -4.66, -0.12); K.plate(0.2, 0.07, M.black, p); label(['EMERG FLT HYD', 'LOW · OFF · HIGH'], 0.08, 0.02, -0.045, 0.012, 0.0026, p); K.toggle(0.05, 0.0, p, true, true); }
  { const p = side(1, 0.535, 0.585, -5.02, -0.1); box(0.13, 0.05, 0.02, M.black, 0, 0, 0, p); for (let i = 0; i < 6; i++) box(0.0125, 0.024, 0.026, i % 2 ? M.black : M.yel, -0.032 + i * 0.0125, 0, 0.018, p); label('CANOPY JETTISON', 0.1, 0.0095, 0, -0.018, 0.0105, p, { bg: '#d9aa18', fg: '#101010', line: false }); }
  // --- consoles: manetes i peus de quadre amb text il·luminable
  for (const s of [-1, 1]) { box(0.012, 0.018, 1.02, M.grey, s * 0.29, 0.462, -4.78); for (let i = 0; i < 7; i++) for (const a of [-0.098, 0.098]) cyl(0.0032, 0.0024, M.steel, s * 0.415 + a, 0.4695, -5.14 + i * 0.142, g, 0, 0, 0, 0.0032, 10); }
  K.hose([[-0.35, 0.44, -4.36], [-0.27, 0.46, -4.42], [-0.2, 0.36, -4.45], [-0.13, 0.33, -4.38]], 0.016, M.rubber); K.hose([[-0.37, 0.44, -4.3], [-0.28, 0.42, -4.31], [-0.2, 0.3, -4.36], [-0.16, 0.25, -4.33]], 0.012, M.cush);
  // làmpada de braç amb cable en espiral
  cyl(0.013, 0.055, M.black, 0.5, 0.735, -4.92, g, 1.1, 0, 0.5, 0.017); cyl(0.0145, 0.005, M.red, 0.487, 0.722, -4.945, g, 1.1, 0, 0.5); K.coil([0.51, 0.72, -4.90], [0.53, 0.62, -4.68], 13, 0.009, 0.0022, M.black);
  // --- pantalla antienlluernament: costura i cargols; suport de l'HUD
  { const p = at(0, 1.022, -5.47); for (const s of [-1, 1]) { box(0.012, 0.055, 0.17, M.panel, s * 0.088, 0, 0, p); K.screw(s * 0.06, 0.0, 0.0815, p); } label(['AN/AVA-12', 'HUD'], 0.05, 0.018, 0, -0.002, 0.0812, p, plain); K.knob(0.04, 0.0, p.children.length ? at(0, 1.022, -5.389) : p, 0.008, 0.5); }
  // --- seient: coixí, arnès i nansa
  for (const s of [-1, 1]) { box(0.05, 0.2, 0.46, M.panel, s * 0.225, 0.12, -4.5); box(0.045, 0.007, 0.24, M.belt, s * 0.11, 0.218, -4.55, g, 0, s * 0.5); box(0.05, 0.012, 0.036, M.steel, s * 0.07, 0.224, -4.625, g, 0, s * 0.5); box(0.03, 0.03, 0.09, s > 0 ? M.yel : M.panel, s * 0.225, 0.235, -4.62); }
  // genollera amb la llista de comprovació
  { const p = at(0.155, 0.30, -4.86, -PI / 2 + 0.25, 0); p.rotateZ(-0.1); label(['CV LAUNCH', '1 GEAR DOWN', '2 FLAPS FULL', '3 WINGS 20°', '4 TRIM SET', '5 MIL / ZONE 5', '6 SALUTE'], 0.09, 0.125, 0, 0, 0.004, p, { bg: '#e6e2d2', fg: '#1b1d20', line: false, font: '"Avenir Next Condensed", Arial' }); box(0.1, 0.135, 0.006, M.black, 0, 0, 0, p); box(0.05, 0.012, 0.01, M.steel, 0, 0.062, 0.006, p); }
  K.done();
}
