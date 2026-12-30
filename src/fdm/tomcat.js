import { Aircraft } from './aircraft.js';
import { TwinEngines, sm, clamp } from './f110.js';
import { G, KT } from './atmosphere.js';
// Grumman F-14B. Sis graus de llibertat amb coeficients en funció de l'angle d'atac, el Mach
// i la fletxa de l'ala. Eixos: x = dreta, y = amunt, z = enrere; origen al centre de gravetat.
const D = Math.PI / 180, LB = 0.45359, S = 52.49, B = 19.55, C = 2.987; // referències amb l'ala a 20°
const EMPTY = 18951, LOAD = 1150; // kg: buit; tripulació, oli, munició, pilons i míssils
const lerp = (a, b, t) => a + (b - a) * t;
const tab = (T, v) => { if (v <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (v <= T[i][0]) return lerp(T[i - 1][1], T[i][1], (v - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T[T.length - 1][1]; };
const SWEEP = [[0.4, 20], [0.7, 25], [0.8, 38], [0.9, 60], [0.95, 68]]; // programa automàtic del CADC
export const autoSweep = M => tab(SWEEP, M);
const WAVE = [[0, 0], [0.04, 0.0025], [0.08, 0.014], [0.12, 0.0255], [0.24, 0.0265], [0.4, 0.0240], [0.8, 0.0190], [1.3, 0.0145], [1.7, 0.0120]];
const GEAR = [
  { x: -2.5, y: -2.25, y0: -0.8, z: 0.95, k: 560e3, c: 62e3, main: 1 },
  { x: 2.5, y: -2.25, y0: -0.8, z: 0.95, k: 560e3, c: 62e3, main: 1 },
  { x: 0, y: -2.17, y0: -0.8, z: -6.05, k: 210e3, c: 26e3, main: 0, nose: 55 * D },
];
const HULL = [[0, -0.25, -9.6], [0, -0.75, -5.5, 'belly'], [-1.5, -0.86, -1.5, 'belly'], [1.5, -0.86, -1.5, 'belly'], [-1.45, -0.62, 8.6, 'belly'], [1.45, -0.62, 8.6, 'belly'], [-1.9, 2.9, 7.6], [1.9, 2.9, 7.6], [0, 1.5, -3.6], [-7, 0.2, 3.5], [7, 0.2, 3.5]];
export const FULL = 16200; // lb de combustible intern
// Unitats d'angle d'atac de l'indicador (15 = velocitat correcta d'aproximació)
export const aoaUnits = a => clamp(3.6 + a / D * 1.075, 0, 30);

export class Tomcat extends Aircraft {
  constructor() {
    super(); this.type = 'f14'; this.jet = this.naval = true; this.eng = new TwinEngines(); this.gears = GEAR; this.hull = HULL.map(h => [...h]); this.restH = 1.98; this.sinkMax = 8.2; this.maxFn = 900e3;
    this.fuel = [FULL / 2, FULL / 2]; Object.assign(this.ctl, { sweepMan: null, brake: 0, cut: [false, false], detent: 0.8, hook: 0 }); Object.assign(this.surf, { sweep: 20, man: 0, brake: 0, spL: 0, spR: 0, stab: 0, ds: 0, slat: 0, hook: 0 }); this.launchT = null; this.hookA = 0;
    this.burned = 0; this.sigma = 0; this.maxG = 1; this.startT = null; this.qbar = 0; this.vapor = 0;
  }
  get mass() { return EMPTY + LOAD + (this.fuel[0] + this.fuel[1]) * LB + this.ice * 300; }
  get units() { return this.ias > 25 ? aoaUnits(this.alpha) : 0; }
  place(x, y, z, hdg, pitch, speed, running = true, oat = 15) {
    super.place(x, y, z, hdg, speed > 30 ? pitch : 0, speed, running, oat); const c = this.ctl, s = this.surf; Object.assign(c, { sweepMan: null, brake: 0, cut: [!running, !running], trimP: 0 }); Object.assign(s, { sweep: 20, man: 0, brake: 0, spL: 0, spR: 0, stab: 0, ds: 0 }); this.sigma = 0; this.maxG = 1; this.startT = null; this.qbar = 0; this.vapor = 0; this.launchT = null; c.hook = s.hook = 0;
    if (speed > 30) { const M = speed / this.air.a; s.sweep = c.flaps > 0.05 ? 20 : autoSweep(M); for (const e of [this.eng.L, this.eng.R]) { e.n2 = 88; e.n1 = 85; e.egt = 680; e.ff = 4000; e.noz = 0.1; } }
  }
  // Engegada amb aire extern: primer el motor dret i després l'esquerre, com al procediment real.
  autostart() { this.startT = 0; this.ctl.canopy = 0; }
  stepStart(dt) {
    if (this.startT === null) return; this.startT += dt; const { L, R } = this.eng, c = this.ctl; c.throttle = Math.min(c.throttle, 0.02);
    if (!R.running || R.n2 < 60) { R.crank = R.n2 < 50; if (R.n2 > 19) c.cut[1] = false; } else if (!L.running || L.n2 < 60) { L.crank = L.n2 < 50; if (L.n2 > 19) c.cut[0] = false; } else this.startT = null;
    if (this.startT > 90) this.startT = null;
  }

  step(dt, env) {
    if (this.crashed) return;
    const { ctl: c, surf: s, eng, F, M: Mo, w } = this, air = env.air(this.pos, this.air), wind = env.wind;
    const va = this.toBody([this.vel[0] - wind[0], this.vel[1] - wind[1], this.vel[2] - wind[2]]), V = Math.hypot(va[0], va[1], va[2]), M = V / air.a, q = 0.5 * air.rho * V * V;
    const alpha = V > 8 ? Math.atan2(-va[1], -va[2]) : 0, beta = V > 8 ? Math.asin(clamp(va[0] / V, -1, 1)) : 0, ca = Math.cos(alpha), sa = Math.sin(alpha);

    // --- CADC: fletxa, dispositius de maniobra i enclavaments
    const flapsOut = s.flap > 0.02 || c.flaps > 0.02, auto = autoSweep(M), want = c.flaps > 0.02 ? 20 : c.sweepMan === null ? auto : Math.max(auto, c.sweepMan);
    s.sweep += clamp(want - s.sweep, -1, 1) * Math.min(Math.abs(want - s.sweep), dt * (Math.abs(this.g) > 3 ? 7 : 15));
    const sw = (s.sweep - 20) / 48, flapOk = s.sweep < 23;
    s.flap += clamp((flapOk ? c.flaps : 0) - s.flap, -dt / 6, dt / 6);
    const man = !flapsOut && s.gear < 0.1 && M < 0.86 && s.sweep < 55 ? sm((aoaUnits(alpha) - 10.5) / 2.5) : 0; s.man += clamp(man - s.man, -dt / 1.5, dt / 1.5); s.slat = Math.max(Math.min(1, s.flap * 1.4), s.man * 0.45);
    s.hook += clamp(c.hook - s.hook, -dt / 2, dt / 2); if (!env.ship) this.hookA = 0.96 * s.hook; s.gear += clamp(c.gear - s.gear, -dt / 6, dt / 6); s.brake += clamp(c.brake * (c.throttle > 0.78 ? 0 : 1) - s.brake, -dt / 1.5, dt / 1.5);

    // --- comandaments: la molla artificial endureix la palanca amb la pressió dinàmica
    const sup = sm((M - 0.88) / 0.2), feel = Math.min(1, (8800 + 9500 * sw + 9000 * sup) / (q + 1)), k = Math.min(1, dt * 18);
    s.elev += (clamp(c.pitch, -1, 1) - s.elev) * k; s.ail += (clamp(c.roll + c.trimR * 0.2, -1, 1) - s.ail) * k; s.rud += (clamp(c.yaw + c.trimY * 0.3, -1, 1) - s.rud) * k;
    // SAS: amortiment de capcineig i guinyada, sempre connectat
    const sas = clamp(-w[0] * 0.22 * Math.min(1, 12000 / (q + 2000)), -0.05, 0.05);
    s.stab = clamp((s.elev > 0 ? s.elev * 0.54 : s.elev * 0.24) * feel + c.trimP * 0.36 * feel + sas, -0.21, 0.576); // rad, + = morro amunt
    const roll = s.ail * (0.35 + 0.65 * Math.min(1, 16000 / (q + 1))), spEff = sm((62 - s.sweep) / 6); s.ds = roll * 7 * D; const ground = this.onGround && c.throttle < 0.1 && V > 5 ? 1 : 0; s.spR = Math.max(ground, Math.max(0, roll) * spEff); s.spL = Math.max(ground, Math.max(0, -roll) * spEff);
    const rud = clamp(s.rud + w[1] * 0.55 * Math.min(1, q / 4000), -1, 1) * Math.min(1, 9000 / (q + 1) + 0.25);

    // --- sustentació
    const beta2 = 1 / Math.sqrt(1 - Math.min(0.74, M * Math.cos((s.sweep + 2) * D)) ** 2), cla = lerp(4.85, 2.95, sw) * (M < 1 ? Math.min(1.28, beta2) : Math.max(0.55, Math.min(1.28, beta2) * (1 - 0.36 * (M - 1)))), as = lerp(14.5, 23, sw) * D + s.man * 3 * D + s.flap * 1.5 * D - this.ice * 0.05;
    const dCL = 0.62 * s.flap + 0.12 * s.man; this.sigma += (sm((Math.abs(alpha) - as) / (13 * D)) - this.sigma) * Math.min(1, dt * 7);
    const att = cla * alpha + 0.02 + dCL, sep = 2.65 * sa * ca + 0.4 * dCL, spoil = (s.spL + s.spR) * 0.5; let CL = lerp(att, sep, this.sigma) - spoil * (0.34 + (ground ? 0.5 : 0)) - s.brake * 0.04;
    // --- resistència
    const agl = Math.max(0.3, this.pos[1] - env.ground(this.pos[0], this.pos[2])), span = lerp(B, 11.65, sw), ge = (16 * agl / span) ** 2, gef = 0.35 + 0.65 * ge / (1 + ge);
    const wave = tab(WAVE, M - (0.76 + 0.12 * sw)) * (1.75 - 0.75 * sw), K = (lerp(0.062, 0.165, sw) + 0.17 * Math.max(0, M - 1)) * gef;
    let CD = 0.0222 + wave + K * (CL - 0.02 - 0.35 * dCL) ** 2 + this.sigma * 0.75 * sa * sa + 0.026 * s.gear + 0.052 * s.flap ** 1.5 + 0.008 * s.man + 0.047 * s.brake + spoil * 0.045 + 0.35 * beta * beta + this.ice * 0.02;

    // --- moments
    const ph = -w[2] + (env.gustRate ? -env.gustRate[2] : 0), qh = w[0] + (env.gustRate ? env.gustRate[0] : 0), rh = -w[1] + (env.gustRate ? -env.gustRate[1] : 0), vd = Math.max(25, V), P = ph * B / (2 * vd), Qh = qh * C / (2 * vd), R = rh * B / (2 * vd);
    const hi = sm((alpha - 19 * D) / (20 * D)), cma = -(0.52 + 0.55 * sw + 0.62 * sup), stabEff = 1.12 * (1 - 0.32 * sm((M - 1) / 1.1)) * (1 - 0.25 * sm((Math.abs(alpha + s.stab) - 0.55) / 0.35));
    const Cm = 0.012 + cma * Math.sin(alpha) + stabEff * s.stab - 0.055 * s.flap - 0.01 * s.brake - (14 + 4 * sup) * Qh;
    const spRoll = (s.spR - s.spL) * 0.050 * (1 - 0.4 * sm((M - 0.6) / 0.35)) * (1 - 0.8 * this.sigma), Cl = spRoll + s.ds / (7 * D) * 0.021 * (1 - 0.35 * hi) - (0.055 + 0.30 * clamp(alpha, 0, 0.6)) * beta - lerp(0.40, 0.23, sw) * (1 - 0.72 * this.sigma) * P + (0.06 + 0.12 * CL) * R + 0.008 * rud;
    const Cn = (0.125 - 0.165 * hi) * (M > 1 ? 1 / (1 + 0.45 * (M - 1)) : 1) * beta - 0.34 * R - 0.03 * CL * P + 0.066 * rud * (1 - 0.72 * hi) + spRoll * 0.10 - s.ds / (7 * D) * 0.030 * clamp(alpha, 0, 0.6);
    const CY = -0.95 * beta + 0.13 * rud, QS = q * S;
    F[0] = CY * QS; F[1] = QS * (CL * ca + CD * sa); F[2] = QS * (CD * ca - CL * sa);
    Mo[0] = Cm * QS * C; Mo[1] = -Cn * QS * B; Mo[2] = -Cl * QS * B;
    const add = (fx, fy, fz, x, y, z) => { F[0] += fx; F[1] += fy; F[2] += fz; Mo[0] += y * fz - z * fy; Mo[1] += z * fx - x * fz; Mo[2] += x * fy - y * fx; };

    // --- motors: cadascun a 1,45 m de l'eix
    this.stepStart(dt); const lev = c.throttle; const e = [eng.L, eng.R];
    for (let i = 0; i < 2; i++) { const src = this.fuel[i] > 0 ? i : 1 - i, ok = this.fuel[src] > 0 && !c.cut[i], used = e[i].step(dt, c.cut[i] ? null : lev, air, M, ok); this.fuel[src] = Math.max(0, this.fuel[src] - used); this.burned += used; add(0, 0, -e[i].thrust, i ? 1.45 : -1.45, 0.02, 7); }

    // --- pes, terra i integració
    const mass = this.mass, gb = this.toBody([0, -mass * G, 0]); F[0] += gb[0]; F[1] += gb[1]; F[2] += gb[2]; this.agl = agl;
    this.ground(dt, env, 0, add); if (this.crashed) return;
    const fm = (this.fuel[0] + this.fuel[1]) / FULL;
    this.integrate(dt, mass, 305e3 + 35e3 * fm, 370e3 + 35e3 * fm, lerp(92e3, 62e3, sw) + 9e3 * fm, gb);

    // --- magnituds derivades
    this.alpha = alpha; this.beta = beta; this.tas = V; this.mach = M; this.CL = CL; this.CD = CD; this.qbar = q;
    this.stall = V > 30 ? sm((alpha - as + 3 * D) / (9 * D)) : 0; this.maxG = Math.max(this.maxG, this.g);
    // pressió d'impacte (Rayleigh per sobre de Mach 1) → velocitat calibrada
    const qc = air.p * (M <= 1 ? (1 + 0.2 * M * M) ** 3.5 - 1 : 166.9216 * M ** 7 / (7 * M * M - 1) ** 2.5 - 1); let m = Math.sqrt(5 * ((qc / 101325 + 1) ** (2 / 7) - 1)); if (m > 1) for (let i = 0; i < 6; i++) m = 0.881285 * Math.sqrt((qc / 101325 + 1) * (1 - 1 / (7 * m * m)) ** 2.5); this.ias = m * 340.294;
    const tc = air.T - 273.15, cl = env.cloud || 0; this.ice = clamp(this.ice + (cl > 0.3 && tc < 0 && tc > -20 && M < 0.6 ? 0.0012 * cl : -0.02) * dt, 0, 1);
    // condensació: la depressió sobre l'ala refreda l'aire per sota del punt de rosada
    const cool = clamp(CL * q / air.p, 0, 0.6) * 95; this.vapor += (sm((cool - (tc - air.dewpoint) * 1.15) / 7) * sm((this.g - 2.2) / 2.5) * sm((air.vapor - 250) / 500) - this.vapor) * Math.min(1, dt * 5);
    if (this.g > 13 || this.g < -7) this.crash('Fallada estructural: massa g');
    if (this.ias > 880 * KT || M > 2.55) this.crash('Fallada estructural: velocitat excessiva');
  }
}
