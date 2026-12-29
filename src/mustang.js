import * as THREE from 'three';
import { finish, occluder } from './finish.js';
// P-51D modelat per codi: superfícies per estacions, superfícies de comandament
// articulades, tren retràctil i acabat d'alumini polit amb línies de panell i reblons.
const V3 = THREE.Vector3, lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => Math.min(b, Math.max(a, v));
export function surf(nu, nv, f, uvf, keep) {
  const p = [], uv = [], ix = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, q = f(u, v); p.push(q[0], q[1], q[2]); const t = uvf ? uvf(u, v, q) : [u, v]; uv.push(t[0], t[1]); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (keep && !keep((i + 0.5) / nu, (j + 0.5) / nv)) continue; const a = j * (nu + 1) + i; ix.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  // costura llisa si la superfície és tancada en u
  const n = g.attributes.normal, P = g.attributes.position; const a = new V3(), b = new V3();
  for (let j = 0; j <= nv; j++) { const i0 = j * (nu + 1), i1 = i0 + nu; if (Math.hypot(P.getX(i0) - P.getX(i1), P.getY(i0) - P.getY(i1), P.getZ(i0) - P.getZ(i1)) < 1e-5) { a.fromBufferAttribute(n, i0).add(b.fromBufferAttribute(n, i1)).normalize(); n.setXYZ(i0, a.x, a.y, a.z); n.setXYZ(i1, a.x, a.y, a.z); } }
  return g;
}
export const spline = (T, z) => { let i = 0; while (i < T.length - 2 && z > T[i + 1][0]) i++; const a = T[Math.max(0, i - 1)], b = T[i], c = T[i + 1], d = T[Math.min(T.length - 1, i + 2)], t = cl((z - b[0]) / (c[0] - b[0]), 0, 1), o = []; for (let k = 1; k < b.length; k++) { const m0 = (c[k] - a[k]) / Math.max(1e-4, c[0] - a[0]) * (c[0] - b[0]), m1 = (d[k] - b[k]) / Math.max(1e-4, d[0] - b[0]) * (c[0] - b[0]), t2 = t * t, t3 = t2 * t; o.push((2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m1); } return o; };
// z, sostre, base, semiamplada, exponent
export const FUS = [[-3.03, 0.385, -0.335, 0.36, 2], [-2.75, 0.43, -0.45, 0.4, 2.15], [-2.2, 0.475, -0.57, 0.435, 2.35], [-1.4, 0.515, -0.67, 0.455, 2.5], [-0.7, 0.575, -0.74, 0.46, 3.0], [-0.42, 0.6, -0.76, 0.46, 4.0], [0, 0.6, -0.78, 0.46, 4.2], [0.9, 0.6, -0.76, 0.45, 4.0], [1.6, 0.555, -0.69, 0.42, 2.9], [2.4, 0.49, -0.56, 0.355, 2.2], [3.2, 0.45, -0.42, 0.28, 2.1], [4.0, 0.415, -0.28, 0.2, 2], [4.7, 0.385, -0.14, 0.13, 2], [5.3, 0.36, -0.01, 0.07, 2], [5.62, 0.34, 0.06, 0.03, 2]];
const Z0 = -3.03, Z1 = 5.62;
const fusPt = (u, v) => { const z = lerp(Z0, Z1, v), [t, b, w, n] = spline(FUS, z), a = u * Math.PI * 2 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), m = b * 0.45 + t * 0.55, hh = s > 0 ? t - m : m - b, e = 2 / (s > 0 ? n * 0.92 : n); return [Math.sign(c) * Math.abs(c) ** e * w, m + Math.sign(s) * Math.abs(s) ** e * hh, z]; };
export const thick = (x, t) => { const q = x ** 0.88; return 5 * t * (0.2969 * Math.sqrt(q) - 0.126 * q - 0.3516 * q * q + 0.2843 * q ** 3 - 0.1036 * q ** 4); };
const wingLE = x => -0.74 + 0.064 * x - 0.30 * cl((1.45 - x) / 1.05, 0, 1) ** 1.3, wingTE = x => 1.90 - 0.1755 * x;
const wingY = x => -0.64 + x * 0.0875;
function foil(st, u, a, b) { // st: {le, te, t, y, x}; u recorre dalt→vora→baix
  const c = st.te - st.le, k = u < 0.5 ? 1 - u * 2 : u * 2 - 1, e = a + (b - a) * (a < 0.01 ? k * k * 0.55 + k * 0.45 : k), y = thick(e, st.t) * c, cam = 0.045 * st.t * 6 * e * (1 - e) * c * (st.cam ?? 1) * 0.35; return [st.le + e * c, cam + (u < 0.5 ? y : -y)];
}
const wSt = x => { const tip = cl((x - 5.35) / 0.29, 0, 1), sh = 1 - Math.sqrt(1 - tip * tip * 0.94), le = wingLE(x), te = wingTE(x), m = lerp(le, te, 0.42); return { le: lerp(le, m, sh), te: lerp(te, m, sh), t: lerp(0.158, 0.118, x / 5.64) * (1 - 0.5 * sh), y: wingY(x), x }; };
const wUV = (s, up, q) => { const x = Math.abs(q[0]) / 5.7, z = (q[2] + 1.1) / 3.1; return [s > 0 ? 0.5 + x * 0.5 : 0.5 - x * 0.5, (up ? 0.5 : 0) + z * 0.5]; };
const wingPart = (s, x0, x1, a, b, n = 12) => surf(28, n, (u, v) => { const x = lerp(x0, x1, v), st = wSt(x), [z, y] = foil(st, u, a, b); return [s * x, st.y + y, z]; }, (u, v, q) => wUV(s, u < 0.5, q));
const cap = (s, x, a, b, fn = wSt, map = (st, z, y) => [s * st.x, st.y + y, z]) => surf(10, 1, (u, v) => { const st = fn(x), k = a + (b - a) * u, q = foil(st, v < 0.5 ? (1 - k) / 2 : (1 + k) / 2, 0, 1); const c = st.te - st.le, y = thick(k, st.t) * c * (v < 0.5 ? 1 : -1); return map(st, st.le + k * c, y); }, () => [0.42, 0.62]);

// ---------- textures ----------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); return [c, x]; }
function skin(w, h, paint, seed) {
  const [cA, A] = canvas(w, h), [cR, R] = canvas(w, h), [cB, B] = canvas(w, h); let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  A.fillStyle = '#c9ccd0'; A.fillRect(0, 0, w, h); R.fillStyle = 'rgb(255,72,255)'; R.fillRect(0, 0, w, h); B.fillStyle = '#808080'; B.fillRect(0, 0, w, h);
  const api = {
    A, R, B, rnd, w, h,
    panel(x, y, pw, ph, tone = rnd()) { const g = 208 + tone * 11 | 0; A.fillStyle = `rgb(${g},${g + 1},${g + 4})`; A.fillRect(x, y, pw, ph); const r = 64 + rnd() * 15 | 0; R.fillStyle = `rgb(255,${r},255)`; R.fillRect(x, y, pw, ph); { const v = rnd() > 0.35, n = (v ? ph : pw) / 3 | 0; for (let i = 0; i < n; i++) { const l = rnd() > 0.5 ? 255 : 90; A.fillStyle = `rgba(${l},${l},${l},${rnd() * 0.05})`; R.fillStyle = `rgba(255,${l > 100 ? 40 : 130},255,${rnd() * 0.12})`; for (const X of [A, R]) v ? X.fillRect(x, y + i * 3 + rnd() * 2, pw, 1 + rnd()) : X.fillRect(x + i * 3 + rnd() * 2, y, 1 + rnd(), ph); } } { const q = B.createRadialGradient(x + pw / 2, y + ph / 2, 0, x + pw / 2, y + ph / 2, Math.max(pw, ph) * 0.6); q.addColorStop(0, `rgba(${rnd() > 0.5 ? 255 : 0},128,128,${rnd() * 0.10})`); q.addColorStop(1, 'rgba(128,128,128,0)'); B.fillStyle = q; B.fillRect(x, y, pw, ph); } api.line(x, y, x + pw, y); api.line(x, y, x, y + ph); api.rivets(x, y, x + pw, y); api.rivets(x, y, x, y + ph); },
    line(a, b, c, d) { for (const [X, col, lw] of [[A, 'rgba(38,40,44,.62)', 1.5], [B, '#3a3a3a', 2]]) { X.strokeStyle = col; X.lineWidth = lw; X.beginPath(); X.moveTo(a, b); X.lineTo(c, d); X.stroke(); } },
    rivets(a, b, c, d) { const L = Math.hypot(c - a, d - b), n = L / 7 | 0, nx = -(d - b) / L * 4, ny = (c - a) / L * 4; for (let i = 1; i < n; i++) for (const k of [1, -1]) { const x = lerp(a, c, i / n) + nx * k, y = lerp(b, d, i / n) + ny * k; A.fillStyle = 'rgba(60,62,66,.35)'; A.fillRect(x, y, 1.4, 1.4); B.fillStyle = '#a2a2a2'; B.fillRect(x, y, 1.6, 1.6); } },
    paint(col, x, y, pw, ph, rough = 120) { A.fillStyle = col; A.fillRect(x, y, pw, ph); R.fillStyle = `rgb(255,${rough},0)`; R.fillRect(x, y, pw, ph); },
    path(col, pts, rough = 120) { for (const [X, c] of [[A, col], [R, `rgb(255,${rough},0)`]]) { X.fillStyle = c; X.beginPath(); pts.forEach((p, i) => X[i ? 'lineTo' : 'moveTo'](p[0], p[1])); X.closePath(); X.fill(); } },
    grime(x, y, len, wd, a = 0.3, col = '30,26,22') { const g = A.createLinearGradient(x, y, x + len, y); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); A.fillStyle = g; A.fillRect(x, y - wd / 2, len, wd); const q = R.createLinearGradient(x, y, x + len, y); q.addColorStop(0, `rgba(255,170,120,${a})`); q.addColorStop(1, 'rgba(255,170,120,0)'); R.fillStyle = q; R.fillRect(x, y - wd / 2, len, wd); },
  };
  paint(api);
  // vel de pols i ratllades fines
  for (let i = 0; i < 900; i++) { A.strokeStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '70,72,78'},${rnd() * 0.07})`; A.lineWidth = 1; const x = rnd() * w, y = rnd() * h; A.beginPath(); A.moveTo(x, y); A.lineTo(x + rnd() * 50 - 10, y + rnd() * 8 - 4); A.stroke(); }
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t; }, r = T(cR);
  return { map: T(cA, 1), roughnessMap: r, metalnessMap: r, bumpMap: T(cB) };
}
const RED = '#c4161c', YEL = '#f6c414';
function fuselageSkin() {
  const W = 4096, H = 2048; // x = longitud, y = angle (0 = panxa, meitat = dors)
  return skin(W, H, k => {
    const X = z => (z - Z0) / (Z1 - Z0) * W, Y = a => a * H;
    const zs = [-3.03, -2.55, -1.75, -0.95, -0.62, 0, 0.55, 1.05, 1.62, 2.15, 2.7, 3.25, 3.8, 4.3, 4.75, 5.2, 5.62], as = [0, 0.09, 0.17, 0.25, 0.33, 0.42, 0.5, 0.58, 0.67, 0.75, 0.83, 0.91, 1];
    for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < as.length - 1; j++) { const o = i % 2 && j % 3 === 1; k.panel(X(zs[i]), Y(as[j]), X(zs[i + 1]) - X(zs[i]), (as[j + 1] - as[j]) * H * (o ? 0.5 : 1)); if (o) k.panel(X(zs[i]), Y((as[j] + as[j + 1]) / 2), X(zs[i + 1]) - X(zs[i]), (as[j + 1] - as[j]) * H * 0.5); }
    // morro: senyera i franja antireflectora
    const n0 = X(-3.03), n1 = X(-2.38); k.paint(YEL, n0, 0, n1 - n0, H, 90); for (let i = 0; i < 4; i++) k.paint(RED, n0 + (n1 - n0) * (0.11 + i * 0.222), 0, (n1 - n0) * 0.111, H, 90); k.paint('#17181a', n1, 0, 6, H);
    k.path('#33382c', [[X(-3.03), Y(0.435)], [X(-0.36), Y(0.39)], [X(-0.36), Y(0.61)], [X(-3.03), Y(0.565)]], 225);
    // sortida de fums
    for (const a of [0.3, 0.7]) { for (let i = 0; i < 6; i++) k.grime(X(-2.25 + i * 0.22), Y(a), W * 0.27, 60 + i * 8, 0.13); k.A.fillStyle = '#2a2725'; k.A.fillRect(X(-2.42), Y(a) - 34, X(-0.98) - X(-2.42), 68); k.R.fillStyle = 'rgb(255,160,160)'; k.R.fillRect(X(-2.42), Y(a) - 34, X(-0.98) - X(-2.42), 68); }
    // matrícula i nom
    const word = (t, z, a, px, col, font, rot, rough) => { for (const [C, c] of [[k.A, col], [k.R, `rgb(255,${rough},0)`]]) { C.save(); C.translate(X(z), Y(a)); C.rotate(rot); C.fillStyle = c; C.font = `${px}px ${font}`; C.textAlign = 'center'; C.textBaseline = 'middle'; C.fillText(t, 0, 0); C.restore(); } };
    for (const [a, rot, m] of [[0.7, 0, 1], [0.3, Math.PI, -1]]) { word('EC', 2.5 - m * 0.44, a, 330, '#14161a', '"DIN Condensed", Impact, Arial', rot, 120); word('P51', 2.5 + m * 0.40, a, 330, '#14161a', '"DIN Condensed", Impact, Arial', rot, 120); shieldP(k, X(1.28), Y(a), 88, rot, 1.1); for (const [t, z, da, s] of [['P-51D-25-NA   EC-P51', -0.55, -0.035, 17], ['SERVICE THIS AIRPLANE WITH GRADE 100/130 FUEL', -0.55, -0.047, 12], ['HOIST HERE', 3.95, 0.02, 18], ['24 V. EXT. POWER', 0.95, -0.06, 15], ['COOLANT', -2.2, 0.075, 15], ['NO PUSH', 4.4, 0.0, 16]]) word(t, z, a - m * da, s * 1.6, '#23262b', '"DIN Condensed", Arial', rot, 120); word('La Moreneta', -1.5, a === 0.7 ? 0.655 : 0.345, 112, RED, '"Snell Roundhand", "Brush Script MT", cursive', rot, 110); }
    // cargols de quart de volta del capó, reixeta perforada i tapes de registre
    for (const a of [0.17, 0.25, 0.42, 0.58, 0.75, 0.83]) for (let z = -2.34; z < -0.66; z += 0.085) { const x = X(z), y = Y(a) + 9; k.A.fillStyle = 'rgba(44,46,50,.75)'; k.A.beginPath(); k.A.arc(x, y, 4.2, 0, 7); k.A.fill(); k.A.fillStyle = 'rgba(225,228,232,.8)'; k.A.fillRect(x - 3, y - 0.7, 6, 1.4); k.B.fillStyle = '#555'; k.B.beginPath(); k.B.arc(x, y, 4.2, 0, 7); k.B.fill(); }
    for (const a of [0.205, 0.795]) for (let i = 0; i < 17; i++) for (let j = 0; j < 7; j++) { const x = X(-2.3) + i * 11 + (j % 2) * 5, y = Y(a) - 33 + j * 11; k.A.fillStyle = '#141517'; k.B.fillStyle = '#222'; k.R.fillStyle = 'rgb(255,200,0)'; for (const C of [k.A, k.B, k.R]) { C.beginPath(); C.arc(x, y, 3.4, 0, 7); C.fill(); } }
    k.grime(X(0.4), Y(0.02), W * 0.5, 260, 0.35); k.grime(X(0.4), Y(0.98), W * 0.5, 260, 0.35);
    for (let i = 0; i < 26; i++) { k.A.strokeStyle = 'rgba(40,42,46,.5)'; const x = X(-2.9 + k.rnd() * 8), y = H * k.rnd(); k.A.strokeRect(x, y, 26 + k.rnd() * 60, 20 + k.rnd() * 36); }
  }, 7);
}
function shieldP(k, x, y, r, rot, sy = 1) { const { A, R } = k; A.save(); A.translate(x, y); A.scale(1, sy); A.rotate(rot); A.fillStyle = '#f2f0e6'; A.beginPath(); A.arc(0, 0, r + 7, 0, 7); A.fill(); A.beginPath(); A.arc(0, 0, r, 0, 7); A.clip(); A.fillStyle = YEL; A.fillRect(-r, -r, 2 * r, 2 * r); A.fillStyle = RED; for (let i = 0; i < 4; i++) A.fillRect(-r + r * 2 * (0.111 + i * 0.222), -r, r * 0.222, 2 * r); A.restore(); R.fillStyle = 'rgb(255,110,0)'; R.beginPath(); R.ellipse(x, y, r + 7, (r + 7) * sy, 0, 0, 7); R.fill(); }
function wingSkin() {
  const W = 4096, H = 2048;
  return skin(W, H, k => {
    const X = x => W / 2 + x / 5.7 * W / 2, Y = (z, up) => (up ? H / 2 : 0) + (z + 1.1) / 3.1 * H / 2;
    for (const up of [0, 1]) {
      const xs = [-5.7, -5.35, -4.5, -3.9, -3.15, -2.5, -1.85, -1.2, -0.5, 0.5, 1.2, 1.85, 2.5, 3.15, 3.9, 4.5, 5.35, 5.7], zs = [-1.1, -0.5, -0.1, 0.35, 0.8, 1.25, 2.0];
      for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) k.panel(X(xs[i]), Y(zs[j], up), X(xs[i + 1]) - X(xs[i]), Y(zs[j + 1], up) - Y(zs[j], up), 0.3 + k.rnd() * 0.6);
      for (const s of [-1, 1]) { // puntes d'ala
        const a = X(s * 4.95), b = X(s * 5.7), x0 = Math.min(a, b), w = Math.abs(b - a); k.paint(YEL, x0, Y(-1.1, up), w, H / 2, 95); for (let i = 0; i < 4; i++) k.paint(RED, x0 + w * (0.11 + i * 0.222), Y(-1.1, up), w * 0.111, H / 2, 95);
        for (let i = 0; i < 3; i++) { k.A.fillStyle = 'rgba(40,42,46,.55)'; k.A.fillRect(X(s * (2.25 + i * 0.22)) - 5, Y(-0.35, up), 10, 24); }
        k.A.strokeStyle = 'rgba(30,32,36,.8)'; k.A.lineWidth = 2; k.A.strokeRect(X(s * 2.6) - 70, Y(-0.2, up), 140, 90); k.A.beginPath(); k.A.arc(X(s * 1.1), Y(0.1, up), 20, 0, 7); k.A.stroke();
      }
      for (const s of [-1, 1]) { // escuts, tapes de munició amb frontisses, taps de combustible i rètols
        shieldP(k, X(s * 3.95), Y(0.34, up), 118, up ? (s > 0 ? 0 : 0) + Math.PI / 2 : -Math.PI / 2); const T = (t, x, z, p) => { k.A.save(); k.A.translate(X(x), Y(z, up)); k.A.rotate(up ? 0 : Math.PI); k.A.fillStyle = '#25282c'; k.A.font = `${p}px "DIN Condensed", Arial`; k.A.textAlign = 'center'; k.A.fillText(t, 0, 0); k.A.restore(); };
        if (up) { for (const z of [-0.02, 0.24]) for (let i = 0; i < 18; i++) { k.A.fillStyle = 'rgba(40,42,46,.6)'; k.A.fillRect(X(s * 2.55) - 100 + i * 12, Y(z, 1), 5, 3); } T('AMMUNITION .50 CAL', s * 2.55, 0.12, 22); T('FUEL 92 U.S. GAL', s * 1.1, 0.22, 20); T('NO STEP', s * 2.1, 1.32, 26); T('NO STEP', s * 4.2, 1.02, 26); T('WALK HERE', s * 0.78, 0.9, 20); }
        else for (let i = 0; i < 3; i++) { k.A.fillStyle = k.B.fillStyle = '#26282b'; for (const C of [k.A, k.B]) { C.fillRect(X(s * (2.25 + i * 0.2)) - 11, Y(0.12, 0), 22, 42); C.fillRect(X(s * (2.25 + i * 0.2)) + 18, Y(0.14, 0), 12, 26); } k.grime(X(s * 2.25), Y(0.25, 0), 4, 90, 0.2); }
        k.grime(X(s * (up ? 1.75 : 1.8)) - 60, Y(up ? 0.3 : -0.1, up), 220, 260, 0.10);
      }
      k.A.fillStyle = 'rgba(34,34,36,.62)'; if (up) { k.A.fillRect(X(-1.0), Y(-0.3, up), X(-0.52) - X(-1.0), Y(1.4, 1) - Y(-0.3, 1)); }
    }
  }, 31);
}
function tailSkin() {
  const W = 1024, H = 1024;
  return skin(W, H, k => { for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) k.panel(i * W / 5, j * H / 5, W / 5, H / 5, 0.3 + k.rnd() * 0.5); }, 77);
}
function rudderSkin() { return skin(512, 1024, k => { k.paint(YEL, 0, 0, 512, 1024, 95); for (let i = 0; i < 4; i++) k.paint(RED, 0, 1024 * (0.111 + i * 0.222), 512, 1024 * 0.111, 95); for (let i = 1; i < 9; i++) k.line(0, i * 113, 512, i * 113); }, 5); }

export class Mustang {
  constructor() {
    const root = this.root = new THREE.Group(), ao = this.ao = root.userData.ao = occluder('p51', `if (abs(p.x) < .425 && p.y < .60 && p.y > -.5 && p.z > -.70 && p.z < 1.08) { float a = mix(.34, .95, smoothstep(-.42, .52, p.y)); a *= mix(.45, 1., max(smoothstep(-.46, -.16, p.z), smoothstep(.12, .40, p.y))); a *= mix(1., .72, smoothstep(.30, .42, abs(p.x)) * smoothstep(.5, .2, p.y)); return p.z < -.37 && p.y > .52 ? 1. : a; } return 1.;`), std = o => finish(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, metalness: 1, roughness: 1, bumpScale: 0.6, ...o }), o.map ? 'skin' : o.metalness === 0 && o.roughness > 0.85 ? 'rubber' : 'metal', ao);
    const mF = std(fuselageSkin()), mW = std(wingSkin()), mT = std(tailSkin()), mR = std(rudderSkin());
    const dark = std({ color: 0x17181a, metalness: 0.3, roughness: 0.7 }), steel = std({ color: 0x9fa4aa, metalness: 1, roughness: 0.32 }), rubber = std({ color: 0x141414, metalness: 0, roughness: 0.9 }), burnt = std({ color: 0x5a4334, metalness: 0.85, roughness: 0.55 }), zinc = std({ color: 0x6d7440, metalness: 0.1, roughness: 0.75 });
    this.mats = { mF, mW, dark, steel };
    const add = (g, m, parent = root) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; parent.add(q); return q; };
    // --- fuselatge (amb obertura de cabina)
    add(surf(56, 96, fusPt, (u, v) => [v, u], (u, v) => { const z = lerp(Z0, Z1, v), p = fusPt(u, v); return !(z > -0.42 && z < 1.0 && p[1] > 0.535 && Math.abs(p[0]) < 0.385); }), mF);
    // --- con de l'hèlix i cub
    const prop = this.prop = new THREE.Group(); prop.position.set(0, 0.025, -3.05); root.add(prop);
    const spin = std({ color: 0xc4161c, metalness: 0, roughness: 0.28 });
    add(new THREE.LatheGeometry(Array.from({ length: 18 }, (_, i) => { const t = i / 17; return new THREE.Vector2(0.362 * Math.sqrt(Math.max(0, 1 - (t) ** 2.15)) + 0.0001, t * 0.62); }), 40).rotateX(-Math.PI / 2), spin, prop);
    add(new THREE.CircleGeometry(0.36, 32), dark, prop);
    const bladeM = std({ color: 0x15161a, metalness: 0.2, roughness: 0.42 }), tipM = std({ color: 0xe8b21a, metalness: 0, roughness: 0.5 });
    this.blades = []; const bl = (r0, r1) => surf(16, 22, (u, v) => { const r = lerp(r0, r1, v), k = (r - 0.3) / 1.4, ch = (k < 0.22 ? lerp(0.17, 0.33, cl(k / 0.16, 0, 1)) : lerp(0.33, 0.24, (k - 0.22) / 0.78)) * (k > 0.93 ? Math.sqrt(Math.max(0.02, 1 - ((k - 0.93) / 0.072) ** 2)) : 1), tw = lerp(0.62, -0.22, Math.sqrt(cl(k, 0, 1))), a = u * Math.PI * 2, th = lerp(0.36, 0.07, cl(k * 2.4, 0, 1)) * ch, cx = Math.cos(a) * ch / 2, cy = Math.sin(a) * th / 2; return [cx * Math.cos(tw) - cy * Math.sin(tw), r, cx * Math.sin(tw) + cy * Math.cos(tw)]; });
    for (let i = 0; i < 4; i++) { const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; const b = new THREE.Group(); add(bl(0.28, 1.6), bladeM, b); add(bl(1.6, 1.702), tipM, b); b.position.z = -0.17; arm.add(b); prop.add(arm); this.blades.push(b); }
    // disc de moviment
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1.72, 72), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { a: { value: 0 }, ph: { value: 0 }, L: { value: new THREE.Color() } }, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 p; uniform float a, ph; uniform vec3 L; void main(){ float r = length(p) / 1.7, t = atan(p.y, p.x); float b = .5 + .5 * cos(4. * t + ph); b = pow(b, 3.); float k = smoothstep(.2, .3, r) * smoothstep(1.01, .985, r); float A = a * k * mix(.05, .17, b) * (1.25 - .5 * r); vec3 c = mix(vec3(.02), vec3(.75, .52, .06), smoothstep(.935, .945, r)); gl_FragColor = vec4(c * L * A + L * A * .10 * b, A); }' }));
    this.disc.position.set(0, 0.025, -3.22); this.disc.renderOrder = 20; root.add(this.disc);
    // --- presa del carburador i tubs d'escapament
    add(surf(20, 4, (u, v) => { const a = u * 6.2832; return [Math.cos(a) * 0.135 * (1 + v * 0.35), -0.40 - v * 0.02 + Math.sin(a) * 0.075, -3.02 + v * 0.75]; }), mF); add(new THREE.CircleGeometry(0.1, 20).scale(1.25, 0.65, 1).rotateY(Math.PI), dark).position.set(0, -0.4, -2.99);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const e = add(surf(12, 6, (u, v) => { const a = u * 6.2832, bend = v * v * 0.09, r = 1 - v * 0.12; return [s * (0.40 + v * 0.10 - bend * 0.15) + Math.cos(a) * 0.028 * r, 0.115 + Math.sin(a) * 0.052 * r, v * 0.13 + bend * 0.6]; }), burnt); e.position.z = -2.28 + i * 0.222; const h = add(new THREE.CircleGeometry(0.036, 10), dark); h.position.set(s * 0.487, 0.115, -2.28 + i * 0.222 + 0.181); }
    for (const s of [-1, 1]) { // carenat d'acer dels tubs d'escapament
      for (const [y, h] of [[0.187, 0.016], [0.045, 0.016]]) { const q = add(new THREE.CapsuleGeometry(0.011, 1.36, 4, 10).rotateX(Math.PI / 2), steel); q.position.set(s * 0.437, y, -1.70); } for (const z of [-2.39, -1.0]) add(new THREE.CapsuleGeometry(0.011, 0.12, 4, 10), steel).position.set(s * 0.434, 0.116, z); }
    this.stacks = [-1, 1].map(s => new V3(s * 0.56, 0.115, -1.6));
    // --- ales
    this.flaps = []; this.ailerons = []; const H = 0.76;
    const hinge = (s, x0, x1, a, mk) => { const g = new THREE.Group(), p0 = wSt(x0), p1 = wSt(x1), y0 = p0.y - 0.01, z0 = lerp(p0.le, p0.te, a) + 0.03, y1 = p1.y - 0.01, z1 = lerp(p1.le, p1.te, a) + 0.03; g.position.set(s * x0, y0, z0); const ax = new V3(s * (x1 - x0), y1 - y0, z1 - z0).normalize().multiplyScalar(s); for (const m of mk) { m.geometry.translate(-s * x0, -y0, -z0); g.add(m); } root.add(g); return { g, ax }; };
    const mesh = (g, m) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; return q; };
    for (const s of [-1, 1]) {
      add(wingPart(s, 0, 5.64, 0, H, 48), mW); add(cap(s, 5.639, 0, 1), mW);
      add(surf(1, 24, (u, v) => { const st = wSt(lerp(0.3, 5.5, v)), y = thick(H, st.t) * (st.te - st.le) * (u ? 1 : -1); return [s * st.x, st.y + y, lerp(st.le, st.te, H)]; }), dark);
      add(wingPart(s, 0, 0.52, H, 1, 3), mW); add(wingPart(s, 5.32, 5.64, H, 1, 6), mW);
      this.flaps.push(hinge(s, 0.53, 3.12, H, [mesh(wingPart(s, 0.53, 3.12, H + 0.003, 1, 8), mW), mesh(cap(s, 0.53, H, 1), mW), mesh(cap(s, 3.12, H, 1), mW)]));
      this.ailerons.push(hinge(s, 3.14, 5.31, H, [mesh(wingPart(s, 3.14, 5.31, H + 0.003, 1, 8), mW), mesh(cap(s, 3.14, H, 1), mW), mesh(cap(s, 5.31, H, 1), mW)]));
      for (let i = 0; i < 3; i++) { const st = wSt(2.25 + i * 0.2); const b = add(new THREE.CylinderGeometry(0.02, 0.026, 0.16, 10).rotateX(Math.PI / 2), dark); b.position.set(s * st.x, st.y + 0.01, st.le + 0.01); }
      // carenat ala-fuselatge
      add(surf(10, 24, (u, v) => { const k = lerp(0.02, 0.93, v), st = wSt(0.44), c = st.te - st.le, y = st.y + thick(k, st.t) * c, z = st.le + k * c, a = u * Math.PI / 2, r = 0.13 * Math.sin(v * Math.PI) ** 0.4 + 0.01; return [s * (0.44 + r * (1 - Math.sin(a))), y + r * (1 - Math.cos(a)) - 0.005, z]; }, (u, v, q) => wUV(s, true, q)), mW);
      // llum de navegació
      const nl = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: s < 0 ? 0xff1a10 : 0x18ff50 })); nl.position.set(s * 5.64, wingY(5.64), 0.05); root.add(nl); (this.nav ||= []).push(nl);
    }
    // tub de Pitot
    const pt = add(new THREE.CylinderGeometry(0.012, 0.016, 0.42, 8).rotateX(Math.PI / 2), steel); pt.position.set(4.3, wingY(4.3) - 0.2, -0.35); add(new THREE.BoxGeometry(0.02, 0.2, 0.07), steel).position.set(4.3, wingY(4.3) - 0.11, -0.2);
    // --- cua
    const tS = x => { const k = x / 1.98, tip = cl((x - 1.78) / 0.2, 0, 1), sh = 1 - Math.sqrt(1 - tip * tip * 0.92), le = 4.34 + 0.27 * k, te = 5.6 - 0.24 * k, m = lerp(le, te, 0.45); return { le: lerp(le, m, sh), te: lerp(te, m, sh), t: 0.1 * (1 - 0.4 * sh), y: 0.335, x, cam: 0 }; };
    const tail = (s, x0, x1, a, b, n) => surf(22, n, (u, v) => { const st = tS(lerp(x0, x1, v)), [z, y] = foil(st, u, a, b); return [s * st.x, st.y + y, z]; }, (u, v, q) => [Math.abs(q[0]) / 2, (q[2] - 4.3) / 1.4]);
    this.elev = new THREE.Group(); this.elev.position.set(0, 0.335, 5.13); root.add(this.elev);
    for (const s of [-1, 1]) { add(tail(s, 0, 1.98, 0, 0.64, 18), mT); add(cap(s, 1.979, 0, 0.64, tS), mT); const e = mesh(tail(s, 0.12, 1.98, 0.645, 1, 14), mT); e.geometry.translate(0, -0.335, -5.13); this.elev.add(e); }
    const fS = y => { const k = (y - 0.2) / 1.55, tip = cl((y - 1.5) / 0.25, 0, 1), sh = 1 - Math.sqrt(1 - tip * tip * 0.9), le = 4.2 + 0.72 * k, te = 6.12 - 0.36 * k, m = 5.45; return { le: lerp(le, m, sh * 0.8), te: lerp(te, m, sh * 0.8), t: 0.095, x: 0, y, cam: 0 }; };
    const HZ = 5.44; const fin = (y0, y1, rud, n) => surf(22, n, (u, v) => { const st = fS(lerp(y0, y1, v)), c = st.te - st.le, h = (HZ - st.le) / c, [z, y] = foil(st, u, rud ? h : 0, rud ? 1 : h); return [y, st.y, z]; }, (u, v, q) => rud ? [(q[2] - HZ) / 0.7, 1 - v] : [(q[2] - 4.1) / 1.4, 1 - v]);
    add(fin(0.25, 1.75, false, 16), mT); const rud = mesh(fin(0.02, 1.75, true, 18), mR); rud.geometry.translate(0, 0, -HZ); this.rudder = new THREE.Group(); this.rudder.position.z = HZ; this.rudder.add(rud); root.add(this.rudder);
    add(surf(8, 14, (u, v) => { const z = lerp(2.75, 4.75, v), top = lerp(0.46, 0.92, v ** 1.7), a = u * Math.PI, w = 0.035 + 0.03 * v; return [Math.cos(a) * w * (1 - Math.sin(a) * 0.5), lerp(0.36, top, Math.sin(a)), z]; }, (u, v) => [v, u]), mT);
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })); tl.position.set(0, 1.2, 5.9); this.rudder.add(tl); tl.position.z -= HZ; this.nav.push(tl);
    // --- túnel del radiador
    const SC = [[0.18, -0.78, -1.05, 0.30], [0.5, -0.74, -1.14, 0.335], [1.1, -0.7, -1.17, 0.34], [1.8, -0.6, -1.08, 0.325], [2.4, -0.5, -0.9, 0.28], [2.85, -0.45, -0.72, 0.22]];
    const sc = (k, i) => surf(28, 22, (u, v) => { const z = lerp(0.18, 2.85, v), [t, b, w] = spline(SC, z), a = u * 6.2832, c = Math.cos(a), s = Math.sin(a), e = 0.62; return [Math.sign(c) * Math.abs(c) ** e * w * k, (t + b) / 2 + Math.sign(s) * Math.abs(s) ** e * (t - b) / 2 * k, z + i]; }, (u, v, q) => [(q[2] - Z0) / (Z1 - Z0), 0.05 + 0.06 * Math.sin(u * 6.28)]);
    add(sc(1, 0), mF); add(sc(0.93, 0.004), dark); add(surf(28, 2, (u, v) => { const [t, b, w] = spline(SC, 0.18), k = lerp(1, 0.93, v), a = u * 6.2832, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** 0.62 * w * k, (t + b) / 2 + Math.sign(s) * Math.abs(s) ** 0.62 * (t - b) / 2 * k, 0.18 - Math.sin(v * Math.PI) * 0.015]; }), steel);
    const rd = add(new THREE.PlaneGeometry(0.58, 0.32), zinc); rd.position.set(0, -0.93, 0.75); this.radFlap = new THREE.Group(); this.radFlap.position.set(0, -0.9, 2.4); add(new THREE.BoxGeometry(0.5, 0.02, 0.55).translate(0, 0, 0.27), mF, this.radFlap); root.add(this.radFlap);
    // --- tren principal i roda de cua
    this.gear = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * 1.82, -0.52, -0.62); root.add(g); const leg = new THREE.Group(); g.add(leg);
      add(new THREE.CylinderGeometry(0.062, 0.062, 0.62, 16).translate(0, -0.31, 0), std({ color: 0xb8bcc0, metalness: 0.8, roughness: 0.4 }), leg); const pist = new THREE.Group(); leg.add(pist); add(new THREE.CylinderGeometry(0.043, 0.043, 0.6, 16).translate(0, -0.8, 0), std({ color: 0xe8ecf0, roughness: 0.08 }), pist);
      const wh = new THREE.Group(); wh.position.set(-s * 0.13, -1.12, -0.2); pist.add(wh); add(new THREE.TorusGeometry(0.235, 0.105, 14, 40).rotateY(Math.PI / 2), rubber, wh); add(new THREE.CylinderGeometry(0.17, 0.17, 0.13, 28).rotateZ(Math.PI / 2), steel, wh); for (let i = 0; i < 6; i++) { const h = add(new THREE.CylinderGeometry(0.028, 0.028, 0.14, 8).rotateZ(Math.PI / 2), dark, wh); h.position.set(0, Math.cos(i * 1.047) * 0.1, Math.sin(i * 1.047) * 0.1); }
      add(new THREE.BoxGeometry(0.2, 0.05, 0.07), steel, pist).position.set(-s * 0.06, -1.1, -0.1); add(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 8).rotateX(Math.PI / 2), steel, pist).position.set(0, -1.08, -0.1);
      for (let i = 0; i < 2; i++) { const l = add(new THREE.BoxGeometry(0.05, 0.26, 0.018), steel, leg); l.position.set(0, -0.74 - i * 0.2, 0.12 - i * 0); l.rotation.x = i ? 0.45 : -0.45; }
      add(surf(8, 8, (u, v) => [s * (0.09 + 0.035 * Math.sin(u * 3.14)), -0.02 - v * 1.02, (u - 0.5) * lerp(0.46, 0.34, v)], (u, v) => [0.55 + v * 0.1, 0.1 + u * 0.1]), mW, leg);
      // compàs de torsió, latiguillo del fre i argolles
      { const tb = pts => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(...p))), 24, 0.008, 6); add(tb([[s * 0.05, -0.1, 0.06], [s * 0.066, -0.45, 0.075], [s * 0.05, -0.72, 0.12], [s * 0.0, -0.98, 0.06], [-s * 0.08, -1.1, -0.1]]), rubber, leg); for (const y of [-0.14, -0.36, -0.58]) add(new THREE.TorusGeometry(0.066, 0.008, 6, 20).rotateX(Math.PI / 2), steel, leg).position.y = y; add(new THREE.CylinderGeometry(0.058, 0.058, 0.05, 18), dark, leg).position.y = -0.62; }
      add(surf(1, 1, (u, v) => [s * lerp(-1.2, 0.05, v), 0.0, lerp(-0.28, 0.3, u)]), dark, g).position.y = -0.015; const inner = new THREE.Group(); inner.position.set(-s * 1.42, -0.06, 0); g.add(inner); add(surf(6, 6, (u, v) => [s * u * 0.62, -0.02 * Math.sin(u * 3.14), lerp(-0.3, 0.42, v)], (u, v) => [0.52 + u * 0.05, 0.15 + v * 0.1]), mW, inner);
      return { s, g, leg, pist, wh, inner };
    });
    const tw = this.tw = new THREE.Group(); tw.position.set(0, -0.12, 4.62); root.add(tw); const caster = this.caster = new THREE.Group(); tw.add(caster); add(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 10).translate(0, -0.25, 0), steel, caster); add(new THREE.TorusGeometry(0.11, 0.05, 10, 26).rotateY(Math.PI / 2), rubber, caster).position.set(0, -0.58, 0.1); add(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 16).rotateZ(Math.PI / 2), steel, caster).position.set(0, -0.58, 0.1); add(new THREE.BoxGeometry(0.11, 0.05, 0.16), steel, caster).position.set(0, -0.47, 0.05);
    this.canopy(add, std); this.pa = 0; this.wheelA = 0; this.noShadow = [this.disc, this.glass];
    this.view = { eye: [0, 0.862, 0.36], tilt: -0.085, dist: 13, up: 1.1, wing: [5.0, 0.75, 1.9, 0.62], half: 6.6, sil: 8 };
  }
  canopy(add, std) {
    const glass = this.glass = new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.2, envMapIntensity: 2.6, side: THREE.DoubleSide, depthWrite: false, specularIntensity: 1 });
    const fr = std({ color: 0x3b4034, metalness: 0.2, roughness: 0.6 }), out = std({ color: 0xc2c5c9, metalness: 1, roughness: 0.33 }); const { root } = this;
    const CP = [[-0.12, 1.085, 0.37], [0.15, 1.165, 0.385], [0.5, 1.185, 0.39], [0.9, 1.115, 0.375], [1.3, 0.945, 0.325], [1.65, 0.735, 0.23], [1.95, 0.555, 0.07]];
    const slide = this.slide = new THREE.Group(); root.add(slide); const pt = (u, v) => { const z = lerp(-0.12, 1.95, v), [t, w] = spline(CP, z), a = u * Math.PI, c = Math.cos(a), s = Math.sin(a), e = 0.86; return [Math.sign(c) * Math.abs(c) ** e * w, 0.53 + s ** 0.92 * (t - 0.53), z]; };
    const m = new THREE.Mesh(surf(36, 32, pt), glass); m.renderOrder = 10; slide.add(m);
    const tube = (pts, r, mat, parent = root, closed = false) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(...p)), closed, 'catmullrom', 0.1), pts.length * 6, r, 8, closed); const q = new THREE.Mesh(g, mat); q.castShadow = true; parent.add(q); return q; };
    tube(Array.from({ length: 21 }, (_, i) => pt(i / 20, 0)), 0.013, fr, slide); for (const s of [0, 1]) tube(Array.from({ length: 16 }, (_, i) => { const p = pt(s, i / 15); p[1] += 0.008; return p; }), 0.011, out, slide);
    // parabrisa: vidre blindat frontal i dos laterals
    const A = [-0.175, 0.575, -0.70], B = [0.175, 0.575, -0.70], C = [0.165, 1.055, -0.135], D = [-0.165, 1.055, -0.135]; const quad = (a, b, c, d) => surf(1, 1, (u, v) => { const p = a.map((x, i) => lerp(x, b[i], u)), q = d.map((x, i) => lerp(x, c[i], u)); return p.map((x, i) => lerp(x, q[i], v)); });
    const g1 = new THREE.Mesh(quad(A, B, C, D), glass); g1.renderOrder = 11; root.add(g1);
    const arch = a => { const p = pt(a, 0); return [p[0], p[1], -0.135]; };
    for (const s of [1, -1]) { const lo = [s * 0.175, 0.575, -0.70], hi = [s * 0.165, 1.055, -0.135], k = i => arch(s > 0 ? i * 0.36 : 1 - i * 0.36); const g = new THREE.Mesh(surf(12, 1, (u, v) => { const e = k(u), b = u < 0.03 ? [s * 0.37, 0.53, -0.135] : e, a = [lerp(s * 0.375, lo[0], Math.min(1, u * 1.0)), lerp(0.535, lo[1], u), lerp(-0.135, lo[2], u)], q = lerp(0, 1, v); const p0 = u < 1 ? [lerp(s * 0.375, lo[0], u), 0.535 + 0.04 * u, lerp(-0.135, -0.70, u)] : lo; const top = [lerp(b[0], hi[0], u ** 3), lerp(b[1], hi[1], u ** 3), -0.135]; return p0.map((x, i) => lerp(x, top[i], q)); }), glass); g.renderOrder = 11; root.add(g); tube([lo, hi], 0.01, fr); tube([[s * 0.375, 0.54, -0.12], [s * 0.3, 0.565, -0.42], lo], 0.014, fr); }
    tube([A, B], 0.014, fr); tube([D, [0, 1.075, -0.135], C], 0.016, fr); tube(Array.from({ length: 21 }, (_, i) => { const p = arch(i / 20); return [p[0] * 0.985, p[1] - 0.012, p[2]]; }), 0.013, fr);
    tube([[0, 0.5, 1.75], [0, 0.98, 1.72]], 0.008, out); // antena
  }
  update(ac, dt, light, inside) {
    const s = ac.surf, e = ac.eng, w = e.rpm * 0.479 * Math.PI / 30; this.pa += w * dt; this.prop.rotation.z = -this.pa % 6.2832;
    const blur = cl((e.rpm - 250) / 450, 0, 1); for (const b of this.blades) { b.visible = blur < 0.98; b.rotation.y = -(e.beta - 0.3); } this.disc.visible = blur > 0; const u = this.disc.material.uniforms; u.a.value = blur * (inside ? 0.75 : 1); u.ph.value = this.pa * 0.13 * 4 + performance.now() * 0.02; u.L.value.copy(light);
    this.flaps.forEach((f, i) => f.g.quaternion.setFromAxisAngle(f.ax, s.flap * 0.87)); this.ailerons.forEach((f, i) => f.g.quaternion.setFromAxisAngle(f.ax, (i ? -1 : 1) * s.ail * 0.26));
    this.elev.rotation.x = -(s.elev > 0 ? s.elev * 0.52 : s.elev * 0.35) - ac.ctl.trimP * 0; this.rudder.rotation.y = s.rud * 0.49; this.radFlap.rotation.x = -e.radiator * 0.45;
    const g = s.gear, k = g; this.wheelA += (ac.onGround ? Math.hypot(ac.vel[0], ac.vel[2]) : 0) / 0.34 * dt;
    this.gear.forEach((q, i) => { q.leg.rotation.z = -q.s * (1 - k) * 1.5; q.pist.position.y = Math.min(0.16, ac.comp[i]) * 1; q.wh.rotation.x = -this.wheelA; q.leg.visible = g > 0.01; q.inner.rotation.z = q.s * Math.sin(Math.min(1, Math.max(0, (g < 0.9 ? g * 3 : (1 - g) * 10))) * 1.57) * -1.4; });
    this.tw.rotation.x = -(1 - g) * 1.35; this.tw.position.y = -0.12 + ac.comp[2]; this.caster.rotation.y = ac.onGround ? -ac.ctl.yaw * 0.2 : 0; this.tw.visible = g > 0.02;
    this.slide.position.z += (ac.ctl.canopy * 0.75 - this.slide.position.z) * Math.min(1, dt * 2);
  }
}
