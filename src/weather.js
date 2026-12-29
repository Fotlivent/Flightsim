import { atmosphere, KT } from './fdm/atmosphere.js';
import { toWorld } from './geo.js';
// Estat meteorològic: nuvolositat, visibilitat, vent per capes, ràfegues (Dryden),
// ones orogràfiques, tèrmiques, precipitació, i la seva evolució en el temps.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
export const BASE = { cov: 0.3, base: 1400, top: 2400, dens: 1, cirrus: 0.3, vis: 45, dir: 200, kt: 8, gust: 0.15, turb: 0.25, rain: 0, storm: 0, dT: 3, rh: 0.5, qnh: 1016, snow: 2900 };
const P = (name, desc, o) => ({ name, desc, w: { ...BASE, ...o } });
export const PRESETS = {
  dinamic: { name: 'Canviant', desc: 'Evoluciona sol cada pocs minuts', dynamic: true, w: { ...BASE } },
  real: { name: 'Temps real', desc: 'Observació actual d’Open-Meteo (cal internet)', live: true, w: { ...BASE } },
  cavok: P('Cel clar', 'Anticicló, visibilitat excel·lent', { cov: 0.05, cirrus: 0.25, vis: 75, kt: 5, turb: 0.1, gust: 0.05, qnh: 1024, rh: 0.4 }),
  cumuls: P('Cúmuls de bon temps', 'Tèrmiques i base a 1.500 m', { cov: 0.42, base: 1500, top: 2700, cirrus: 0.2, vis: 50, dir: 190, kt: 10, turb: 0.4, dT: 7 }),
  tramuntana: P('Tramuntana', 'Nord fort a l’Empordà i Menorca', { cov: 0.14, base: 2200, top: 2900, cirrus: 0.55, vis: 90, dir: 355, kt: 36, gust: 0.42, turb: 0.8, dT: -4, rh: 0.35, qnh: 1012, snow: 1900 }),
  mestral: P('Mestral', 'Nord-oest sec i racheat a l’Ebre', { cov: 0.2, base: 2400, top: 3200, cirrus: 0.4, vis: 80, dir: 310, kt: 28, gust: 0.35, turb: 0.65, dT: -1, rh: 0.32, qnh: 1010 }),
  garbi: P('Garbí', 'Brisa humida de sud-oest amb calitja', { cov: 0.3, base: 800, top: 1500, cirrus: 0.15, vis: 16, dir: 215, kt: 14, gust: 0.12, turb: 0.25, dT: 9, rh: 0.78 }),
  llevant: P('Llevantada', 'Est amb pluja i sostre baix', { cov: 0.93, base: 520, top: 2600, dens: 1.2, cirrus: 0.8, vis: 9, dir: 80, kt: 26, gust: 0.3, turb: 0.5, rain: 0.65, dT: 1, rh: 0.95, qnh: 1003 }),
  tempesta: P('Tempesta', 'Cumulonimbus, llamps i ràfegues', { cov: 0.7, base: 900, top: 7200, dens: 1.5, cirrus: 0.6, vis: 14, dir: 230, kt: 22, gust: 0.6, turb: 1, rain: 0.85, storm: 1, dT: 6, rh: 0.92, qnh: 1001 }),
  boira: P('Boira de la plana', 'Mar de núvols sota l’anticicló', { cov: 0.96, base: 260, top: 520, dens: 1.3, cirrus: 0.1, vis: 22, dir: 90, kt: 3, gust: 0, turb: 0.05, dT: -3, rh: 0.93, qnh: 1029, snow: 2200 }),
  hivern: P('Hivern', 'Fred, neu a mitja muntanya', { cov: 0.55, base: 1500, top: 3000, cirrus: 0.4, vis: 32, dir: 340, kt: 18, gust: 0.25, turb: 0.45, rain: 0.15, dT: -14, rh: 0.82, qnh: 1006, snow: 900 }),
};
const CYCLE = ['cumuls', 'garbi', 'cavok', 'mestral', 'cumuls', 'llevant', 'tempesta', 'tramuntana', 'cavok', 'hivern'];
const STATIONS = [[2.08, 41.3], [2.76, 41.9], [1.16, 41.15], [0.6, 41.65], [1.41, 42.34], [0.8, 42.7], [0.6, 40.75], [3.1, 42.26], [2.73, 39.55], [1.37, 38.87], [4.22, 39.86], [2.4, 40.4]].map(([lo, la]) => ({ lo, la, p: toWorld(lo, la) }));

// Mapa de nuvolositat 256² repetible, amb histograma igualat perquè «cov» sigui la fracció coberta.
export const MAP_N = 256, MAP_SIZE = 72000;
export function makeWeatherMap() {
  const N = MAP_N, a = new Float32Array(N * N), b = new Float32Array(N * N);
  const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647 ^ 69069); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const oct = (arr, f, amp, s) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / N * f, y = j / N * f, X = Math.floor(x), Y = Math.floor(y); let u = x - X, v = y - Y; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const h = (p, q) => hash(((p % f) + f) % f, ((q % f) + f) % f, s); arr[j * N + i] += amp * lerp(lerp(h(X, Y), h(X + 1, Y), u), lerp(h(X, Y + 1), h(X + 1, Y + 1), u), v); } };
  [[4, 1], [9, 0.85], [19, 0.7], [40, 0.45], [84, 0.22]].forEach(([f, m], i) => oct(a, f, m, i + 1));
  [[3, 1], [7, 0.5], [15, 0.25]].forEach(([f, m], i) => oct(b, f, m, i + 11));
  const out = new Uint8Array(N * N * 4);
  [a, b].forEach((arr, c) => { const idx = Array.from(arr.keys()).sort((p, q) => arr[p] - arr[q]); idx.forEach((k, r) => { out[k * 4 + c] = r / (N * N) * 255; }); });
  for (let i = 0; i < N * N; i++) out[i * 4 + 3] = 255;
  return out;
}

export class Weather {
  constructor() {
    this.map = makeWeatherMap(); this.now = { ...BASE }; this.target = { ...BASE }; this.off = [0, 0]; this.key = 'cumuls'; this.t = 0; this.k = 0; this.stations = null;
    this.wind = [0, 0, 0]; this.gustRate = [0, 0, 0]; this.n = [0, 0, 0, 0, 0, 0]; this.air = {}; this.cloud = 0; this.wet = 0; this.rainHere = 0; this.sigma = 0; this.meanWind = [0, 0]; this.lightning = 0; this.status = ''; this.vert = 0;
    this.airAt = (p, out) => atmosphere(p[1], { dT: this.now.dT, qnh: this.now.qnh * 100, rh: this.cloud > 0.3 ? 1 : clamp(this.now.rh * Math.exp(-Math.max(0, p[1] - this.now.top) / 4000), 0.05, 1) }, out);
  }
  set(key, instant) {
    this.key = key; this.t = 0; this.stations = null; this.status = ''; const p = PRESETS[key];
    if (p.dynamic) { this.k = Math.floor(Math.random() * CYCLE.length); this.target = this.vary(PRESETS[CYCLE[this.k]].w); } else this.target = { ...p.w };
    if (instant) this.now = { ...this.target };
    if (p.live) this.fetchLive(instant);
  }
  vary(w) { const r = () => 0.8 + Math.random() * 0.4; return { ...w, cov: clamp(w.cov * r(), 0, 0.97), kt: w.kt * r(), base: w.base * r(), top: w.top * r() + 200, dir: w.dir + Math.random() * 50 - 25 }; }
  async fetchLive(instant) {
    const key = this.key; this.status = 'Consultant Open-Meteo…';
    try {
      const v = 'temperature_2m,relative_humidity_2m,precipitation,weather_code,cloud_cover_low,cloud_cover_mid,cloud_cover_high,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility';
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${STATIONS.map(s => s.la)}&longitude=${STATIONS.map(s => s.lo)}&current=${v}&wind_speed_unit=kn`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw 0;
      const d = await r.json(); if (this.key !== key) return;
      this.stations = d.map((s, i) => {
        const c = s.current, t0 = 15 - 0.0065 * s.elevation, storm = c.weather_code >= 95 ? 1 : 0, spread = (100 - c.relative_humidity_2m) / 5, base = clamp(s.elevation + spread * 125, 250, 2800), fog = c.weather_code === 45 || c.weather_code === 48;
        const low = Math.max(c.cloud_cover_low, c.cloud_cover_mid * 0.6) / 100;
        return { p: STATIONS[i].p, w: { cov: clamp(low, 0.03, 0.96), base: fog ? 200 : base, top: fog ? 450 : base + (storm ? 6000 : 500 + low * 1600), dens: 1 + low * 0.3, cirrus: c.cloud_cover_high / 100, vis: clamp((c.visibility ?? 30000) / 1000 * 1.4, 4, 80), dir: c.wind_direction_10m, kt: c.wind_speed_10m, gust: clamp((c.wind_gusts_10m - c.wind_speed_10m) / Math.max(8, c.wind_speed_10m) * 0.5, 0, 0.7), turb: clamp(c.wind_gusts_10m / 45, 0.1, 1), rain: clamp(c.precipitation / 3, 0, 1), storm, dT: c.temperature_2m - t0, rh: c.relative_humidity_2m / 100, qnh: c.pressure_msl, snow: clamp(s.elevation + (c.temperature_2m - 0.5) / 0.0065, 300, 3300) } };
      });
      this.status = 'Observació real carregada'; this.liveInstant = instant;
    } catch { if (this.key === key) { this.status = 'Sense connexió: temps simulat'; this.target = { ...PRESETS.cumuls.w }; } }
  }
  // Nuvolositat local (0..1) sobre un punt del món.
  coverAt(x, z) {
    const N = MAP_N, u = (x - this.off[0]) / MAP_SIZE * N - 0.5, v = (z - this.off[1]) / MAP_SIZE * N - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, m = (a, b) => this.map[(((b % N) + N) % N * N + ((a % N) + N) % N) * 4] / 255;
    const n = lerp(lerp(m(i, j), m(i + 1, j), f), lerp(m(i, j + 1), m(i + 1, j + 1), f), g), c = this.now.cov;
    return clamp((n - (1 - c)) / Math.max(0.12, 0.55 * c), 0, 1);
  }
  update(dt, pos, agl, slope, sunUp) {
    const n = this.now, p = PRESETS[this.key];
    if (p.dynamic) { this.t += dt; if (this.t > 260) { this.t = 0; this.k = (this.k + 1) % CYCLE.length; this.target = this.vary(PRESETS[CYCLE[this.k]].w); } }
    if (p.live && this.stations) {
      const o = {}; let sw = 0, sx = 0, sy = 0;
      for (const s of this.stations) { const w = 1 / (((s.p[0] - pos[0]) ** 2 + (s.p[1] - pos[2]) ** 2) / 1e9 + 0.05) ** 1.5; sw += w; for (const k in s.w) o[k] = (o[k] || 0) + s.w[k] * w; sx += Math.sin(s.w.dir * Math.PI / 180) * w; sy += Math.cos(s.w.dir * Math.PI / 180) * w; }
      for (const k in o) o[k] /= sw; o.dir = (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360; this.target = o;
      if (this.liveInstant) { this.now = { ...o }; this.liveInstant = false; return this.update(0.0001, pos, agl, slope, sunUp); }
    }
    const k = 1 - Math.exp(-dt / 35);
    for (const q in this.target) if (q === 'dir') n.dir = (n.dir + (((this.target.dir - n.dir + 540) % 360) - 180) * k + 360) % 360; else n[q] += (this.target[q] - n[q]) * k;
    // vent mitjà: capa límit + gir d'Ekman
    const bl = 1 - Math.exp(-agl / 500), sp = n.kt * KT * (0.8 + 0.75 * bl + pos[1] / 9000), dir = (n.dir + 22 * bl) * Math.PI / 180;
    const wx = -Math.sin(dir) * sp, wz = Math.cos(dir) * sp;
    const cw = 1.6 * n.kt * KT; this.off[0] += -Math.sin((n.dir + 22) * Math.PI / 180) * cw * dt; this.off[1] += Math.cos((n.dir + 22) * Math.PI / 180) * cw * dt;
    // núvol i turbulència
    const cover = this.coverAt(pos[0], pos[2]), h = (pos[1] - n.base) / Math.max(100, n.top - n.base), top = 0.35 + 0.65 * cover;
    const ic = cover > 0.05 && h > 0 && h < top ? clamp(cover * 3, 0, 1) * clamp(Math.min(h * 8, (top - h) * 8), 0, 1) : 0;
    this.cloud += (ic - this.cloud) * Math.min(1, dt * 3);
    this.cover = cover;
    const under = h < 0 ? cover : 0;
    this.rainHere = n.rain * clamp(cover * 2.2, 0, 1) * clamp(1.2 - Math.max(0, h) * 2, 0, 1);
    // orografia: el vent puja pels vessants i baixa a sotavent
    const oro = (wx * slope[0] + wz * slope[1]) * Math.exp(-agl / 900), lee = Math.max(0, -oro);
    const therm = sunUp * clamp(n.dT / 10 + 0.5, 0, 1.2) * Math.exp(-(((pos[1] / Math.max(300, n.base)) - 0.5) ** 2) * 5) * (under * 3.2 - 0.5) * (1 - n.rain);
    this.vert += (clamp(oro, -9, 9) + therm + (n.storm > 0.3 ? (cover - 0.4) * 9 * n.storm * (ic + 0.2) : 0) - this.vert) * Math.min(1, dt * 0.7);
    // Dryden simplificat: soroll filtrat amb longitud d'escala segons l'altura
    const sig = (0.35 * n.turb + n.gust * n.kt * KT * 0.16 * (1 - 0.6 * bl) + lee * 0.32 + this.cloud * (0.6 + 4.2 * n.storm)) * (agl > 3000 && !this.cloud ? 0.3 : 1);
    const L = clamp(agl, 40, 500), V = 110, a = Math.min(0.5, V / L * dt), g = Math.sqrt(2 * a), rn = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;
    for (let i = 0; i < 6; i++) { const f = i < 3 ? 1 : 2.4; this.n[i] += -this.n[i] * a * f + g * Math.sqrt(f) * rn(); }
    const q = this.n; this.sigma = sig;
    this.wind[0] = wx + q[0] * sig; this.wind[1] = this.vert + q[1] * sig * 0.8; this.wind[2] = wz + q[2] * sig;
    this.gustRate[0] = q[3] * sig * 0.012; this.gustRate[1] = q[4] * sig * 0.008; this.gustRate[2] = q[5] * sig * 0.022;
    this.wet += ((this.rainHere > 0.1 ? 1 : 0) - this.wet) * Math.min(1, dt / 12);
    this.meanWind = [wx, wz];
    this.lightning = Math.max(0, this.lightning - dt * 5);
    if (n.storm > 0.4 && Math.random() < dt * 0.13 * n.storm) { this.lightning = 1; this.strike = { d: 800 + Math.random() * 9000, a: Math.random() * 6.28 }; }
  }
}
