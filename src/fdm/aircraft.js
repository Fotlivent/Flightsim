import { atmosphere, G, MPH } from './atmosphere.js';
import { Powerplant, V1650, GAL_KG } from './engine.js';
// Avió d'hèlix (per defecte, el P-51D-25-NA). Sòlid rígid de 6 graus de llibertat amb aerodinàmica per panells:
// la pèrdua, la barrena, l'esmorteïment i la guinyada adversa surten de la geometria.
// Eixos de cos: x = dreta, y = amunt, z = enrere (morro a −z). Quaternió cos→món.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const D = Math.PI / 180;
const wing = () => { const wing = []; for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
  const y0 = i / 6 * 5.64, y1 = (i + 1) / 6 * 5.64, y = (y0 + y1) / 2, c = 2.62 - 1.36 * y / 5.64;
  wing.push({ s, y, x: s * y, yy: -0.55 + y * Math.tan(5 * D), z: -0.045 - 0.012 * y, S: c * 0.94, c, inc: (1.6 - 2.6 * y / 5.64) * D, flap: i < 4 ? 1 : 0, ail: i >= 3 ? [0, 0, 0, 0.35, 1, 0.8][i] : 0, wash: i === 0 ? 0.75 : i === 1 ? 0.12 : 0, tip: 1 - 0.28 * (y / 5.64) ** 4, stall: (17.2 - 1.6 * y / 5.64) * D, stalled: 0, cl: 0 });
} return wing; };
const TAIL = [-1, 1].map(s => ({ s, x: s * 1.05, y: 0.32, z: 5.05, S: 1.95 }));
const FIN = { x: 0, y: 0.95, z: 5.35, S: 1.95 };
// y0 = alçada amb el tren replegat
const GEAR = [
  { x: -1.82, y: -1.98, y0: -0.9, z: -0.82, k: 175e3, c: 15e3, main: 1 },
  { x: 1.82, y: -1.98, y0: -0.9, z: -0.82, k: 175e3, c: 15e3, main: 1 },
  { x: 0, y: -0.86, y0: -0.628, z: 4.72, k: 90e3, c: 7e3, main: 0 },
];
const HULL = [[-5.6, -0.05, 0.2], [5.6, -0.05, 0.2], [0, -0.3, -3.25], [0, -1.02, 0.6], [0, -0.35, 5.2], [0, 1.85, 5.4], [0, 1.0, 0.4], [0, -1.55, -3.0, 'prop']];
// Fitxa de cada avió: masses en kg, inèrcies (capcineig, guinyada, balanceig), braços del combustible,
// resistència paràsita (àrea equivalent en m²), flaps, tren i límits.
export const P51 = {
  type: 'p51', span: 11.28, S: 21.8, empty: 3460, load: 230, I: [13200, 20500, 9000], wing, tail: TAIL, fin: FIN, gears: GEAR, hull: HULL, restH: 1.75, sinkMax: 6.2, maxFn: 260e3, arm: [0, 0, 1.95], fuel: [92, 92, 25], engine: V1650,
  f0: 0.198, fRad: 0.036, fGear: 0.30, zD: -0.55, tFlap: 8, tGear: 7, flapL: 0.92, flapD: 0.085, flapM: 0.085, mdd: 0.70, vne: 505 * MPH, vneT: 'VNE 505 mph', gMax: 11.5, propZ: -2.9, propY: 0.02, tailI: 0.6, elev: [30, 20], feel: [9500, 13500],
};

export class Aircraft {
  constructor(cfg = P51) {
    this.cfg = cfg; this.type = cfg.type; this.gears = cfg.gears; this.hull = cfg.hull; this.restH = cfg.restH; this.sinkMax = cfg.sinkMax; this.maxFn = cfg.maxFn; this.wing = cfg.wing();
    this.pos = [0, 500, 0]; this.vel = [0, 0, -120]; this.q = [0, 0, 0, 1]; this.w = [0, 0, 0];
    this.eng = new Powerplant(cfg.engine);
    this.fuel = [...cfg.fuel]; // galons US: esquerra, dreta, fuselatge
    this.ctl = { pitch: 0, roll: 0, yaw: 0, throttle: 0, prop: 1, mixture: 0.7, mags: 3, boostPump: true, starter: false, primer: false, carbHeat: false, tank: 0, gear: 1, flaps: 0, brakeL: 0, brakeR: 0, trimP: 0, trimR: 0, trimY: 0, canopy: 0, pitotHeat: true };
    this.surf = { elev: 0, ail: 0, rud: 0, flap: 0, gear: 1 };
    this.air = atmosphere(500); this.acc = [0, 0, 0]; this.g = 1; this.ice = 0; this.comp = [0, 0, 0]; this.spin = [0, 0, 0];
    this.crashed = null; this.onGround = false; this.skid = 0; this.alpha = 0; this.beta = 0; this.ias = 0; this.tas = 0; this.mach = 0; this.stall = 0;
    this.F = [0, 0, 0]; this.M = [0, 0, 0]; this.touch = 0; this.bellySlide = 0; this.overG = 0;
  }
  // Col·loca l'avió: posició, rumb/capcineig (rad), velocitat.
  place(x, y, z, hdg, pitch, speed, running = true, oat = 15) {
    this.pos = [x, y, z]; this.w = [0, 0, 0];
    const cy = Math.cos(-hdg / 2), sy = Math.sin(-hdg / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
    this.q = [cy * sp, sy * cp, -sy * sp, cy * cp];
    this.vel = this.toWorld([0, 0, -speed]); if (speed > 30) this.vel[1] = 0;
    this.eng.reset(running, oat); this.crashed = null; this.ice = 0; this.stall = 0; this.bellySlide = 0;
    if (speed > 30) this.eng.cruise?.();
    this.spool = 0;
  }
  toWorld(v) { return rot(this.q, v[0], v[1], v[2], [0, 0, 0]); }
  toBody(v) { const q = this.q; return rot([-q[0], -q[1], -q[2], q[3]], v[0], v[1], v[2], [0, 0, 0]); }
  get mass() { return this.cfg.empty + this.cfg.load + (this.fuel[0] + this.fuel[1] + this.fuel[2]) * GAL_KG + this.ice * 160; }
  get heading() { const f = this.toWorld([0, 0, -1]); return Math.atan2(f[0], -f[2]); }
  get pitch() { return Math.asin(clamp(this.toWorld([0, 0, -1])[1], -1, 1)); }
  get bank() { const r = this.toWorld([1, 0, 0]), u = this.toWorld([0, 1, 0]); return Math.atan2(-r[1], u[1]); }

  step(dt, env) {
    if (this.crashed) return;
    const { ctl: c, surf: s, eng, F, M, cfg: K } = this, PROP = eng.prop;
    const air = env.air(this.pos, this.air);
    // superfícies: límit de força del pilot a alta pressió dinàmica
    const wind = env.wind, va = this.toBody([this.vel[0] - wind[0], this.vel[1] - wind[1], this.vel[2] - wind[2]]);
    const V = Math.hypot(va[0], va[1], va[2]), qd = 0.5 * air.rho * V * V;
    const fe = Math.min(1, K.feel[0] / (qd + 1)), fa = Math.min(1, K.feel[1] / (qd + 1)), k = Math.min(1, dt * 14);
    s.elev += (clamp(c.pitch, -1, 1) * (0.35 + 0.65 * fe) - s.elev) * k;
    s.ail += (clamp(c.roll + c.trimR * 0.2, -1, 1) * (0.25 + 0.75 * fa) - s.ail) * k;
    s.rud += (clamp(c.yaw, -1, 1) * (0.3 + 0.7 * fe) - s.rud) * k;
    s.flap += clamp(c.flaps - s.flap, -dt / K.tFlap, dt / K.tFlap);
    s.gear += clamp(c.gear - s.gear, -dt / K.tGear, dt / K.tGear);
    // motor
    eng.step(dt, c, air, -va[2], this.fuel);
    const mass = this.mass, W = mass * G;
    F[0] = F[1] = F[2] = M[0] = M[1] = M[2] = 0;
    const cgz = (this.fuel[0] * K.arm[0] + this.fuel[1] * K.arm[1] + this.fuel[2] * K.arm[2]) * GAL_KG / mass, w = this.w, wash = Math.max(0, eng.vi);
    const mach = V / air.a, pg = 1 / Math.sqrt(1 - Math.min(0.72, mach) ** 2), dragRise = mach > K.mdd ? 9 * (mach - K.mdd) ** 2.2 : 0;
    const agl = Math.max(0.3, this.pos[1] - env.ground(this.pos[0], this.pos[2])), ge = (16 * agl / K.span) ** 2, gef = ge / (1 + ge);
    const gr = env.gustRate || ZERO;
    const wx = w[0] + gr[0], wy = w[1] + gr[1], wz = w[2] + gr[2];
    const add = (fx, fy, fz, x, y, z) => { F[0] += fx; F[1] += fy; F[2] += fz; M[0] += y * fz - z * fy; M[1] += z * fx - x * fz; M[2] += x * fy - y * fx; };

    // --- ala
    let clSum = 0, stall = 0;
    for (const p of this.wing) {
      const z = p.z - cgz, vx = va[0] + wy * z - wz * p.yy, vy = va[1] + wz * p.x - wx * z, vz = va[2] + wx * p.yy - wy * p.x;
      const u = -vz + p.wash * wash * 1.6, nx = -p.s * 0.087, vn = vy * 0.996 + vx * nx, V2 = u * u + vn * vn, Vp = Math.sqrt(V2) + 0.01;
      const fl = p.flap * s.flap, ad = -p.s * s.ail * p.ail; // comandament dret → aleró esquerre avall
      const a = Math.atan2(-vn, u) + p.inc + 0.0227;
      const lin = 4.75 * pg * p.tip * a + K.flapL * fl + 0.42 * ad;
      const as = p.stall - this.ice * 0.075 - Math.max(0, mach - 0.45) * 0.22 - fl * 0.035;
      const over = Math.abs(a) - as;
      // pèrdua amb histèresi temporal
      p.stalled += (clamp(over / 0.045 + 0.25, 0, 1) - p.stalled) * Math.min(1, dt * (over > 0 ? 14 : 5));
      const plate = 1.05 * Math.sin(2 * a) + 0.3 * fl;
      const cl = lin * (1 - p.stalled) + plate * p.stalled;
      const cd = 0.0072 + 0.064 * gef * cl * cl * (1 - p.stalled) + p.stalled * 1.7 * Math.sin(a) ** 2 + K.flapD * fl * fl + 0.02 * fl + 0.012 * ad * ad + (ad > 0 ? 0.006 : 0) * Math.abs(ad) + dragRise + this.ice * 0.02;
      const Q = 0.5 * air.rho * V2 * p.S, L = Q * cl / Vp, Dg = Q * cd / Vp;
      add(L * u * nx, L * u * 0.996 - Dg * vn, L * vn + Dg * u, p.x, p.yy, z);
      M[0] += Q * p.c * (-0.022 - K.flapM * fl - Math.max(0, mach - 0.72) * 0.35);
      p.cl = cl; clSum += cl * p.S; stall = Math.max(stall, p.stalled * (V > 25 ? 1 : 0));
    }
    const CL = clSum / K.S;
    // --- cua horitzontal
    const eps = (0.095 * CL * (0.6 + 0.4 * gef)), el = s.elev > 0 ? s.elev * K.elev[0] * D : s.elev * K.elev[1] * D;
    const FIN = K.fin; for (const p of K.tail) {
      const z = p.z - cgz, vy = va[1] + wz * p.x - wx * z, u = -va[2] - wx * p.y + wy * p.x + wash * 1.25;
      const V2 = u * u + vy * vy, a = Math.atan2(-vy, u) - eps + K.tailI * D - 0.52 * (el + c.trimP * 9 * D);
      const cl = Math.abs(a) < 0.3 ? 3.9 * a : Math.sign(a) * 1.0, Q = 0.5 * air.rho * V2 * p.S;
      add(0, Q * cl, Q * (0.009 + 0.085 * cl * cl), p.x, p.y, z);
    }
    // --- deriva i timó (amb el remolí de l'hèlix)
    {
      const z = FIN.z - cgz, swirl = eng.torque / (air.rho * PROP.area * (Math.abs(va[2]) + wash + 12) * 1.7) * 0.30;
      const vx = va[0] + wy * z - wz * FIN.y - swirl, u = -va[2] + wash * 1.1 - wx * FIN.y, V2 = u * u + vx * vx;
      const a = Math.atan2(vx, u) + 0.55 * (s.rud * 28 * D + c.trimY * 9 * D) + 1.0 * D;
      const cl = Math.abs(a) < 0.34 ? 3.0 * a : Math.sign(a) * 0.95, Q = 0.5 * air.rho * V2 * FIN.S;
      add(-Q * cl, 0, Q * (0.009 + 0.1 * cl * cl), 0, FIN.y, z);
    }
    // --- fuselatge, tren, radiador
    const open = 0.10 * c.canopy;
    const f0 = K.f0 + K.fRad * eng.radiator + K.fGear * s.gear + open + this.ice * 0.03 + dragRise * 4;
    const qv = 0.5 * air.rho * V;
    add(-qv * va[0] * 5.2, -qv * va[1] * 2.6, -qv * va[2] * f0, 0, -0.04 - 0.35 * s.gear * 0.3, K.zD - cgz);
    M[0] += -air.rho * V * wx * 14; M[1] += -air.rho * V * wy * 16; M[2] += -air.rho * V * wz * 6;
    // --- hèlix: tracció, parell, factor P i precessió giroscòpica
    const alpha = V > 5 ? Math.atan2(-va[1], -va[2]) : 0, beta = V > 5 ? Math.asin(clamp(va[0] / V, -1, 1)) : 0;
    add(0, 0, -eng.thrust, 0.32 * Math.sin(alpha), K.propY + 0.32 * Math.sin(beta), K.propZ - cgz);
    M[2] += eng.torque * 0.82;
    const H = PROP.spin * eng.rpm * eng.gear * Math.PI / 30; // vector (0,0,−H)
    M[0] += w[1] * H; M[1] += -w[0] * H;

    // --- pes (al marc de cos) i tren d'aterratge
    const gb = this.toBody([0, -W, 0]); F[0] += gb[0]; F[1] += gb[1]; F[2] += gb[2];
    this.ground(dt, env, cgz, add);
    if (this.crashed) return;

    this.integrate(dt, mass, K.I[0], K.I[1], K.I[2], gb);
    // --- magnituds derivades
    this.alpha = alpha; this.beta = beta; this.tas = V; this.mach = mach; this.CL = CL; this.stall = stall; this.agl = agl;
    this.ias = Math.sqrt(2 * Math.max(0, qd * (1 + mach * mach / 4)) / 1.225);
    if (!c.pitotHeat && this.ice > 0.25) this.ias *= 0.3;
    // gel a la cèl·lula
    const tc = air.T - 273.15, inCloud = env.cloud || 0;
    const grow = inCloud > 0.3 && tc < 0 && tc > -20 ? 0.0035 * inCloud : tc > 1 ? -0.02 : -0.0006;
    this.ice = clamp(this.ice + grow * dt, 0, 1);
    if (Math.abs(this.g) > K.gMax) this.crash('Fallada estructural: massa g');
    if (this.ias > K.vne * 1.12) this.crash(`Fallada estructural: velocitat excessiva (${K.vneT})`);
  }

  // Suma de forces i moments F, M → velocitats, posició i actitud.
  integrate(dt, mass, Ix, Iy, Iz, gb) {
    const { F, M, w } = this;
    const ax = F[0] / mass, ay = F[1] / mass, az = F[2] / mass;
    this.acc = [ax - gb[0] / mass, ay - gb[1] / mass, az - gb[2] / mass];
    this.g += ((ay - gb[1] / mass) / G - this.g) * Math.min(1, dt * 12);
    const aw = this.toWorld([ax, ay, az]);
    w[0] += (M[0] - (Iz - Iy) * w[1] * w[2]) / Ix * dt;
    w[1] += (M[1] - (Ix - Iz) * w[2] * w[0]) / Iy * dt;
    w[2] += (M[2] - (Iy - Ix) * w[0] * w[1]) / Iz * dt;
    for (let i = 0; i < 3; i++) { w[i] = clamp(w[i], -7, 7); this.vel[i] += aw[i] * dt; this.pos[i] += this.vel[i] * dt; }
    const [qx, qy, qz, qw] = this.q, h = dt / 2;
    const q = this.q;
    q[0] += h * (qw * w[0] + qy * w[2] - qz * w[1]); q[1] += h * (qw * w[1] + qz * w[0] - qx * w[2]);
    q[2] += h * (qw * w[2] + qx * w[1] - qy * w[0]); q[3] += h * (-qx * w[0] - qy * w[1] - qz * w[2]);
    const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l;
  }

  ground(dt, env, cgz, add) {
    const GEAR = this.gears;
    if (env.ship) { env.ship.touch(this, dt, add); if (this.crashed) return; }
    // velocitats relatives a la superfície: la coberta d'un vaixell es mou
    const sv = env.surfVel?.(this.pos[0], this.pos[2]), { ctl: c, surf: s } = this, v = sv ? [this.vel[0] - sv[0], this.vel[1] - sv[1], this.vel[2] - sv[2]] : this.vel, w = this.w;
    this.onGround = false; this.skid = 0;
    const lim = this.agl > 6 && this.pos[1] - env.ground(this.pos[0], this.pos[2]) > 8;
    if (lim) { this.comp[0] = this.comp[1] = this.comp[2] = 0; return; }
    const N = env.normal(this.pos[0], this.pos[2]), nb = this.toBody(N);
    for (let i = 0; i < 3; i++) {
      const g = GEAR[i], z = g.z - cgz, y = g.y0 + (g.y - g.y0) * s.gear;
      const r = this.toWorld([g.x, y, z]), px = this.pos[0] + r[0], pz = this.pos[2] + r[2];
      const pen = (env.ground(px, pz) - (this.pos[1] + r[1])) * N[1];
      if (pen <= 0) { this.comp[i] = 0; continue; }
      // velocitat del punt en eixos de cos
      const vb = this.toBody(v); vb[0] += w[1] * z - w[2] * y; vb[1] += w[2] * g.x - w[0] * z; vb[2] += w[0] * y - w[1] * g.x;
      const vn = vb[0] * nb[0] + vb[1] * nb[1] + vb[2] * nb[2];
      if (i < 2 && vn < -this.sinkMax) return this.crash('Aterratge massa dur');
      if (this.comp[i] === 0 && this.tas > 20) this.touch = Math.max(this.touch, 0.3 + Math.min(1, -vn / 3));
      this.comp[i] = pen; this.onGround = true;
      const soft = env.surface(px, pz);
      if (soft === 'water') return this.crash('Amaratge: l’avió s’ha enfonsat');
      const Fn = clamp(g.k * pen - g.c * vn, 0, this.maxFn);
      // direcció de rodament (roda de cua orientable o lliure)
      let st = 0, latMu = 0.85;
      if (g.nose) { st = -clamp(c.yaw, -1, 1) * g.nose / (1 + (this.tas / 9) ** 2); latMu = 0.8; } else if (!g.main) { const locked = c.pitch > -0.15; st = locked ? clamp(c.yaw, -1, 1) * 12 * D * (this.tas < 25 ? 1 : 0.4) : 0; latMu = locked ? 0.75 : 0.12; }
      let fx = -Math.sin(st), fz = -Math.cos(st), fy = 0, d = fx * nb[0] + fz * nb[2]; fx -= d * nb[0]; fy -= d * nb[1]; fz -= d * nb[2];
      let l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
      const sx = fy * nb[2] - fz * nb[1], sy = fz * nb[0] - fx * nb[2], sz = fx * nb[1] - fy * nb[0];
      const vf = vb[0] * fx + vb[1] * fy + vb[2] * fz, vs = vb[0] * sx + vb[1] * sy + vb[2] * sz;
      const br = i === 0 ? c.brakeL : i === 1 ? c.brakeR : 0, wet = env.wet || 0;
      const muR = (soft === 'grass' ? 0.055 : 0.018) + br * (soft === 'grass' ? 0.35 : 0.5 - 0.2 * wet);
      const Ff = -clamp(vf * (br > 0.9 ? 8 : 2.2), -1, 1) * muR * Fn, Fs = -clamp(vs * 0.9, -1, 1) * latMu * (1 - 0.25 * wet) * Fn;
      if (Math.abs(vs) > 2.5 || (br > 0.8 && vf > 12)) this.skid = Math.max(this.skid, Math.min(1, Math.abs(vs) / 6 + br * 0.4));
      add(nb[0] * Fn + fx * Ff + sx * Fs, nb[1] * Fn + fy * Ff + sy * Fs, nb[2] * Fn + fz * Ff + sz * Fs, g.x, y, z);
    }
    // --- cèl·lula contra el terra
    for (const h of this.hull) {
      const r = this.toWorld(h), px = this.pos[0] + r[0], pz = this.pos[2] + r[2], pen = env.ground(px, pz) - (this.pos[1] + r[1]);
      if (pen <= 0) continue;
      if (env.surface(px, pz) === 'water') return this.crash('Impacte contra el mar');
      const vb = this.toBody(v), vn = v[0] * N[0] + v[1] * N[1] + v[2] * N[2], sp = Math.hypot(...v);
      const belly = h[3] === 'belly' || (h[0] === 0 && h[1] < -0.2);
      if (vn < -4.5 || (!belly && sp > 22) || h[1] > 0.9 || N[1] < 0.93 && sp > 20) return this.crash('Impacte contra el terreny');
      if (h[3] === 'prop') { if (this.eng.running && this.eng.rpm > 300) { this.eng.health = 0; this.bellySlide = 1; } continue; }
      const Fn = clamp(3e5 * pen - 2.5e4 * (vn), 0, 2e5), k = 0.45 * Fn * Math.min(1, sp * 0.8) / (sp + 0.01);
      this.onGround = true; this.bellySlide = 1; this.skid = Math.min(1, sp / 15);
      add(nb[0] * Fn - vb[0] * k, nb[1] * Fn - vb[1] * k, nb[2] * Fn - vb[2] * k, h[0], h[1], h[2] - cgz);
    }
  }
  crash(why) { this.crashed = why; this.vel = [0, 0, 0]; this.w = [0, 0, 0]; this.eng.stop(); }
}
const ZERO = [0, 0, 0];
export function rot(q, x, y, z, o) {
  const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
  o[0] = x + w * tx + b * tz - c * ty; o[1] = y + w * ty + c * tx - a * tz; o[2] = z + w * tz + a * ty - b * tx;
  return o;
}
