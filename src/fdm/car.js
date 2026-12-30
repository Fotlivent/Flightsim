import { rot } from './aircraft.js';
// Dinàmica d'un cotxe de ral·li de tracció total: cos rígid amb quatre suspensions, pneumàtics
// amb lliscament combinat, turbo amb retard, canvi seqüencial i tres diferencials.
// Eixos: x dreta, y amunt, z enrere. pos = punt del pla de terra sota el centre de masses.
const cl = (v, a, b) => Math.min(b, Math.max(a, v)), hyp = Math.hypot, sm = (a, b, v) => { v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, RPM = 30 / Math.PI;
const tab = (T, x) => { let i = 0; while (i < T.length - 2 && x > T[i + 1][0]) i++; const [a, b] = T[i], [c, d] = T[i + 1]; return b + (d - b) * cl((x - a) / (c - a), 0, 1); };
export const DELTA = {
  type: 'delta', name: 'Lancia Delta HF Integrale', m: 1180, I: [1500, 1720, 430], h: 0.46, a: 1.09, b: 1.39, tw: 1.50, R: 0.305, half: [0.885, 1.80, 2.10], roof: 1.365, // half: mitja amplada, morro, cua
  k: [54e3, 48e3], c: [3900, 3500], r: [6900, 6200], arb: [17e3, 21e3], bump: 0.075, mu: 1.24,
  na: [[0, 60], [1000, 105], [2000, 150], [3000, 178], [4000, 192], [5000, 194], [6000, 180], [7000, 158], [7800, 128], [8600, 60]], boost: 1.72, idle: 1150, cut: 7600, Ie: 0.13,
  gears: [-3.1, 0, 3.0, 2.15, 1.65, 1.33, 1.10, 0.92], final: 4.85, front: 0.47, lock: 33 * Math.PI / 180, cda: 0.86, cl: 0.42, brake: [1950, 1020], hand: 2300,
};
// Impreza: motor bòxer de menys parell a baix i més llarg, turbo més gros, sis marxes curtes i centre
// de masses baix; entra millor als revolts i surt una mica menys fort
export const IMPREZA = {
  ...DELTA, type: 'impreza', name: 'Subaru Impreza Grup A', m: 1230, I: [1590, 1800, 440], h: 0.43, a: 1.10, b: 1.42, tw: 1.51, R: 0.310, half: [0.885, 1.89, 2.34], roof: 1.385,
  k: [56e3, 50e3], arb: [18e3, 22e3], na: [[0, 55], [1000, 98], [2000, 142], [3000, 176], [4000, 198], [5000, 203], [6000, 190], [7000, 164], [7800, 130], [8600, 60]], boost: 1.66, idle: 1050, cut: 7700, Ie: 0.12,
  gears: [-3.1, 0, 2.95, 2.15, 1.67, 1.35, 1.12, 0.93], final: 4.90, front: 0.45, cda: 0.80, cl: 0.52, brake: [2000, 1060],
};
// Celica: el més llarg i pesant dels Grup A, molt parell a baix i mitjos i més morro
export const CELICA = {
  ...DELTA, type: 'celica', name: 'Toyota Celica GT-Four Grup A', m: 1250, I: [1660, 1880, 455], h: 0.44, a: 1.08, b: 1.445, tw: 1.50, R: 0.312, half: [0.875, 1.99, 2.42], roof: 1.31,
  k: [57e3, 50e3], arb: [19e3, 22e3], na: [[0, 62], [1000, 110], [2000, 160], [3000, 190], [4000, 200], [5000, 197], [6000, 180], [7000, 154], [7800, 122], [8600, 60]], boost: 1.74, idle: 1100, cut: 7500, up: 6950, Ie: 0.13,
  gears: [-3.1, 0, 3.0, 2.12, 1.62, 1.30, 1.08, 0.90], final: 4.90, front: 0.49, cda: 0.78, cl: 0.46, brake: [2060, 1080],
};
// Mini Cooper S de Grup 2: 1.275 cm³, uns 100 CV, tracció davantera, molt lleuger i rodes de deu polzades
export const MINI = {
  ...DELTA, type: 'mini', name: 'Mini Cooper S', m: 810, I: [720, 860, 210], h: 0.42, a: 0.77, b: 1.266, tw: 1.25, R: 0.252, half: [0.725, 1.24, 1.82], roof: 1.31,
  k: [42e3, 30e3], c: [2300, 1700], r: [4000, 3000], arb: [5e3, 14e3], bump: 0.055, mu: 1.09, Iw: 0.45, drag: 0.42,
  na: [[0, 40], [1000, 66], [2000, 88], [3000, 101], [4000, 109], [5000, 113], [6000, 110], [7000, 100], [7600, 86], [8400, 40]], boost: 0, idle: 1000, cut: 7500, up: 7000, Ie: 0.11, sh: 0.17, tq: 113,
  gears: [-2.57, 0, 2.57, 1.78, 1.24, 1.0], final: 4.26, front: 1, lock: 34 * Math.PI / 180, cda: 0.72, cl: 0, brake: [900, 420], hand: 900,
};
// MGB roadster del 1969: carretera pura, 1.798 cm³ i 95 CV, propulsió, pneumàtics estrets
export const MGB = {
  ...DELTA, type: 'mgb', name: 'MG MGB Roadster', m: 1060, I: [1290, 1440, 340], h: 0.47, a: 1.125, b: 1.187, tw: 1.25, R: 0.312, half: [0.76, 1.95, 1.98], roof: 1.10,
  k: [30e3, 27e3], c: [2100, 1900], r: [3700, 3400], arb: [9e3, 1e3], bump: 0.075, mu: 0.97, Iw: 0.85, drag: 0.6,
  na: [[0, 70], [1000, 118], [2000, 142], [3000, 149], [4000, 144], [5000, 131], [5500, 122], [6000, 105], [6600, 60]], boost: 0, idle: 850, cut: 6200, up: 5600, Ie: 0.17, sh: 0.24, tq: 149,
  gears: [-3.1, 0, 3.44, 2.17, 1.38, 1.0], final: 3.91, front: 0, lock: 35 * Math.PI / 180, cda: 0.82, cl: -0.05, brake: [1050, 560], hand: 1150,
};
// superfícies: asfalt, grava, terreny → [adherència, lliscament màxim longitudinal, lateral, residual, resistència]
const SURF = [[1, 0.105, 0.135, 0.80, 0.013], [0.60, 0.20, 0.26, 0.94, 0.035], [0.46, 0.22, 0.30, 0.92, 0.075]];
export class Car {
  constructor(K = DELTA) {
    this.K = K; this.type = K.type; this.car = true; this.pos = [0, 0, 0]; this.cg = [0, 0, 0]; this.vel = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.w = [0, 0, 0]; this.heading = this.pitch = this.roll = 0; this.fuel = [55]; this.restH = 0; this.agl = 0; this.onGround = true; this.crashed = null; this.skid = this.touch = this.stall = this.alpha = this.mach = 0; this.g = 1; this.gx = this.gy = 0; this.air = { T: 288, p: 101325 }; this.tas = this.ias = 0; this.speed = 0;
    this.ctl = { throttle: 0, brake: 0, hand: 0, clutch: 0, steer: 0, gear: 1, flaps: 0, canopy: 0, lights: 1, wiper: 0 }; this.surf = { gear: 1, flap: 0, brake: 0 }; this.eng = { running: true, rpm: K.idle, boost: 0, health: 1, map: 0, gph: 0, temp: 84, oil: 5, w: K.idle / RPM, cutT: 0, pop: 0 };
    this.auto = true; this.assist = true; this.gear = 1; this.shiftT = 0; this.damage = 0; this.hit = 0; this.steer = 0; this.dist = 0; this.revT = 0;
    this.wh = [0, 1, 2, 3].map(i => ({ x: (i & 1 ? 1 : -1) * K.tw / 2, z: i < 2 ? -K.a : K.b, f: i < 2 ? 0 : 1, w: 0, ang: 0, c: 0, cv: 0, Fz: 0, slip: 0, kind: 0, sx: 0, sy: 0, wet: 0, touch: false, F: [0, 0, 0], P: [0, 0, 0] })); this.S = { y: 0 }; this.Nm = [0, 1, 0];
  }
  place(x, y, z, hdg, pitch = 0) { this.cg = [x, y + this.K.h + 0.02, z]; const a = -hdg / 2, p = pitch / 2; this.q = [Math.sin(p) * Math.cos(a), Math.cos(p) * Math.sin(a), -Math.sin(p) * Math.sin(a), Math.cos(p) * Math.cos(a)]; this.vel = [0, 0, 0]; this.w = [0, 0, 0]; for (const w of this.wh) { w.w = 0; w.cv = 0; } this.gear = this.auto ? 2 : 1; this.eng.w = this.K.idle / RPM; this.eng.boost = 0; this.steer = 0; this.crashed = null; this.flip = 0; this.sync(); }
  sync() { const u = rot(this.q, 0, this.K.h, 0, []), f = rot(this.q, 0, 0, -1, []), r = rot(this.q, 1, 0, 0, []); for (let i = 0; i < 3; i++) this.pos[i] = this.cg[i] - u[i]; this.heading = Math.atan2(f[0], -f[2]); this.pitch = Math.asin(cl(f[1], -1, 1)); this.roll = Math.asin(cl(-r[1], -1, 1)); this.speed = this.vel[0] * f[0] + this.vel[1] * f[1] + this.vel[2] * f[2]; this.tas = this.ias = hyp(...this.vel); this.fwd = f; this.right = r; }
  toWorld(x, y, z) { const v = rot(this.q, x, y - this.K.h, z, []); return [this.cg[0] + v[0], this.cg[1] + v[1], this.cg[2] + v[2]]; }
  shift(d) { const n = this.K.gears.length - 1, g = cl(this.gear + d, 0, n); if (g === this.gear || g === 0 && this.speed > 2) return false; if (d < 0 && g > 1 && Math.abs(this.speed) / this.K.R * this.K.gears[g] * this.K.final * RPM > this.K.cut + 500) return false; this.gear = g; this.shiftT = K.sh ?? 0.13; return true; }
  gearbox(dt) {
    this.shiftT = Math.max(0, this.shiftT - dt); if (!this.auto) return; const c = this.ctl, v = this.speed, K = this.K; this.since = (this.since || 0) + dt;
    if (this.gear === 0) { if (c.throttle > 0.1 && v > -1.5) { this.gear = 2; this.shiftT = 0.1; } return; } if (this.gear < 2) { this.gear = 2; return; }
    const rpm = g => Math.max(0, v) / K.R * K.gears[g] * K.final * RPM, r = rpm(this.gear), slide = this.wh.some(w => w.f && w.slip > 1.6);
    const u = (K.up ?? 7050) / 7050; if (this.shiftT || this.since < 0.32) return; if (r > (c.throttle > 0.6 ? 7050 : 4300 + 3200 * c.throttle) * u && this.gear < K.gears.length - 1 && !(slide && r < 7000 * u) && c.brake < 0.1) { this.gear++; this.shiftT = K.sh ?? 0.12; this.since = 0; } else if (this.gear > 2 && rpm(this.gear - 1) < (c.throttle > 0.5 ? 5900 : c.brake > 0.1 ? 5600 : 3300) * u && r < (c.throttle > 0.5 ? 4300 : 4000) * u) { this.gear--; this.shiftT = 0.11; this.since = 0; }
  }
  engine(dt, wg, thr) { // retorna el parell que passa per l'embragatge
    const K = this.K, e = this.eng; if (!e.running) { e.w = Math.max(0, e.w - 180 * dt); e.rpm = e.w * RPM; e.boost *= 1 - dt * 5; return 0; }
    const n = e.w * RPM, lim = e.cutT > 0; e.cutT -= dt; if (n > K.cut) e.cutT = 0.035; if (this.shiftT > 0 && this.gear !== 1) thr = Math.min(thr, 0.15);
    const pot = K.boost * sm(1900, 3900, n) * (1 - 0.2 * sm(5600, 7600, n)), tgt = thr > 0.25 ? pot * sm(0.2, 0.85, thr) : this.speed > 6 && K.boost ? 0.28 * sm(2500, 4500, n) : 0; const tau = tgt > e.boost ? 0.62 - 0.36 * sm(2500, 5500, n) : 0.13; if (tgt < e.boost - 0.7 && e.boost > 0.9) e.pop = 1; e.boost += (tgt - e.boost) * Math.min(1, dt / tau);
    const idle = cl((K.idle - n) / 300, 0, 1) * 0.35, t = Math.max(lim ? 0 : thr, idle), drag = (18 + n * 0.0062) * (K.drag ?? 1); const Te = (t * (tab(K.na, n) + drag) * (1 + 0.93 * e.boost * (t > 0.2 ? 1 : 0)) * (0.55 + 0.45 * e.health) - drag);
    const gear = K.gears[this.gear], ratio = gear * K.final, open = this.gear === 1 || this.shiftT > 0.04 || this.ctl.clutch > 0.5 || this.ctl.hand > 0.5; let Tc = 0; if (!open) { const s = e.w - wg * ratio; // embragatge: en arrencar patina entre ralentí i ~4000 voltes
      const bite = Math.abs(wg * ratio) * RPM < 2600 ? sm(K.idle - 100, K.idle + (thr > 0.6 ? 3300 : 1500) * (K.up ?? 7050) / 7050, n) : 1; Tc = cl(s * 26, -430, 640) * Math.max(bite, wg * ratio * RPM > K.idle ? 0.35 : 0); if (Tc < 0 && n < K.idle) Tc = 0; }
    e.w = Math.max(60, e.w + dt * (Te - Tc) / K.Ie / (open ? 1 : 1.35)); e.rpm = e.w * RPM; e.map = e.boost; e.gph = 3 + Math.max(0, Te) * e.w * 3e-4 / 9; this.fuel[0] = Math.max(0, this.fuel[0] - Math.max(0, Te * e.w) * 9.5e-8 * dt); e.temp += ((82 + 14 * thr * (1 - Math.min(1, this.speed / 25))) - e.temp) * dt * 0.02; this.Te = Te; return Tc;
  }
  step(dt, env) {
    const K = this.K, c = this.ctl, q = this.q, v = this.vel, w = this.w, mg = K.m * 9.81, Fn = mg / 4, F = [0, -mg, 0], M = [0, 0, 0]; this.gearbox(dt);
    const f = rot(q, 0, 0, -1, this._f ||= []), r = rot(q, 1, 0, 0, this._r ||= []), u = rot(q, 0, 1, 0, this._u ||= []), wW = rot(q, ...w, this._w ||= []), vf = v[0] * f[0] + v[1] * f[1] + v[2] * f[2], vr = v[0] * r[0] + v[1] * r[1] + v[2] * r[2]; this.beta = Math.abs(vf) > 2 ? Math.atan2(vr, Math.abs(vf)) : 0;
    // direcció: límit segons la velocitat i, amb ajudes, contravolant suau
    const av = Math.abs(vf), geo = Math.atan((K.a + K.b) * 12.5 / Math.max(9, av * av)); let lim = this.assist ? Math.min(K.lock, geo + 0.125) : Math.min(K.lock, geo + 0.24), tgt = c.steer * lim; if (this.assist && av > 6 && vf > 0) tgt = cl(tgt + cl(this.beta, -0.6, 0.6) * 0.62 - w[1] * -0.035, -K.lock, K.lock); this.steer += cl(tgt - this.steer, -dt * 5.2, dt * 5.2);
    // --- transmissió
    const [a0, a1, a2, a3] = this.wh, wf = (a0.w + a1.w) / 2, wr = (a2.w + a3.w) / 2, wg = K.front * wf + (1 - K.front) * wr, ratio = K.gears[this.gear] * K.final; let thr = c.throttle; const rv = this.gear === 0 && this.auto; if (rv) thr = c.brakeRev || 0;
    if (this.assist && av > 4) { const sp = Math.max(...this.wh.map(o => o.sx)); if (sp > 1.35) thr *= cl(1.9 - sp * 0.55, 0.35, 1); }
    const T = this.engine(dt, wg, thr) * ratio * 0.93, visc = c.hand > 0.5 || !K.front || K.front === 1 ? 0 : cl((wf - wr) * 70, -900, 900), Tf = T * K.front - visc, Tr = T * (1 - K.front) + visc; const lf = cl((a0.w - a1.w) * 26, -260, 260), lr = cl((a2.w - a3.w) * 60, -160 - 0.42 * Math.abs(Tr), 160 + 0.42 * Math.abs(Tr)), drive = [Tf / 2 - lf, Tf / 2 + lf, Tr / 2 - lr, Tr / 2 + lr], kd = this.gear === 1 ? 0 : 26 * ratio * ratio * (K.front % 1 ? 0.0625 : 0.5) + 60;
    // --- rodes
    let any = 0, sk = 0; const comp = [0, 0, 0, 0];
    this.wh.forEach((o, i) => { // cota sota la roda
      const ax = o.x, ay = K.R + K.bump + 0.03 - K.h, az = o.z, P = rot(q, ax, ay, az, o.P); P[0] += this.cg[0]; P[1] += this.cg[1]; P[2] += this.cg[2]; const s = env.surface(P[0], P[2], this.S), y = s.y, uy = Math.max(0.3, u[1]); o.kind = s.kind; o.gy = y; const L = (P[1] - y) / uy - K.R, L0 = K.bump + 0.03 + (o.f ? (mg * K.a / (K.a + K.b)) / 2 / K.k[1] : (mg * K.b / (K.a + K.b)) / 2 / K.k[0]); const x = u[1] < 0.15 ? 0 : cl(L0 - L, 0, 0.26); o.cv = (x - o.c) / dt; o.c = x; o.up = L0 - x; comp[i] = x; o.touch = x > 0; });
    for (let i = 0; i < 4; i++) {
      const o = this.wh[i], fr = o.f, steer = fr ? 0 : this.steer; o.ang = (o.ang + o.w * dt) % (Math.PI * 200); let Fz = 0, fx = 0, fy = 0, dF = 0, S = SURF[o.kind];
      if (o.touch) {
        any++; const st = L => Math.max(0, L); let pre = K.k[fr] * comp[i] + (comp[i ^ 1] === undefined ? 0 : K.arb[fr] * (comp[i] - comp[i ^ 1])); const stat = (fr ? K.a : K.b) / (K.a + K.b) * mg / 2 / K.k[fr], over = comp[i] - stat - K.bump; if (over > 0) pre += over * 260e3; Fz = st(pre + cl(o.cv, -4, 4) * (o.cv > 0 ? K.c[fr] : K.r[fr])); Fz = Math.min(Fz, 32e3); if (over > 0.03 && o.cv > 1.2) this.touch = Math.max(this.touch, 0.5);
        const N = env.normal(o.P[0], o.P[2], o.gy, this.Nm), cx = [o.P[0] - this.cg[0], o.gy - this.cg[1], o.P[2] - this.cg[2]], vx = v[0] + wW[1] * cx[2] - wW[2] * cx[1], vy = v[1] + wW[2] * cx[0] - wW[0] * cx[2], vz = v[2] + wW[0] * cx[1] - wW[1] * cx[0];
        const cs = Math.cos(steer), sn = Math.sin(steer); let dx = f[0] * cs + r[0] * sn, dy = f[1] * cs + r[1] * sn, dz = f[2] * cs + r[2] * sn; const dn = dx * N[0] + dy * N[1] + dz * N[2]; dx -= dn * N[0]; dy -= dn * N[1]; dz -= dn * N[2]; const dl = hyp(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl; const lx = dy * N[2] - dz * N[1], ly = dz * N[0] - dx * N[2], lz = dx * N[1] - dy * N[0]; // lateral = endavant × normal → dreta
        const vl = vx * dx + vy * dy + vz * dz, vs = vx * lx + vy * ly + vz * lz, ref = Math.max(Math.abs(vl), 2.2), kx = (o.w * K.R - vl) / Math.max(Math.abs(vl), 3), ky = -vs / ref, wet = 1 - 0.3 * (env.wet || 0) * (o.kind ? 0.5 : 1);
        const sx = kx / S[1], sy = ky / S[2], s = hyp(sx, sy), g = s < 1 ? 2 / (1 + s * s) : (S[3] + (1 - S[3]) / (1 + (s - 1) ** 2 * 0.55)) / s, mu = K.mu * S[0] * wet * (1 - 0.075 * (Fz / Fn - 1)) * (1 - 0.15 * this.damage), D = mu * Fz * g; fx = D * sx; fy = D * sy; dF = D / S[1] / Math.max(Math.abs(vl), 3) * K.R; o.slip = s; o.sx = Math.abs(sx); o.sy = sy; const load = Math.min(1, Fz / Fn); sk = Math.max(sk, load * cl((s - 0.85) * 0.9, 0, 1) * Math.min(1, hyp(vs, o.w * K.R - vl) / 4));
        const rr = -Math.sign(vl) * Math.min(1, Math.abs(vl)) * S[4] * Fz, X = fx + rr; const fX = N[0] * Fz + dx * X + lx * fy, fY = N[1] * Fz + dy * X + ly * fy, fZ = N[2] * Fz + dz * X + lz * fy; F[0] += fX; F[1] += fY; F[2] += fZ; M[0] += cx[1] * fZ - cx[2] * fY; M[1] += cx[2] * fX - cx[0] * fZ; M[2] += cx[0] * fY - cx[1] * fX;
      } else o.slip = o.sx = 0; o.Fz = Fz;
      // gir de la roda, implícit perquè és molt rígid a baixa velocitat
      const I = K.Iw ?? 1.15, den = I + dt * (dF * K.R + ((fr ? 1 - K.front : K.front) ? kd : 0)); o.w += dt * (drive[i] - fx * K.R) / den; let B = c.brake * K.brake[fr] * (rv ? 0 : 1) + (rv ? c.throttle * K.brake[fr] : 0) + (c.park ? 2500 : 0); if (this.assist && o.sx > 1.05 && av > 3 && c.brake > 0) B *= cl(1.9 - o.sx * 0.85, 0.12, 1); if (fr) B += c.hand * K.hand; const db = dt * B / den; o.w = Math.abs(o.w) <= db ? 0 : o.w - Math.sign(o.w) * db;
    }
    this.skid = sk; this.onGround = any > 0; this.agl = any ? 0 : 0.5;
    // --- aerodinàmica
    const wd = env.wind || [0, 0, 0], ax = v[0] - (wd[0] || 0) * 0.5, ay = v[1], az = v[2] - (wd[2] || 0) * 0.5, V = hyp(ax, ay, az), qd = 0.61 * V; F[0] -= qd * K.cda * ax; F[1] -= qd * K.cda * ay; F[2] -= qd * K.cda * az; const df = 0.61 * vf * vf * K.cl; for (let i = 0; i < 3; i++) F[i] -= u[i] * df;
    this.contacts(env, F, M, wW, u, dt);
    // --- integració
    const am = [F[0] / K.m, F[1] / K.m, F[2] / K.m]; for (let i = 0; i < 3; i++) { v[i] += am[i] * dt; this.cg[i] += v[i] * dt; } const k = Math.min(1, dt * 9); this.g += ((am[0] * u[0] + (am[1] + 9.81) * u[1] + am[2] * u[2]) / 9.81 - this.g) * k; this.gx += ((am[0] * r[0] + am[1] * r[1] + am[2] * r[2]) / 9.81 - this.gx) * k; this.gy += ((am[0] * f[0] + am[1] * f[1] + am[2] * f[2]) / 9.81 - this.gy) * k;
    const mb = rot([-q[0], -q[1], -q[2], q[3]], ...M, this._m ||= []), [Ix, Iy, Iz] = K.I; if (this.assist && av > 8 && any > 2) mb[1] -= cl(Math.abs(this.beta) - 0.42, 0, 0.5) * Math.sign(-this.beta) * -3.02 * K.I[1]; w[0] += dt * (mb[0] - (Iz - Iy) * w[1] * w[2]) / Ix; w[1] += dt * (mb[1] - (Ix - Iz) * w[2] * w[0]) / Iy; w[2] += dt * (mb[2] - (Iy - Ix) * w[0] * w[1]) / Iz; const sp = hyp(...w); if (sp > 14) for (let i = 0; i < 3; i++) w[i] *= 14 / sp;
    const [x, y, z, s] = q, h = dt / 2, [p, o, n] = w; q[0] += h * (s * p + y * n - z * o); q[1] += h * (s * o + z * p - x * n); q[2] += h * (s * n + x * o - y * p); q[3] += h * (-x * p - y * o - z * n); const l = hyp(...q); for (let i = 0; i < 4; i++) q[i] /= l;
    this.dist += Math.abs(vf) * dt; this.flip = u[1] < 0.35 && this.tas < 2 ? (this.flip || 0) + dt : 0; this.sync();
  }
  // carrosseria contra el terra, tanques, murs i arbres
  contacts(env, F, M, wW, u, dt) {
    const K = this.K, [W, N, T] = K.half, pts = this._p ||= [[-W, 0.22, -N], [W, 0.22, -N], [-W, 0.24, T], [W, 0.24, T], [-0.5, K.roof, -0.2], [0.5, K.roof, -0.2], [-0.5, K.roof, 1.1], [0.5, K.roof, 1.1], [-W, 0.55, 0], [W, 0.55, 0]], v = this.vel; let hit = 0;
    const push = (c, n, pen, k, cd, mu) => { const vx = v[0] + wW[1] * c[2] - wW[2] * c[1], vy = v[1] + wW[2] * c[0] - wW[0] * c[2], vz = v[2] + wW[0] * c[1] - wW[1] * c[0], vn = vx * n[0] + vy * n[1] + vz * n[2], fn = cl(k * pen - cd * vn, 0, 1.6e5); if (!fn) return; const tx = vx - vn * n[0], ty = vy - vn * n[1], tz = vz - vn * n[2], tl = hyp(tx, ty, tz), ft = tl > 0.01 ? Math.min(mu * fn, tl * 2200) / tl : 0, a = n[0] * fn - tx * ft, b = n[1] * fn - ty * ft, d = n[2] * fn - tz * ft; F[0] += a; F[1] += b; F[2] += d; M[0] += c[1] * d - c[2] * b; M[1] += c[2] * a - c[0] * d; M[2] += c[0] * b - c[1] * a; if (vn < -1) hit = Math.max(hit, -vn); };
    for (const [px, py, pz] of pts) { const p = this.toWorld(px, py, pz), c = [p[0] - this.cg[0], p[1] - this.cg[1], p[2] - this.cg[2]], s = env.surface(p[0], p[2], this.S); if (p[1] < s.y) { const n = env.normal(p[0], p[2], s.y, this.Nm); push(c, [...n], s.y - p[1], 9e4, 5e3, 0.55); } if (env.barrier && py < 1) { const b = env.barrier(p, s); if (b) push(c, b.n, b.d, 2.2e5, 7e3, b.mu); } }
    if (env.obstacles) for (const o of env.obstacles(this.cg[0], this.cg[2])) { const dx = o[0] - this.cg[0], dy = o[1] + 0.5 - this.cg[1], dz = o[2] - this.cg[2]; if (Math.abs(dy) > 1.6) continue; const b = rot([-this.q[0], -this.q[1], -this.q[2], this.q[3]], dx, dy, dz, []), x = cl(b[0], -W, W), z = cl(b[2], -N, T), ex = b[0] - x, ez = b[2] - z, d = hyp(ex, ez), R = o[3]; if (d >= R) continue; let n, pen, cx = x, cz = z; if (d > 1e-4) { n = [-ex / d, 0, -ez / d]; pen = R - d; } else { const s = [b[0] + W, W - b[0], b[2] + N, T - b[2]], i = s.indexOf(Math.min(...s)); n = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]][i]; pen = R + s[i]; } const nw = rot(this.q, ...n, []), c = rot(this.q, cx, 0.05, cz, []); push(c, nw, pen, 3e5, 9e3, 0.4); }
    if (hit > 1.5 && !this.hitT) { this.hit = hit; this.touch = Math.max(this.touch, cl(hit / 7, 0.15, 1.2)); if (hit > 4) { this.damage = Math.min(1, this.damage + (hit - 4) * 0.022); this.eng.health = 1 - this.damage * 0.6; } this.hitT = 0.25; } this.hitT = Math.max(0, (this.hitT || 0) - dt);
  }
}
