import { INHG, pressureAltitude } from './atmosphere.js';
// Packard-Merlin V-1650-7 (compressor de dues etapes i dues velocitats) amb
// hèlix Hamilton Standard de quatre pales i velocitat constant.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const HP = 745.7, GAL_KG = 2.72, LB = 0.45359;
// boost: pressió d'admissió (inHg) amb la palanca al 90 % i a fons; wep: a partir d'on compta el límit de 5 minuts
export const V1650 = { gear: 0.479, boost: [61, 67], wep: 61.8, prop: { R: 1.70, area: Math.PI * 1.7 ** 2, blade: 1.42, r: 1.225, J: 42, spin: 33 }, shift: [14600, 16400], ratio: [2.36, 3.72], rpm: [1650, 3000], loss: [150, 130] };
// Rolls-Royce Merlin 66 amb hèlix Rotol de quatre pales: +12 lb/in² en pujada, +18 en combat
export const MERLIN66 = { gear: 0.477, boost: [54.4, 66.6], wep: 55.5, prop: { R: 1.64, area: Math.PI * 1.64 ** 2, blade: 1.36, r: 1.18, J: 34, spin: 27 }, shift: [10500, 12200], ratio: [1.9, 3.1], rpm: [1800, 3000], loss: [130, 290] };

export class Powerplant {
  constructor(cfg = V1650) { this.cfg = cfg; this.prop = cfg.prop; this.gear = cfg.gear; this.reset(true, 15); }
  reset(running, oat = 15) {
    Object.assign(this, {
      running, rpm: running ? 1000 : 0, map: 29.9, hp: 0, torque: 0, thrust: 0, beta: 0.345, vi: 0, blower: 0,
      coolant: running ? 95 : oat, oil: running ? 65 : oat, oilPsi: running ? 75 : 0, fuelPsi: running ? 16 : 0, carbAir: oat,
      radiator: 0.3, gph: 0, carbIce: 0, health: 1, wepTime: 0, detonation: 0, starter: 0, primed: running ? 1 : 0, fuelBurned: 0,
      misfire: 0, flood: 0,
    });
  }
  cruise() { this.rpm = 2400; this.beta = 0.62; }
  stop() { this.running = false; this.rpm = 0; this.thrust = 0; }
  // c: {throttle, prop, mixture, mags, boostPump, starter, primer, carbHeat, tank}
  step(dt, c, air, V, fuel, inflowAlpha = 0) {
    const { gear: GEAR, prop: PROP, cfg: K } = this;
    const pInHg = air.p / INHG, ram = 0.5 * air.rho * V * V / INHG * 0.75, sigmaT = 288.15 / air.T;
    const n = this.rpm / 3000, tank = fuel[c.tank], hasFuel = tank > 0.02;
    // --- alimentació de combustible
    const fpT = hasFuel ? (c.boostPump ? 17 : 0) + (this.rpm > 250 ? 16 : 0) : 0;
    this.fuelPsi += (Math.min(17.5, fpT) - this.fuelPsi) * Math.min(1, dt * 2.5);
    // --- encesa, arrencada
    const spark = c.mags > 0, mix = c.mixture > 0.1;
    if (c.primer && !this.running) this.primed = Math.min(1.6, this.primed + dt * 0.45);
    if (!this.running) {
      const cranking = c.starter && this.health > 0;
      if (cranking && this.rpm > 90 && spark && this.fuelPsi > 8 && (mix || this.primed > 0.3) && this.primed > 0.25) {
        this.starter += dt; this.misfire = 0.7;
        if (this.starter > 1.1 && mix) { this.running = true; this.starter = 0; }
      }
      if (cranking) this.rpm = Math.max(this.rpm, Math.min(150, this.rpm + 220 * dt));
    } else {
      this.misfire = Math.max(0, this.misfire - dt * 0.35);
      if (!spark || !mix || this.fuelPsi < 5 || this.rpm < 110 || this.health <= 0) this.running = false;
      this.primed = 1;
    }
    // --- compressor: canvi automàtic de velocitat amb histèresi (altitud de pressió)
    const pa = pressureAltitude(air.p) / 0.3048;
    if (this.blower && pa < K.shift[0]) this.blower = 0; else if (!this.blower && pa > K.shift[1]) this.blower = 1;
    const ratio = 1 + (this.blower ? K.ratio[1] : K.ratio[0]) * n * n * Math.sqrt(sigmaT) ** 0.8;
    // --- gel al carburador: humitat + aire d'admissió fred
    this.carbAir += ((air.T - 273.15) + (c.carbHeat ? 28 : -9) + ram * 1.5 - this.carbAir) * Math.min(1, dt * 0.5);
    const icing = this.running && air.rh > 0.75 && this.carbAir < 4 && this.carbAir > -18 ? (air.rh - 0.7) * 0.012 : 0;
    this.carbIce = clamp(this.carbIce + (icing - (this.carbAir > 6 ? 0.05 : 0)) * dt, 0, 1);
    const cap = (pInHg + ram) * ratio * (1 - 0.45 * this.carbIce);
    const t = clamp(c.throttle, 0, 1);
    const regulated = t < 0.9 ? 10.8 + (K.boost[0] - 10.8) * (t / 0.9) ** 1.12 : K.boost[0] + (K.boost[1] - K.boost[0]) * (t - 0.9) / 0.1;
    const target = this.running ? Math.min(regulated, cap) : pInHg + (this.rpm > 50 ? -1.5 : 0);
    this.map += (target - this.map) * Math.min(1, dt * 5);
    // --- potència
    const magLoss = c.mags === 3 ? 1 : 0.955;
    const humid = 1 - 1.25 * air.vapor / air.p;
    const tempF = Math.sqrt(288.15 / (air.T + (c.carbHeat ? 28 : 0)));
    const gross = 29.8 * Math.max(0, this.map - 6) * n * tempF * humid * (1 + 0.0025 * pa / 1000);
    const friction = (K.loss[0] + (this.blower ? K.loss[1] : 0)) * n * n + 14 * n;
    this.detonation = this.running && this.map > 50 && (this.carbAir > 42 || this.coolant > 124) ? 1 : 0;
    const rough = 1 - 0.75 * this.misfire * (0.5 + 0.5 * Math.sin(this.rpm * 0.31 + this.fuelBurned * 900));
    const brake = this.running ? gross * magLoss * (0.35 + 0.65 * this.health) * rough : 0;
    this.hp = brake - friction;
    // --- consum (lb/hp·h): pobre en creuer, ric a alta admissió
    const bsfc = 0.465 + 0.165 * sm((this.map - 37) / 25) + (c.mixture > 0.75 ? 0.035 : 0);
    const lbh = this.running ? bsfc * Math.max(0, brake) + 34 * n + 9 : 0;
    this.gph = lbh / 6;
    const burn = lbh * LB / 3600 * dt;
    if (hasFuel) { fuel[c.tank] = Math.max(0, tank - burn / GAL_KG); this.fuelBurned += burn / GAL_KG; }
    // --- hèlix: element de pala a 0,72 R + disc actuador
    const w = Math.max(0.1, this.rpm * GEAR * Math.PI / 30), ut = w * PROP.r;
    const axial = V + this.vi, W2 = ut * ut + axial * axial, phi = Math.atan2(axial, ut);
    let a = this.beta - phi + 0.035;
    const tipM = Math.hypot(w * PROP.R, V) / air.a;
    let cl = 5.6 * a, cd = 0.0105 + 0.011 * cl * cl + 0.42 * Math.max(0, tipM - 0.885) ** 1.5;
    if (Math.abs(cl) > 1.05) { const s = Math.sign(cl), ex = Math.abs(cl) - 1.05; cl = s * (1.05 + 0.25 * (1 - Math.exp(-ex * 2))); cd += ex * 0.12; }
    const q = 0.5 * air.rho * W2 * PROP.blade, L = q * cl, Dg = q * cd, cp = Math.cos(phi), sp = Math.sin(phi);
    this.thrust = L * cp - Dg * sp;
    const Qp = PROP.r * (L * sp + Dg * cp);
    const mdot = 2 * air.rho * PROP.area * Math.max(4, Math.abs(V + this.vi));
    this.vi += (clamp(1.18 * this.thrust / mdot, -20, 60) - this.vi) * Math.min(1, dt * 8);
    const Qe = this.hp * HP / w;
    this.torque = this.rpm > 5 ? Qp : 0;
    const wNew = Math.max(0, w + (clamp(Qe, -2500, 12000) - Qp) / PROP.J * dt);
    this.rpm = wNew < 0.3 && !this.running && !c.starter && Math.abs(V) < 12 ? 0 : wNew * 30 / Math.PI / GEAR;
    // governador
    const want = K.rpm[0] + (K.rpm[1] - K.rpm[0]) * clamp(c.prop, 0, 1), rate = clamp((this.rpm - want) * 0.0016, -0.2, 0.2);
    const oilOk = this.oilPsi > 25 ? 1 : 0.1;
    this.beta = clamp(this.beta + rate * oilOk * dt, 0.345, 1.13);
    // --- tèrmica: comporta automàtica del radiador
    const oat = air.T - 273.15, flow = air.rho * (Math.max(0, V) + 0.9 * Math.max(0, this.vi) + 3);
    const heat = lbh * 1.0;
    const openT = clamp((this.coolant - 98) / 12, 0.08, 1);
    this.radiator += (openT - this.radiator) * Math.min(1, dt * 0.8);
    this.coolant += (heat * 0.0060 - (this.coolant - oat) * (0.00072 * flow * (0.12 + this.radiator) + 0.0006)) * dt;
    this.oil += (heat * 0.0021 + n * 0.10 - (this.oil - oat) * (0.00026 * flow * (0.10 + 0.85 * clamp((this.oil - 65) / 18, 0, 1)) + 0.0006)) * dt;
    const op = this.rpm < 60 ? 0 : clamp(this.rpm / 1300, 0, 1) * (92 - 0.24 * Math.max(0, this.oil - 10)) * (0.6 + 0.4 * this.health);
    this.oilPsi += (op - this.oilPsi) * Math.min(1, dt * 1.6);
    // --- desgast
    if (this.running) {
      this.wepTime = this.map > K.wep ? this.wepTime + dt : Math.max(0, this.wepTime - dt * 0.5);
      let wear = Math.max(0, this.coolant - 125) * 0.0006 + Math.max(0, this.oil - 105) * 0.0006 + this.detonation * 0.004;
      if (this.wepTime > 360) wear += 0.0012;
      if (this.rpm > 3240) wear += (this.rpm - 3240) * 0.00002;
      if (this.oilPsi < 30 && this.rpm > 1500) wear += 0.006;
      if (this.map > 48 && this.rpm < 1100) wear += 0.0015;
      this.health = Math.max(0, this.health - wear * dt);
    }
    return this;
  }
}
export { GAL_KG };
