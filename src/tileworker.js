// Genera una rajola completa fora del fil principal: relleu, malla, textura, màscara
// d'aigua i posicions d'arbres i edificis deduïdes de la mateixa ortofoto.
import { toWorld, tileLon, tileLat } from './geo.js';
import { flatten, airportsNear, PLACES } from './airports.js';
import { RallyGeo, joined } from './rallygeo.js';
import { STAGES } from './stages.js';
const N = 64, W = N + 1, TEX = 512;
let has = null, rallyP = null;
const dem = new Map(), DEM_MAX = 48;
const cv = new OffscreenCanvas(256, 256), cx = cv.getContext('2d', { willReadFrequently: true });
const tc = new OffscreenCanvas(TEX, TEX), tx = tc.getContext('2d', { willReadFrequently: true });

function loadDem(z, x, y) {
  const k = `${z}/${x}/${y}`; let p = dem.get(k);
  if (p) { dem.delete(k); dem.set(k, p); return p; }
  p = (async () => {
    const r = await fetch(`/tiles/dem/${k}.png`); if (!r.ok) return null;
    const bm = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    cx.drawImage(bm, 0, 0); bm.close();
    const d = cx.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
    for (let i = 0, j = 0; i < 65536; i++, j += 4) h[i] = d[j] * 256 + d[j + 1] + d[j + 2] / 256 - 32768;
    return h;
  })().catch(() => null);
  dem.set(k, p); if (dem.size > DEM_MAX) dem.delete(dem.keys().next().value);
  return p;
}
async function loadImg(z, x, y) {
  const r = await fetch(`/tiles/img/${z}/${x}/${y}.jpg`); if (!r.ok) return null;
  return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' });
}
// Edificis d'una rajola: hi suma la cota del terreny i en deixa un mapa d'altures per als xocs.
const UNIT = { 16: 0.02, 15: 0.02, 14: 0.04, 13: 0.08 }, TOP = 128;
async function loadCity(z, x, y, H) {
  const r = await fetch(`/tiles/bld/${z}/${x}/${y}.bin`); if (!r.ok) return null; const buf = await r.arrayBuffer(), [nv, ni, np] = new Uint32Array(buf, 0, 3); if (!nv) return null;
  const a = new Int16Array(buf, 12, nv * 4).slice(), b = new Uint8Array(buf, 12 + nv * 8, nv * 4).slice(), I = new Uint32Array(buf, 12 + nv * 12, ni), P = new Int32Array(buf, 12 + nv * 12 + ni * 4, np * 3), i = nv < 65536 ? Uint16Array.from(I) : I.slice(), h = new Float32Array(nv), u = UNIT[z];
  const W0 = (p, q) => toWorld(tileLon(x + p, z), tileLat(y + q, z)), c = W0(0.5, 0.5), e = W0(1, 0.5), f = W0(0.5, 1), ax = (e[0] - c[0]) * 2, az = (e[1] - c[1]) * 2, bx = (f[0] - c[0]) * 2, bz = (f[1] - c[1]) * 2, D = ax * bz - az * bx, m = [bz / D, -bx / D, -az / D, ax / D];
  const at = (X, Z) => { const s = Math.min(N - 0.001, Math.max(0, (X * m[0] + Z * m[1] + 0.5) * N)), t = Math.min(N - 0.001, Math.max(0, (X * m[2] + Z * m[3] + 0.5) * N)), p = s | 0, q = t | 0, k = s - p, l = t - q, o = q * W + p; return (H[o] * (1 - k) + H[o + 1] * k) * (1 - l) + (H[o + W] * (1 - k) + H[o + W + 1] * k) * l; };
  for (let k = 0; k < np; k++) { const y0 = at(P[k * 3] * u, P[k * 3 + 1] * u) / u, end = k + 1 < np ? P[k * 3 + 5] : nv; for (let v = P[k * 3 + 2]; v < end; v++) { h[v] = a[v * 4 + 1] * u; a[v * 4 + 1] = Math.min(32767, a[v * 4 + 1] + y0); } }
  const top = new Float32Array(z >= 15 ? TOP * TOP : 0).fill(-1e4); if (z >= 15) for (let k = 0; k < ni; k += 3) { if (b[i[k] * 4 + 2]) continue; const q = [0, 1, 2].map(j => { const o = i[k + j] * 4, X = a[o] * u, Z = a[o + 2] * u; return [(X * m[0] + Z * m[1] + 0.5) * TOP, (X * m[2] + Z * m[3] + 0.5) * TOP]; }), [A, B, C] = q, d = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(d) < 1e-6) continue; const Y = a[i[k] * 4 + 1] * u, x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]) - 0.5)), x1 = Math.min(TOP - 1, Math.max(A[0], B[0], C[0]) - 0.5), y1 = Math.min(TOP - 1, Math.max(A[1], B[1], C[1]) - 0.5); for (let j = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]) - 0.5)); j <= y1; j++) for (let n = x0; n <= x1; n++) { const px = n + 0.5 - A[0], py = j + 0.5 - A[1], s = (px * (C[1] - A[1]) - py * (C[0] - A[0])) / d, t = (py * (B[0] - A[0]) - px * (B[1] - A[1])) / d; if (s >= 0 && t >= 0 && s + t <= 1) top[j * TOP + n] = Math.max(top[j * TOP + n], Y); } }
  return { a, b, h, i, u, top, m };
}
// Corba que acosta el color de l'ortofoto PNOA al de Sentinel-2 (ajustada amb parelles de rajoles).
const LUT = [[0.9, 1.22, -6], [0.86, 1.2, -7], [0.8, 1.2, -4]].map(([g, p, o]) => Uint8ClampedArray.from({ length: 256 }, (_, i) => (i / 255) ** p * 255 * g + o));
const cl = (v, a, b) => Math.min(b, Math.max(a, v)), rnd = s => { s = Math.imul(s ^ (s >>> 15), 2246822519); s = Math.imul(s ^ (s >>> 13), 3266489917); return ((s ^ (s >>> 16)) >>> 0) / 4294967296; };

async function build({ z, x, y }) {
  // --- relleu
  let dz = Math.max(5, Math.min(12, z - 1));
  const range = d => { const s = 256 * 2 ** (d - z); return [x * s, y * s, s]; };
  const need = d => { const [gx, gy, s] = range(d), e = s / N, a = Math.floor((gx - e * 1.5 - 2) / 256), b = Math.floor((gx + s + e * 1.5 + 2) / 256), c = Math.floor((gy - e * 1.5 - 2) / 256), f = Math.floor((gy + s + e * 1.5 + 2) / 256), o = []; for (let j = c; j <= f; j++) for (let i = a; i <= b; i++) o.push([i, j]); return o; };
  if (dz === 12 && !need(12).every(([i, j]) => has.dem12.has(`${i}/${j}`))) dz = 11;
  const tiles = new Map();
  await Promise.all(need(dz).map(async ([i, j]) => tiles.set(i * 100000 + j, await loadDem(dz, i, j))));
  let lk = -1, lt = null;
  const px = (i, j) => { const a = i >> 8, b = j >> 8, k = a * 100000 + b; if (k !== lk) { lk = k; lt = tiles.get(k); } return lt ? lt[((j & 255) << 8) | (i & 255)] : -60; };
  const cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const [gx, gy, gs] = range(dz);
  const sample = (u, v) => {
    const X = gx + u * gs - 0.5, Y = gy + v * gs - 0.5, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j;
    if (gs / N >= 1.5) return (px(i, j) * (1 - f) + px(i + 1, j) * f) * (1 - g) + (px(i, j + 1) * (1 - f) + px(i + 1, j + 1) * f) * g;
    const r = k => cr(px(i - 1, j + k), px(i, j + k), px(i + 1, j + k), px(i + 2, j + k), f);
    return cr(r(-1), r(0), r(1), r(2), g);
  };
  const [ccx, ccz] = toWorld(tileLon(x + 0.5, z), tileLat(y + 0.5, z));
  const [e0x, e0z] = toWorld(tileLon(x, z), tileLat(y, z)), rad = Math.hypot(e0x - ccx, e0z - ccz);
  const aps = airportsNear(ccx, ccz, rad);
  // tram de ral·li: relleu de 2 m a la vora de la carretera i terreny tallat per la calçada
  const inR = z >= 12 && rallyP ? joined((await rallyP).filter(g => g?.near(ccx, ccz, rad + 430))) : null, sp = rad * 1.414 / N, fo = [0, 0];
  if (inR) { const ks = new Set(), q = Math.min(rad, 4000); for (let a = -q; a <= q + 255; a += 256) for (let b = -q; b <= q + 255; b += 256) ks.add(inR.cellKey(ccx + Math.min(a, q), ccz + Math.min(b, q))); await Promise.all([...ks].map(k => inR.load(k))); }
  const M = W + 2, P = new Float32Array(M * M * 3), raw = new Float32Array(M * M);
  for (let j = 0; j < M; j++) {
    const v = (j - 1) / N, lat = tileLat(y + v, z);
    for (let i = 0; i < M; i++) {
      const u = (i - 1) / N, [wx, wz] = toWorld(tileLon(x + u, z), lat), k = j * M + i;
      let h = sample(u, v); raw[k] = h; h = Math.max(h, 0);
      if (aps.length) { const f = flatten(h, wx, wz, aps); if (Math.abs(f - h) > 0.01) raw[k] = Math.max(raw[k], f); h = f; }
      if (inR) { const f = inR.fine(wx, wz, fo); if (f) h += (f[0] - h) * f[1]; h = inR.carve(wx, wz, h, z >= 18 ? 0 : sp); }
      P[k * 3] = wx - ccx; P[k * 3 + 1] = h; P[k * 3 + 2] = wz - ccz;
    }
  }
  const nv = W * W + 4 * W, pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), heights = new Float32Array(W * W);
  let lo = 1e9, hi = -1e9;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = (j + 1) * M + i + 1, o = j * W + i, a = (k + 1) * 3, b = (k - 1) * 3, c = (k + M) * 3, d = (k - M) * 3;
    const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2], vx = P[c] - P[d], vy = P[c + 1] - P[d + 1], vz = P[c + 2] - P[d + 2];
    const nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux, l = 127 / Math.hypot(nx, ny, nz);
    nor[o * 4] = nx * l; nor[o * 4 + 1] = ny * l; nor[o * 4 + 2] = nz * l;
    const h = P[k * 3 + 1]; heights[o] = h; if (h < lo) lo = h; if (h > hi) hi = h;
    pos[o * 3] = P[k * 3]; pos[o * 3 + 1] = h; pos[o * 3 + 2] = P[k * 3 + 2];
  }
  const skirt = Math.max(8, rad * 0.03); let s = W * W;
  const edge = (o) => { pos[s * 3] = pos[o * 3]; pos[s * 3 + 1] = pos[o * 3 + 1] - skirt; pos[s * 3 + 2] = pos[o * 3 + 2]; for (let q = 0; q < 3; q++) nor[s * 4 + q] = nor[o * 4 + q]; s++; };
  for (let i = 0; i < W; i++) edge(i); for (let i = 0; i < W; i++) edge((W - 1) * W + i); for (let i = 0; i < W; i++) edge(i * W); for (let i = 0; i < W; i++) edge(i * W + W - 1);

  // --- imatge: quatre rajoles del nivell següent
  const iz = z + 1, half = TEX / 2, fine = iz >= 14; let got = 0; const quadFine = [0, 0, 0, 0];
  tx.fillStyle = '#14294b'; tx.fillRect(0, 0, TEX, TEX);
  const local = (zz, xx, yy) => zz < 12 || (has['img' + zz] || has.img13).has(`${xx}/${yy}`);
  await Promise.all([0, 1, 2, 3].map(async q => {
    const qx = x * 2 + (q & 1), qy = y * 2 + (q >> 1); let bm = null, sx = 0, sy = 0, sw = 256;
    if (fine) { bm = await loadImg(iz, qx, qy); if (bm) { got++; quadFine[q] = 1; } } else if (local(iz, qx, qy)) bm = await loadImg(iz, qx, qy);
    for (let u = Math.min(iz - 1, offline ? 16 : 13); !bm && u >= 5; u--) { // avantpassat més detallat disponible
      const k = iz - u, ax = qx >> k, ay = qy >> k; if (u < 14 && !local(u, ax, ay)) continue;
      bm = await loadImg(u, ax, ay); sw = 256 / 2 ** k; sx = (qx - (ax << k)) * sw; sy = (qy - (ay << k)) * sw;
    }
    if (bm) { tx.imageSmoothingQuality = 'high'; tx.drawImage(bm, sx, sy, sw, sw, (q & 1) * half, (q >> 1) * half, half, half); bm.close(); }
  }));
  const im = tx.getImageData(0, 0, TEX, TEX), D = im.data, [LR, LG, LB] = LUT, st = N / TEX;
  for (let j = 0; j < TEX; j++) {
    const gj = j * st, j0 = gj | 0, fj = gj - j0;
    for (let i = 0; i < TEX; i++) {
      const o = (j * TEX + i) * 4, q = (j >= half ? 2 : 0) + (i >= half ? 1 : 0);
      if (quadFine[q]) { D[o] = LR[D[o]]; D[o + 1] = LG[D[o + 1]]; D[o + 2] = LB[D[o + 2]]; }
      const gi = i * st, i0 = gi | 0, k = (j0 + 1) * M + i0 + 1;
      let wet = 0;
      if (raw[k] < 6 || nor[(j0 * W + i0) * 4 + 1] > 126) {
        const fi = gi - i0, h = (raw[k] * (1 - fi) + raw[k + 1] * fi) * (1 - fj) + (raw[k + M] * (1 - fi) + raw[k + M + 1] * fi) * fj;
        const r = D[o], g = D[o + 1], b = D[o + 2], lum = r + g + b, blue = b > r * 1.12 + 3 && b > g * 0.9;
        if (h < -4) wet = 1; else if (h < 4) wet = (blue && lum < 330) || (h < 0.5 && lum < 210 && b >= g * 0.88) || (b > r * 1.02 && g > r * (h < 2.5 ? 1.12 : 1.3)) ? 1 : 0; // aigua verdosa de poca fondària
        else if (lum < 170 && b > r * 1.25 + 4 && heights[j0 * W + i0] === heights[j0 * W + i0 + 1]) wet = 1;
      }
      D[o + 3] = wet ? 0 : 255;
    }
  }
  // --- vegetació i edificis
  let trees = null, houses = null, veg = null;
  if (inR && z === 16) { // arbres del tram: posicions tretes de la foto, lluny de la calçada
    const T = [], size = rad * 1.414, step = 5.2 / size * TEX; for (let a = step / 2; a < TEX - 1; a += step) for (let b = step / 2; b < TEX - 1; b += step) {
      const sd = (x * 7919 + y * 104729 + (a * 512 + b) * 31) | 0, i = cl(a + (rnd(sd) - 0.5) * step | 0, 0, TEX - 1), j = cl(b + (rnd(sd + 1) - 0.5) * step | 0, 0, TEX - 1), o = (j * TEX + i) * 4, r = D[o], g = D[o + 1], l = r + g + D[o + 2]; if (!D[o + 3] || !(g > r * 0.97 && g > D[o + 2] * 1.08 && l < 235)) continue;
      const u = i * st, v = j * st, i0 = Math.min(N - 1, u | 0), j0 = Math.min(N - 1, v | 0), f = u - i0, e = v - j0, k = j0 * W + i0, m = q => (q(k) * (1 - f) + q(k + 1) * f) * (1 - e) + (q(k + W) * (1 - f) + q(k + W + 1) * f) * e, X = m(q => pos[q * 3]), Z = m(q => pos[q * 3 + 2]); let clear = 99; inR.around(X + ccx, Z + ccz, 12, (R, q, t, s) => { clear = Math.min(clear, Math.abs(s) - inR.width(R, q)); }); if (clear < 2.6) continue;
      const dark = 1 - l / 235; T.push(X + ccx, m(q => heights[q]), Z + ccz, clear < 7 ? 1.4 + rnd(sd + 2) * 2.4 : 2.6 + rnd(sd + 2) * 4 + dark * 3.5, rnd(sd + 3)); }
    veg = new Float32Array(T);
  }
  const city = z >= 13 && has?.['bld' + z]?.has(`${x}/${y}`) ? await loadCity(z, x, y, heights) : null;
  if (z === 15) {
    const T = [], H = [], size = Math.abs(P[(M + M - 2) * 3] - P[(M + 1) * 3]), mpp = size / TEX;
    const hAt = (i, j) => { const a = i * st, b = j * st, i0 = Math.min(N - 1, a | 0), j0 = Math.min(N - 1, b | 0), f = a - i0, g = b - j0, o = j0 * W + i0; return (heights[o] * (1 - f) + heights[o + 1] * f) * (1 - g) + (heights[o + W] * (1 - f) + heights[o + W + 1] * f) * g; };
    const near = (X, Z) => aps.some(a => a.runways.some(r => { const dx = X - r.ax, dz2 = Z - r.az, t = dx * r.ux + dz2 * r.uz; return t > -400 && t < r.len + 400 && Math.abs(dx * -r.uz + dz2 * r.ux) < (a.big ? 260 : 110); }));
    const lum = (i, j) => { const o = (j * TEX + i) * 4; return D[o] + D[o + 1] * 1.4 + D[o + 2] * 0.6; };
    const B = 64, ori = [], dens = [], towns = PLACES.filter(p => Math.hypot(ccx - p.x, ccz - p.z) < p.r * 1.5 + 300 + size);
    for (let bj = 0; bj < TEX / B; bj++) for (let bi = 0; bi < TEX / B; bi++) { // orientació dominant de carrers (mòdul 90°)
      let c = 0, sn = 0, roof = 0, n = 0, e = 0;
      for (let j = bj * B + 1; j < bj * B + B - 1; j += 2) for (let i = bi * B + 1; i < bi * B + B - 1; i += 2) {
        const a = lum(i + 1, j) - lum(i - 1, j), b = lum(i, j + 1) - lum(i, j - 1), m = a * a + b * b, t = 4 * Math.atan2(b, a); e += Math.sqrt(m); c += m * Math.cos(t); sn += m * Math.sin(t);
        const o = (j * TEX + i) * 4; n++; if (D[o] > D[o + 1] * 1.14 && D[o] > 88 && D[o] > D[o + 2] * 1.2) roof++;
      }
      ori.push(Math.atan2(sn, c) / 4); const X = ccx + ((bi + 0.5) * B / TEX - 0.5) * size, Z = ccz + ((bj + 0.5) * B / TEX - 0.5) * size; // només dins de poblacions i amb textura urbana
      dens.push(e / n > 75 && towns.some(p => Math.hypot(X - p.x, Z - p.z) < p.r * 1.5 + 300) ? roof / n : 0);
    }
    const step = 11 / mpp;
    for (let a = step / 2; a < TEX - 1; a += step) for (let b = step / 2; b < TEX - 1; b += step) {
      const sd = (x * 7919 + y * 104729 + (a * 512 + b) * 31) | 0, i = Math.min(TEX - 1, a + (rnd(sd) - 0.5) * step | 0), j = Math.min(TEX - 1, b + (rnd(sd + 1) - 0.5) * step | 0), o = (j * TEX + i) * 4;
      const r = D[o], g = D[o + 1], bl = D[o + 2], l = r + g + bl; if (!D[o + 3]) continue;
      const qx = (i / TEX - 0.5) * size, qz = (j / TEX - 0.5) * size;
      if (g > r * 1.0 && g > bl * 1.12 && l < 215 && T.length < 3000 * 5) { if (aps.length && near(ccx + qx, ccz + qz)) continue; const n = nor[((j * st | 0) * W + (i * st | 0)) * 4 + 1]; if (n < 80) continue; T.push(qx, hAt(i, j), qz, 5 + rnd(sd + 2) * 6, l / 215); }
      else {
        const k = (j / B | 0) * (TEX / B) + (i / B | 0), d = dens[k];
        if (!city && d > 0.13 && r > g * 1.1 && r > 85 && r > bl * 1.15 && rnd(sd + 3) < 0.75 && H.length < 2600 * 8) { if (aps.length && near(ccx + qx, ccz + qz)) continue; const big = Math.min(1, Math.max(0, (d - 0.22) * 4)); H.push(qx, hAt(i, j), qz, 8 + rnd(sd + 4) * 5 + big * 4, 5 + rnd(sd + 5) * 3 + big * (7 + rnd(sd + 6) * 7), ori[k], (r << 16 | g << 8 | bl), 0); }
      }
    }
    trees = new Float32Array(T); houses = new Float32Array(H);
  }
  const bitmap = await createImageBitmap(im, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  return { veg, pos, nor, heights, lo, hi, cx: ccx, cz: ccz, rad, bitmap, trees, houses, city, leaf: fine && !got };
}
// La llenç és compartit: una rajola cada vegada.
let chain = Promise.resolve(), offline = false; // offline: mapes descarregats a l'iPad
self.onmessage = e => {
  const m = e.data;
  if (m.manifest) { offline = !!m.manifest.offline; delete m.manifest.offline; has = {}; for (const k in m.manifest) has[k] = new Set(m.manifest[k]); if (has.rally?.size) rallyP = Promise.all([...has.rally].map(k => fetch(`/rally/${STAGES[k].dir}stage.json`).then(r => r.json()).then(s => new RallyGeo(s, STAGES[k].dir)).catch(() => null))); return; }
  chain = chain.then(async () => {
    let r; try { r = await build(m); } catch (err) { r = { error: String(err) }; }
    r.key = m.key;
    self.postMessage(r, [r.pos?.buffer, r.nor?.buffer, r.heights?.buffer, r.bitmap, r.trees?.buffer, r.veg?.buffer, r.houses?.buffer, r.city?.a.buffer, r.city?.b.buffer, r.city?.h.buffer, r.city?.i.buffer, r.city?.top.buffer].filter(Boolean));
  });
};
