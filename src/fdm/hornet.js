import { Aircraft } from './aircraft.js';
import { TwinEngines, F414, sm, clamp } from './f110.js';
import { G, KT } from './atmosphere.js';
// Boeing F/A-18F Super Hornet (Block II). Coeficients en funció de l'angle d'atac i el Mach, amb les
// superfícies que mouen els ordinadors de vol: flaps de vora d'atac i de sortida, alerons abatibles,
// estabilitzadors diferencials i timons que convergeixen. Origen al centre de gravetat.
const D = Math.PI / 180, LB = 0.45359, S = 46.45, B = 13.05, C = 3.51, EMPTY = 14875, LOAD = 1180;
const lerp = (a, b, t) => a + (b - a) * t;
const tab = (T, v) => { if (v <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (v <= T[i][0]) return lerp(T[i - 1][1], T[i][1], (v - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T[T.length - 1][1]; };
const WAVE = [[0.80, 0], [0.86, 0.0018], [0.91, 0.009], [0.96, 0.0235], [1.05, 0.036], [1.15, 0.040], [1.3, 0.039], [1.6, 0.037], [1.9, 0.036]];
const GEAR = [
  { x: -1.60, y: -2.36, y0: -0.8, z: 0.78, k: 540e3, c: 62e3, main: 1 },
  { x: 1.60, y: -2.36, y0: -0.8, z: 0.78, k: 540e3, c: 62e3, main: 1 },
  { x: 0, y: -2.32, y0: -0.8, z: -4.75, k: 200e3, c: 26e3, main: 0, nose: 60 * D },
];
const HULL = [[0, -0.1, -10.2], [0, -0.74, -5.5, 'belly'], [-1.1, -0.84, -1, 'belly'], [1.1, -0.84, -1, 'belly'], [-0.8, -0.6, 7.2, 'belly'], [0.8, -0.6, 7.2, 'belly'], [-1.95, 2.5, 6], [1.95, 2.5, 6], [0, 1.6, -5], [-6.5, 0.1, 2.4], [6.5, 0.1, 2.4]];
export const FULL18 = 13550; // lb de combustible intern de la versió biplaça
export const ONSPEED = 8.1 * D;

export class SuperHornet extends Aircraft {
  constructor() {
    super(); this.type = 'f18'; this.jet = this.naval = true; this.eng = new TwinEngines(F414); this.gears = GEAR; this.hull = HULL.map(h => [...h]); this.restH = 2.24; this.sinkMax = 8.4; this.maxFn = 900e3;
    this.fuel = [FULL18 / 2, FULL18 / 2]; Object.assign(this.ctl, { sweepMan: null, brake: 0, cut: [false, false], detent: 0.8, hook: 0 }); Object.assign(this.surf, { brake: 0, stab: 0, ds: 0, lef: 0, tef: 0, tefL: 0, tefR: 0, ailL: 0, ailR: 0, rudL: 0, rudR: 0, hook: 0 });
    this.fbw = true; this.onSpeed = ONSPEED; this.aLim = 0.60; this.gCmd = 6.5; this.rollRate = 3.5; // els ordinadors de vol treballen també en mode realista
    this.hookP = { y: -0.42, z: 5.6, L: 2.45, a: 55 * D }; this.trapRef = [3.32, 7.0];
    this.launchT = null; this.hookA = 0; this.burned = 0; this.sigma = 0; this.maxG = 1; this.startT = null; this.qbar = 0; this.vapor = 0; this.lex = 0;
  }
  get mass() { return EMPTY + LOAD + (this.fuel[0] + this.fuel[1]) * LB + this.ice * 300; }
  get units() { return this.ias > 25 ? clamp(15 + (this.alpha - ONSPEED) / D, 0, 40) : 0; } // escala comuna amb l'LSO: 15 = velocitat correcta
  place(x, y, z, hdg, pitch, speed, running = true, oat = 15) {
    super.place(x, y, z, hdg, speed > 30 ? pitch : 0, speed, running, oat); const c = this.ctl, s = this.surf; Object.assign(c, { sweepMan: null, brake: 0, cut: [!running, !running], trimP: 0 }); for (const k of ['brake', 'stab', 'ds', 'lef', 'tef', 'tefL', 'tefR', 'ailL', 'ailR', 'rudL', 'rudR', 'hook']) s[k] = 0; c.hook = 0;
    this.sigma = 0; this.maxG = 1; this.startT = null; this.qbar = 0; this.vapor = 0; this.lex = 0; this.launchT = null;
    if (speed > 30) for (const e of [this.eng.L, this.eng.R]) { e.n2 = 88; e.n1 = 85; e.egt = 700; e.ff = 3600; e.noz = 0.1; }
  }
  autostart() { this.startT = 0; this.ctl.canopy = 0; } // amb l'APU: motor dret i després esquerre
  stepStart(dt) {
    if (this.startT === null) return; this.startT += dt; const { L, R } = this.eng, c = this.ctl; c.throttle = Math.min(c.throttle, 0.02);
    if (!R.running || R.n2 < 60) { R.crank = R.n2 < 50; if (R.n2 > 19) c.cut[1] = false; } else if (!L.running || L.n2 < 60) { L.crank = L.n2 < 50; if (L.n2 > 19) c.cut[0] = false; } else this.startT = null;
    if (this.startT > 90) this.startT = null;
  }

  step(dt, env) {
    if (this.crashed) return;
    const { ctl: c, surf: s, eng, F, M: Mo, w } = this, air = env.air(this.pos, this.air), wind = env.wind;
    const va = this.toBody([this.vel[0] - wind[0], this.vel[1] - wind[1], this.vel[2] - wind[2]]), V = Math.hypot(va[0], va[1], va[2]), M = V / air.a, q = 0.5 * air.rho * V * V;
    const alpha = V > 8 ? Math.atan2(-va[1], -va[2]) : 0, beta = V > 8 ? Math.asin(clamp(va[0] / V, -1, 1)) : 0, ca = Math.cos(alpha), sa = Math.sin(alpha), ad = alpha / D, wow = this.onGround;
    const go = (k, to, sec) => { s[k] += clamp(to - s[k], -dt / sec, dt / sec); };

    // --- programa de flaps: vora d'atac segons l'angle d'atac i el Mach; alerons abatuts amb flaps fora
    go('flap', c.flaps, 4); go('hook', c.hook, 1.6); if (!env.ship) this.hookA = this.hookP.a * s.hook; go('gear', c.gear, 5); go('brake', c.brake * (c.throttle > 0.85 ? 0 : 1), 1.1);
    const man = 1 - sm((M - 0.75) / 0.35), pa = s.flap;
    go('lef', wow && V < 40 ? (pa > 0.05 ? 0.35 : 0) : clamp((ad - 1) * 1.55 / 34, 0, 1) * man * (1 - pa) + pa * clamp(0.30 + (ad - 4) * 0.05, 0.2, 1), 1.2);
    go('tef', lerp(clamp((ad - 3) / 9, 0, 1) * 0.5 * man * (1 - sm((ad - 20) / 10)), 1, pa), 1.5); // 1 = 40°

    // --- comandaments: rolls amb alerons, flaps i estabilitzador diferencials
    const sup = sm((M - 0.9) / 0.2), feel = Math.min(1, (10500 + 14000 * sup) / (q + 1)), k = Math.min(1, dt * 22);
    s.elev += (clamp(c.pitch, -1, 1) - s.elev) * k; s.ail += (clamp(c.roll + c.trimR * 0.2, -1, 1) - s.ail) * k; s.rud += (clamp(c.yaw + c.trimY * 0.3, -1, 1) - s.rud) * k;
    const cas = clamp(-w[0] * 0.20 * Math.min(1, 12000 / (q + 2000)), -0.06, 0.06);
    s.stab = clamp((s.elev > 0 ? s.elev * 0.42 : s.elev * 0.22) * feel + c.trimP * 0.3 * feel + cas, -0.19, 0.42);
    const hiq = Math.min(1, 17000 / (q + 1)), roll = s.ail * (0.30 + 0.70 * hiq), hi = sm((ad - 25) / 20), slow = pa > 0.5; s.ds = roll * 6 * D;
    const droop = pa * 0.8, gnd = wow && c.throttle < 0.1 && V > 5 ? 1 : 0, sb = Math.max(s.brake, gnd * 0.6); // sense fre dorsal: alerons amunt i timons oberts
    s.ailR = clamp(droop - roll * 0.75 - sb * 0.7, -1, 1); s.ailL = clamp(droop + roll * 0.75 - sb * 0.7, -1, 1); s.tefR = clamp(s.tef - roll * 0.2 + sb * 0.12, -0.2, 1); s.tefL = clamp(s.tef + roll * 0.2 + sb * 0.12, -0.2, 1);
    const rud = clamp(s.rud + w[1] * 0.5 * Math.min(1, q / 4000), -1, 1) * Math.min(1, 10000 / (q + 1) + 0.25), toe = slow && !gnd ? 0.35 : 0; s.rudL = clamp(rud + toe * (1 - sb) - sb * 0.75, -1, 1); s.rudR = clamp(rud - toe * (1 - sb) + sb * 0.75, -1, 1);

    // --- sustentació: les extensions de l'arrel mantenen el flux fins a angles molt alts
    const beta2 = 1 / Math.sqrt(1 - Math.min(0.72, M * 0.93) ** 2), cla = 3.95 * (M < 1 ? Math.min(1.24, beta2) : Math.max(0.6, Math.min(1.24, beta2) * (1 - 0.34 * (M - 1)))), as = (17 + 6 * s.lef) * D + pa * 1.5 * D - this.ice * 0.05;
    const dCL = 0.68 * pa + 0.20 * s.tef * (1 - pa); this.sigma += (sm((Math.abs(alpha) - as) / (17 * D)) - this.sigma) * Math.min(1, dt * 6);
    const att = cla * alpha + 0.03 + dCL, sep = 3.35 * sa * ca + 0.4 * dCL; let CL = lerp(att, sep, this.sigma) - sb * 0.10 - gnd * 0.25;
    const agl = Math.max(0.3, this.pos[1] - env.ground(this.pos[0], this.pos[2])), ge = (16 * agl / B) ** 2, gef = 0.35 + 0.65 * ge / (1 + ge), K = (0.108 - 0.022 * s.lef + 0.17 * Math.max(0, M - 1)) * gef;
    const CD = 0.0240 + tab(WAVE, M) + K * (CL - 0.03 - 0.35 * dCL) ** 2 + this.sigma * 0.8 * sa * sa + 0.024 * s.gear + 0.058 * pa ** 1.4 + 0.004 * s.tef + 0.052 * sb + 0.35 * beta * beta + this.ice * 0.02;

    // --- moments: estabilitat relaxada; l'equilibri el posen els ordinadors
    const gr = env.gustRate, ph = -w[2] - (gr ? gr[2] : 0), qh = w[0] + (gr ? gr[0] : 0), rh = -w[1] - (gr ? gr[1] : 0), vd = Math.max(25, V), P = ph * B / (2 * vd), Qh = qh * C / (2 * vd), R = rh * B / (2 * vd);
    const Cm = 0.004 - (0.16 + 0.50 * sup) * Math.sin(alpha) - 0.10 * this.sigma * Math.sin(alpha) + 1.0 * (1 - 0.3 * sm((M - 1) / 1)) * (1 - 0.2 * hi) * s.stab - 0.035 * pa - (9 + 4 * sup) * Qh;
    const Cl = roll * 0.062 * (1 - 0.45 * this.sigma) * (1 - 0.3 * sup) - (0.05 + 0.20 * clamp(alpha, 0, 0.6)) * beta - 0.36 * (1 - 0.6 * this.sigma) * P + (0.05 + 0.10 * CL) * R + 0.007 * rud;
    const Cn = (0.115 - 0.075 * hi) * (M > 1 ? 1 / (1 + 0.5 * (M - 1)) : 1) * beta - 0.32 * R - 0.025 * CL * P + 0.062 * rud * (1 - 0.6 * hi) - roll * 0.004 * clamp(alpha, 0, 0.6);
    const CY = -0.95 * beta + 0.14 * rud, QS = q * S;
    F[0] = CY * QS; F[1] = QS * (CL * ca + CD * sa); F[2] = QS * (CD * ca - CL * sa); Mo[0] = Cm * QS * C; Mo[1] = -Cn * QS * B; Mo[2] = -Cl * QS * B;
    const add = (fx, fy, fz, x, y, z) => { F[0] += fx; F[1] += fy; F[2] += fz; Mo[0] += y * fz - z * fy; Mo[1] += z * fx - x * fz; Mo[2] += x * fy - y * fx; };

    // --- motors: junts, a 0,72 m de l'eix
    this.stepStart(dt); const e = [eng.L, eng.R];
    for (let i = 0; i < 2; i++) { const src = this.fuel[i] > 0 ? i : 1 - i, ok = this.fuel[src] > 0 && !c.cut[i], used = e[i].step(dt, c.cut[i] ? null : c.throttle, air, M, ok); this.fuel[src] = Math.max(0, this.fuel[src] - used); this.burned += used; add(0, 0, -e[i].thrust, i ? 0.72 : -0.72, 0, 7); }

    const mass = this.mass, gb = this.toBody([0, -mass * G, 0]); F[0] += gb[0]; F[1] += gb[1]; F[2] += gb[2]; this.agl = agl;
    this.ground(dt, env, 0, add); if (this.crashed) return;
    const fm = (this.fuel[0] + this.fuel[1]) / FULL18; this.integrate(dt, mass, 238e3 + 22e3 * fm, 272e3 + 24e3 * fm, 40e3 + 7e3 * fm, gb);

    // --- magnituds derivades
    this.alpha = alpha; this.beta = beta; this.tas = V; this.mach = M; this.CL = CL; this.CD = CD; this.qbar = q; this.stall = V > 30 ? sm((alpha - 24 * D) / (14 * D)) : 0; this.maxG = Math.max(this.maxG, this.g);
    const qc = air.p * (M <= 1 ? (1 + 0.2 * M * M) ** 3.5 - 1 : 166.9216 * M ** 7 / (7 * M * M - 1) ** 2.5 - 1); let m = Math.sqrt(5 * ((qc / 101325 + 1) ** (2 / 7) - 1)); if (m > 1) for (let i = 0; i < 6; i++) m = 0.881285 * Math.sqrt((qc / 101325 + 1) * (1 - 1 / (7 * m * m)) ** 2.5); this.ias = m * 340.294;
    const tc = air.T - 273.15, cl = env.cloud || 0, dew = (tc - air.dewpoint) * 1.15, wet = sm((air.vapor - 250) / 500); this.ice = clamp(this.ice + (cl > 0.3 && tc < 0 && tc > -20 && M < 0.6 ? 0.0012 * cl : -0.02) * dt, 0, 1);
    const cool = clamp(CL * q / air.p, 0, 0.6) * 95; this.vapor += (sm((cool - dew) / 7) * sm((this.g - 2.2) / 2.5) * wet - this.vapor) * Math.min(1, dt * 5);
    // torbellins de les extensions: el nucli es condensa abans que la resta de l'ala
    this.lex += (sm((ad - 9) / 9) * sm((q - 2500) / 7000) * sm((cool * 2.6 - dew) / 9) * wet - this.lex) * Math.min(1, dt * 6);
    if (this.g > 12 || this.g < -6) this.crash('Fallada estructural: massa g'); if (this.ias > 830 * KT || M > 2.05) this.crash('Fallada estructural: velocitat excessiva');
  }
}
