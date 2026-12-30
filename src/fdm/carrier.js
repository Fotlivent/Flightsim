// Portaavions de la classe Nimitz navegant: coberta mòbil, catapultes, cables i senda.
// Eixos del vaixell: x = estribord, z = popa (proa a −z), y sobre la línia de flotació.
const D = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const DECK = 19.5, ANG = 9 * D, GS = 3.5 * D;
export const OUTLINE = [[-19, -166], [19, -166], [22, -135], [25, -98], [36, -84], [38, -20], [38, 112], [30, 134], [26, 150], [26, 166], [-16, 166], [-22, 140], [-28, 100], [-37, 62], [-43, 28], [-43, -72], [-38, -86], [-25, -100], [-21, -135]];
export const ISLAND = [24.5, 34.5, 38, 74, 46]; // x0, x1, z0, z1, alçada
export const CATS = [{ x: 11, z: -58, a: 0 }, { x: -11, z: -58, a: 0 }, { x: -24, z: 24, a: -4 * D }], STROKE = 94;
export const RAMP = [8, 163], WIRES = [52, 64, 76, 88], AIM = 70, RUNOUT = 95;
export const HOOK = { y: -0.1, z: 6.4, L: 2.7, a: 55 * D };
const sA = Math.sin(ANG), cA = Math.cos(ANG);
const inside = (x, z) => { let k = false; for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) { const [a, b] = OUTLINE[i], [c, d] = OUTLINE[j]; if (b > z !== d > z && x < (c - a) * (z - b) / (d - b) + a) k = !k; } return k; };

export class Carrier {
  constructor(x = 0, z = 0) { this.home = [x, z]; this.sea = 10; this.wf = 0; this.wv = 5; this.auto = true; this.reset(); }
  reset() { this.x = this.home[0]; this.z = this.home[1]; this.hdg = this.wf; this.spd = this.want(); this.t = 0; this.yr = 0; this.cat = null; this.wire = null; this.pu = null; this.ev = []; this.back = false; this.groove = null; this.motion(0); }
  want() { return clamp(13.9 - this.wv, 4, 15); } // 27 kt de vent sobre coberta
  wind(from, ms) { this.wf = from; this.wv = ms; this.sea = ms / 0.5144; }
  motion(dt) {
    this.t += dt; const t = this.t, k = 0.15 + (this.sea / 30) ** 1.6; const o = [this.dy, this.p, this.r];
    this.dy = k * (0.75 * Math.sin(t * 0.66) + 0.35 * Math.sin(t * 0.91 + 1)); this.p = k * D * (0.5 * Math.sin(t * 0.61 + 0.5) + 0.25 * Math.sin(t * 0.83)); this.r = k * D * (0.8 * Math.sin(t * 0.43) + 0.3 * Math.sin(t * 0.57 + 2));
    if (dt) { this.vy = (this.dy - o[0]) / dt; this.vp = (this.p - o[1]) / dt; this.vr = (this.r - o[2]) / dt; } else this.vy = this.vp = this.vr = 0;
    this.s = Math.sin(this.hdg); this.c = Math.cos(this.hdg);
  }
  step(dt, ac) {
    // rumb al vent; amb l'avió lluny torna a la zona d'operacions si se n'ha allunyat
    const far = !ac || Math.hypot(ac.pos[0] - this.x, ac.pos[2] - this.z) > 12000, hx = this.home[0] - this.x, hz = this.home[1] - this.z, hd = Math.hypot(hx, hz);
    if (hd > 15000) this.back = true; if (hd < 2000) this.back = false;
    const to = this.back ? Math.atan2(hx, -hz) : this.wf; this.yr = far ? clamp(wrap(to - this.hdg) * 0.05, -1 * D, 1 * D) : this.yr * (1 - Math.min(1, dt));
    this.hdg += this.yr * dt; this.spd += clamp(this.want() - this.spd, -0.05, 0.05) * dt; this.x += Math.sin(this.hdg) * this.spd * dt; this.z -= Math.cos(this.hdg) * this.spd * dt; this.motion(dt);
  }
  local(x, z) { const a = x - this.x, b = z - this.z; return [a * this.c + b * this.s, -a * this.s + b * this.c]; }
  world(lx, lz) { return [this.x + lx * this.c - lz * this.s, this.z + lx * this.s + lz * this.c]; }
  dir(a = 0) { return [Math.sin(this.hdg + a), -Math.cos(this.hdg + a)]; }
  hAt(lx, lz) { return DECK + this.dy + lx * this.r - lz * this.p; }
  // alçada de coberta en un punt del món, o null si és fora
  deck(x, z) { if (Math.abs(x - this.x) + Math.abs(z - this.z) > 300) return null; const [a, b] = this.local(x, z); return inside(a, b) ? this.hAt(a, b) : null; }
  velAt(x, z) { const a = x - this.x, b = z - this.z, [lx, lz] = this.local(x, z); return [this.s * this.spd - b * this.yr, this.vy + lx * this.vr - lz * this.vp, -this.c * this.spd + a * this.yr]; }
  normal() { const lx = -this.r, lz = this.p; const l = Math.hypot(lx, 1, lz); return [(lx * this.c - lz * this.s) / l, 1 / l, (lx * this.s + lz * this.c) / l]; }
  // Embolcalla el terreny: només hi ha coberta si l'avió hi és a sobre
  wrap(env, ac) {
    const on = () => ac().pos[1] > DECK + this.dy - 1.5, e = Object.create(env); e.ship = this;
    e.ground = (x, z) => { const h = on() ? this.deck(x, z) : null; return h ?? env.ground(x, z); };
    e.normal = (x, z) => (on() && this.deck(x, z) !== null ? this.normal() : env.normal(x, z));
    e.surface = (x, z) => (on() && this.deck(x, z) !== null ? 'runway' : env.surface(x, z));
    e.surfVel = (x, z) => (on() && this.deck(x, z) !== null ? this.velAt(x, z) : null); return e;
  }
  // coordenades sobre l'eix de la pista obliqua: u des de la popa, w a la dreta
  lane(x, z) { const [a, b] = this.local(x, z), p = a - RAMP[0], q = b - RAMP[1]; return [-p * sA - q * cA, p * cA - q * sA]; }
  // Desviacions respecte de la senda de 3,5° (referides al punt del ganxo)
  approach(ac) {
    const [u, w] = this.lane(ac.pos[0], ac.pos[2]), [th, tu] = ac.trapRef || [3.3, 7.8], d = AIM - (u - tu), h = ac.pos[1] - th - DECK, v = this.velAt(this.x, this.z), fb = this.hdg - ANG;
    const rx = ac.vel[0] - v[0], rz = ac.vel[2] - v[2], f = this.dir(-ANG), close = rx * f[0] + rz * f[1], lat = -rx * f[1] + rz * f[0];
    return { d, h, w, close, lat, fb, gs: Math.atan2(h, Math.max(30, d)) / D - GS / D, loc: Math.atan2(w, Math.max(150, d + 150)) / D, align: wrap(ac.heading - fb) };
  }
  valid(ac) { const a = this.approach(ac); return a.d > 40 && a.d < 11000 && Math.abs(a.align) < 40 * D && Math.abs(a.w) < 300 + a.d * 0.35 && a.h < 900; }
  seat(ac, i = 0) { const k = CATS[i], [x, z] = this.world(k.x, k.z), f = this.dir(k.a); ac.place(x, this.hAt(k.x, k.z) + ac.restH, z, this.hdg + k.a, 0, 0, true); ac.vel = [f[0] * this.spd, 0, f[1] * this.spd]; ac.onGround = true; ac.launchT = null; this.cat = { i, st: 'set', s: 0 }; this.wire = null; this.pu = null; }
  // la salutació: només amb els motors a potència militar o més
  fire(ac) { if (this.cat?.st !== 'set') return false; if (ac.ctl.throttle < 0.75 || ac.eng.L.n2 < 88 || ac.eng.R.n2 < 88) return 'gas'; const wod = this.spd + this.wv * Math.cos(this.wf - this.hdg); this.cat.st = 'run'; this.cat.a = Math.max(50, 81 - wod) ** 2 / 2 / STROKE; this.ev.push(['cat']); return true; }

  // Forces del vaixell sobre l'avió; es crida des del càlcul del terra.
  touch(ac, dt, add) {
    if (ac.launchT !== null && ac.launchT !== undefined && (ac.launchT += dt) > 6) ac.launchT = null;
    if (Math.abs(ac.pos[0] - this.x) + Math.abs(ac.pos[2] - this.z) > 400 || ac.pos[1] > 90) { this.cat = this.wire = this.pu = null; ac.hookA = (ac.hookP || HOOK).a * (ac.surf.hook ?? 0); return; }
    const HK = ac.hookP || HOOK, nz = ac.gears[2].z;
    // --- xoc amb el buc, la popa o l'illa
    const sw = (ac.surf.sweep ?? 20) * D, tip = ac.type === 'f14' ? [[-9.8 * Math.cos(sw - 0.35), 0.3, 1 + 7 * Math.sin(sw - 0.35)], [9.8 * Math.cos(sw - 0.35), 0.3, 1 + 7 * Math.sin(sw - 0.35)]] : ac.naval ? [[-6.5, 0.1, 2.4], [6.5, 0.1, 2.4]] : [];
    const pts = [...ac.hull, ...tip, ...ac.gears.map(g => [g.x, g.y0 + (g.y - g.y0) * ac.surf.gear, g.z])];
    for (const p of pts) { const r = ac.toWorld(p), y = ac.pos[1] + r[1], [a, b] = this.local(ac.pos[0] + r[0], ac.pos[2] + r[2]); if (y < this.hAt(a, b) - 1.1 && inside(a, b)) return ac.crash(b > 150 ? 'Impacte contra la popa del portaavions' : 'Impacte contra el portaavions'); if (a > ISLAND[0] && a < ISLAND[1] && b > ISLAND[2] && b < ISLAND[3] && y < ISLAND[4]) return ac.crash('Impacte contra l’illa del portaavions'); }
    if (!ac.naval) return;
    const m = ac.mass, Fw = ac.toWorld(ac.F), sv = this.velAt(ac.pos[0], ac.pos[2]), vx = ac.vel[0] - sv[0], vz = ac.vel[2] - sv[2], push = (fx, fz, y = 0, z = 0) => { const b = ac.toBody([fx, 0, fz]); add(b[0], b[1], b[2], 0, y, z); };
    const hold = (ex, ez) => push(m * (clamp(-60 * ex, -5, 5) - 14 * vx) - Fw[0], m * (clamp(-60 * ez, -5, 5) - 14 * vz) - Fw[2]);
    // --- catapulta
    const [lx, lz] = this.local(ac.pos[0], ac.pos[2]);
    if (!this.cat && !this.wire && ac.onGround && Math.hypot(vx, vz) < 2.5) for (let i = 0; i < CATS.length; i++) { const k = CATS[i]; if (Math.abs(lx - k.x) < 2 && Math.abs(lz - k.z) < 3 && Math.abs(wrap(ac.heading - this.hdg - k.a)) < 10 * D) { this.cat = { i, st: 'set', s: 0 }; this.ev.push(['set']); } }
    if (this.cat) {
      const K = CATS[this.cat.i], f = this.dir(K.a), [x0, z0] = this.world(K.x, K.z), ex = ac.pos[0] - x0, ez = ac.pos[2] - z0;
      if (this.cat.st === 'set') hold(ex, ez);
      else {
        const s = ex * f[0] + ez * f[1], off = -ex * f[1] + ez * f[0], vl = -vx * f[1] + vz * f[0]; this.cat.s = s;
        const F = Math.max(0, m * this.cat.a - (Fw[0] * f[0] + Fw[2] * f[1])); push(f[0] * F, f[1] * F); const L = clamp(-off * 2e5 - vl * 6e4, -1.5e5, 1.5e5); push(-f[1] * L, f[0] * L, -1.5, nz); add(0, -3e4, 0, 0, 0, nz); // la barra de llançament estira avall
        if (s >= STROKE) { this.cat = null; ac.launchT = 0; this.ev.push(['off', ac.ias]); }
      }
    }
    // --- ganxo: arrossega per coberta i pot agafar un dels quatre cables
    const down = ac.surf.hook ?? 0, P = ac.toWorld([0, HK.y, HK.z]), hp = ac.pos[1] + P[1] - this.hAt(lx, lz), over = this.deck(ac.pos[0] + P[0], ac.pos[2] + P[2]) !== null;
    ac.hookA = over && down > 0.05 ? clamp(Math.asin(clamp(hp / HK.L, -1, 1)) - ac.pitch, 0, HK.a * down) : HK.a * down;
    const H = ac.toWorld([0, HK.y - Math.sin(HK.a * down) * HK.L, HK.z + Math.cos(HK.a * down) * HK.L]), hx = ac.pos[0] + H[0], hz = ac.pos[2] + H[2], [u, w] = this.lane(hx, hz), f = this.dir(-ANG), v = vx * f[0] + vz * f[1], hh = ac.pos[1] + H[1] - this.hAt(...this.local(hx, hz));
    if (!this.wire && !this.cat && down > 0.9 && this.pu !== null && v > 12 && hh < 0.1 && Math.abs(w) < 13) for (let i = 0; i < 4; i++) if (this.pu < WIRES[i] && u >= WIRES[i]) { this.wire = { i, u0: u, st: 'run', v0: v, w }; this.ev.push(['trap', i + 1, v]); break; }
    if (this.auto && ac.onGround && down > 0.9 && !this.wire && !this.cat && v > 25) { ac.ctl.throttle = Math.max(ac.ctl.throttle, 0.8); if (!this.bolt && u > WIRES[3] + 8) { this.bolt = true; ac.launchT = 0; this.ev.push(['bolter']); } } if (!ac.onGround && u < 0) this.bolt = false;
    this.pu = u;
    if (this.wire) {
      const W = this.wire, x = u - W.u0; W.x = x; W.h = [hx, ac.pos[1] + H[1], hz];
      if (W.st === 'run') {
        const a = Math.min(38, v * v / 2 / Math.max(1.5, RUNOUT - x)) * Math.min(1, 0.2 + x / 9), F = Math.max(0, m * a + (Fw[0] * f[0] + Fw[2] * f[1])); push(-f[0] * F, -f[1] * F, -0.8, 7.9); const L = clamp(-(w - W.w * 0.5) * 1.5e4 - (-vx * f[1] + vz * f[0]) * 2e4, -8e4, 8e4); push(-f[1] * L, f[0] * L, -0.8, 0);
        if (v < 1) { W.st = 'hold'; W.p = this.local(ac.pos[0], ac.pos[2]); this.ev.push(['stop', W.i + 1]); if (this.auto) ac.ctl.throttle = 0; }
      } else { const [x0, z0] = this.world(...W.p); hold(ac.pos[0] - x0, ac.pos[2] - z0); if (ac.ctl.throttle < 0.35 && ac.eng.thrust < 6e4) { this.wire = null; ac.ctl.hook = 0; ac.ctl.park = true; this.ev.push(['free']); } }
    }
  }
  // Avaluació de l'oficial de senyals (LSO) entre els 1.300 m i la popa
  lso(ac, dt) {
    if (ac.onGround || ac.surf.gear < 0.9) return null;
    const a = this.approach(ac); if (a.d < 40 && a.d > -250) return null; if (a.d > 1300 || !this.valid(ac)) { this.groove = null; return null; }
    const g = this.groove ||= { t: 0, gs: 0, loc: 0, aoa: 0, worst: 0, n: 0 }, e = Math.abs(a.gs), l = Math.abs(a.loc), k = Math.abs(ac.units - 15); g.t += dt; g.gs += e * dt; g.loc += l * dt; g.aoa += k * dt; g.worst = Math.max(g.worst, a.d > 150 ? e : 0);
    if (a.d > 90 && a.d < 700 && (a.gs < -1.1 || a.gs > 2 || l > 3)) return 'WAVE OFF! Gas a fons i amunt';
    return a.gs < -0.6 ? 'Potència! Vas baix' : a.gs > 0.8 ? 'Vas alt' : a.loc > 1.1 ? 'Vine a l’esquerra' : a.loc < -1.1 ? 'Vine a la dreta' : ac.units > 17 ? 'Vas lent' : ac.units < 12.5 ? 'Vas ràpid' : null;
  }
  grade(wire) { const g = this.groove; this.groove = null; if (!g || g.t < 3) return null; const s = g.gs / g.t / 0.35 + g.loc / g.t / 0.7 + g.aoa / g.t / 2 + (wire === 1 ? 1 : 0); return s < 1.3 ? 'OK' : s < 2.4 ? '(OK), correcte' : s < 4 ? 'Fair, just' : 'No grade, insuficient'; }
}
