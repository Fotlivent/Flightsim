// Capa de pilotatge: ajuda (ordre de velocitat angular amb protecció de pèrdua i
// coordinació automàtica) i pilot automàtic. En mode realista el comandament va directe.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export class Assist {
  constructor() { this.on = true; this.ap = null; this.reset(); }
  reset() { this.ip = 0; this.ir = 0; this.iy = 0; this.holdBank = null; this.vsI = 0; this.hdg0 = null; }
  engage(ac) { this.ap = { alt: Math.round(ac.pos[1] / 0.3048 / 100) * 100 * 0.3048, hdg: ac.heading, dest: null }; this.reset(); }
  update(dt, ac, inp) {
    const c = ac.ctl, V = Math.max(25, ac.tas), qs = clamp((95 / Math.max(35, ac.ias)) ** 2, 0.12, 2.2), w = ac.w;
    let { pitch, roll, yaw } = inp;
    if (this.ap && (Math.abs(pitch) > 0.35 || Math.abs(roll) > 0.35)) this.ap = null;
    if (ac.onGround || ac.agl < 2.5) {
      c.pitch = pitch; c.roll = this.on ? clamp(roll - ac.bank * 4 + w[2] * 1.2, -1, 1) : roll;
      if (this.on) { // manté la direcció contra el parell durant la cursa
        if (this.hdg0 === null || Math.abs(yaw) > 0.05) this.hdg0 = ac.heading;
        const e = wrap(this.hdg0 - ac.heading), r = -w[1], v = Math.hypot(ac.vel[0], ac.vel[2]);
        c.yaw = Math.abs(yaw) > 0.05 ? yaw : clamp(e * 7 - r * 3.2, -1, 1) * clamp(v / 3, 0, 1);
        if (v > 32 && pitch > -0.05 && c.throttle > 0.4) c.pitch = pitch + clamp((0.075 - ac.pitch) * 3 - w[0] * 1.2, -0.45, 0.45) * clamp((v - 32) / 12, 0, 1);
      } else c.yaw = yaw;
      this.ip = c.pitch; this.ir = 0; this.iy = clamp(c.yaw, -0.5, 0.5); this.holdBank = 0;
      return;
    }
    this.hdg0 = null;
    if (!this.on && !this.ap) { c.pitch = pitch; c.roll = roll; c.yaw = yaw; return; }
    const bank = ac.bank, cb = Math.cos(bank);
    let qT, pT;
    if (this.ap) {
      const a = this.ap;
      if (a.dest) a.hdg = Math.atan2(a.dest.x - ac.pos[0], -(a.dest.z - ac.pos[2]));
      const vs = clamp((a.alt - ac.pos[1]) * 0.09, -9, ac.ias > 75 ? 10 : 1), ve = vs - ac.vel[1];
      this.vsI = clamp(this.vsI + ve * dt * 0.02, -0.4, 0.4);
      const g = 9.81 / V;
      qT = clamp(ve * 0.02 + this.vsI * 0.05, -0.12, 0.14) + g * (1 / Math.max(0.5, cb) - cb);
      const bt = clamp(wrap(a.hdg - ac.heading) * 1.3, -0.45, 0.45);
      pT = clamp((bt - bank) * 1.4, -0.5 - Math.max(0, Math.abs(bank) - 0.6), 0.5 + Math.max(0, Math.abs(bank) - 0.6));
    } else {
      // límits de càrrega (−2,5 / +6,5 g) i d'angle d'atac
      const gMax = 6.5, qMax = (gMax - 1) * 9.81 / V, up = Math.min(0.62, qMax), dn = Math.min(0.4, 3.2 * 9.81 / V);
      qT = pitch > 0 ? pitch * up : pitch * dn;
      if (Math.abs(bank) < 1.2 && Math.abs(pitch) < 0.9) qT += 9.81 / V * (1 / Math.max(0.42, cb) - cb) * (1 - Math.abs(pitch));
      pT = roll * 1.75;
      if (Math.abs(roll) < 0.03) { if (this.holdBank === null) this.holdBank = Math.abs(bank) < 0.06 ? 0 : Math.abs(bank) < 1.9 ? clamp(bank, -1.05, 1.05) : bank; if (Math.abs(this.holdBank) < 1.3) pT = clamp((this.holdBank - bank) * 1.6, -0.5, 0.5); } else this.holdBank = null;
    }
    const lim = 0.225 - ac.ice * 0.07 - ac.surf.flap * 0.02;
    if (ac.alpha > lim - 0.05) qT = Math.min(qT, (lim - ac.alpha) * 5);
    const eq = qT - w[0];
    this.ip = clamp(this.ip + eq * dt * 3.2 * qs, -1, 1);
    c.pitch = clamp(eq * 2.6 * qs + this.ip, -1, 1);
    const ep = pT + w[2];
    this.ir = clamp(this.ir + ep * dt * 0.9 * qs, -0.4, 0.4);
    c.roll = clamp(ep * 0.62 * qs + this.ir, -1, 1);
    this.iy = clamp(this.iy + ac.beta * dt * 2.5 * qs, -0.8, 0.8);
    c.yaw = clamp(yaw + (Math.abs(yaw) < 0.05 ? ac.beta * 2.4 * qs + this.iy + w[1] * 1.5 * qs : this.iy), -1, 1);
  }
}

// F-14: la mateixa capa d'ajuda amb guanys propis, el pilot automàtic i el gas automàtic
// (APC), que en aproximació manté 15 unitats d'angle d'atac i en vol net manté la velocitat.
export class JetAssist extends Assist {
  reset() { super.reset(); this.athr = null; this.at = 0; }
  engageAthr(ac) { this.athr = { v: ac.ias, app: false }; this.at = ac.ctl.throttle; }
  autothrottle(dt, ac) {
    const a = this.athr, c = ac.ctl; a.app = ac.surf.gear > 0.9; const vdot = -ac.acc[2] - 9.81 * Math.sin(ac.pitch);
    const e = a.app ? (ac.alpha - (ac.onSpeed ?? 0.185)) * 62 - (ac.g - 1) * 3 : a.v - ac.ias, acc = a.app ? 0 : vdot; this.at = clamp(this.at + (e * 0.010 - acc * 0.012) * dt, 0.03, 0.8); c.throttle = clamp(this.at + e * 0.022 - acc * 0.05, 0.03, 0.8);
  }
  update(dt, ac, inp) {
    const c = ac.ctl, w = ac.w, V = Math.max(45, ac.tas); let { pitch, roll, yaw } = inp;
    if (this.athr) { if (inp.gas || ac.onGround) this.athr = null; else this.autothrottle(dt, ac); }
    if (this.ap && (Math.abs(pitch) > 0.35 || Math.abs(roll) > 0.35)) this.ap = null;
    if (ac.onGround || ac.agl < 2.8) {
      if (this.ap?.ship && ac.onGround) this.ap = null;
      c.pitch = pitch; c.roll = this.on ? clamp(roll - ac.bank * 2 + w[2], -1, 1) : roll; c.yaw = yaw;
      if (this.on) { if (this.hdg0 === null || Math.abs(yaw) > 0.05) this.hdg0 = ac.heading; if (Math.abs(yaw) < 0.05) c.yaw = clamp(wrap(this.hdg0 - ac.heading) * 5 + w[1] * 2.5, -1, 1) * clamp(ac.tas / 4, 0, 1); }
      this.ip = clamp(c.pitch, -0.3, 0.3); this.ir = 0; this.iy = 0; this.holdBank = 0; return;
    }
    this.hdg0 = null; if (!this.on && !this.ap && !ac.fbw) { c.pitch = pitch; c.roll = roll; c.yaw = yaw; return; }
    const bank = ac.bank, cb = Math.cos(bank), g = 9.81 / V; let qT, pT;
    if (this.ap?.ship) { // ACLS mode I: segueix la senda i l'eix de la pista obliqua, relatius al vaixell
      const s = this.ap.ship, a = s.approach(ac); if (a.d < -20 || !s.valid(ac) && a.d > 60) this.ap = null; if (!this.athr) this.engageAthr(ac);
      const err = a.h + 0.6 - Math.max(0, a.d) * 0.06116, vs = clamp(-a.close * 0.06116 - err * clamp(60 / Math.max(200, a.d), 0.08, 0.3), -7, 2), ve = vs - ac.vel[1]; this.vsI = clamp(this.vsI + ve / V * dt * 0.35, -0.12, 0.12);
      qT = clamp((vs / V + (ac.onSpeed ?? 0.185) - 0.002 + ve / V * 0.7 + this.vsI - ac.pitch) * 1.3, -0.07, 0.09);
      const vl = clamp(-a.w * clamp(45 / Math.max(300, a.d), 0.02, 0.15), -14, 14), bl = a.d < 900 ? 0.2 : 0.45, bt = clamp((vl - a.lat) * 0.05, -bl, bl); pT = clamp((bt - bank) * 2, -0.8, 0.8);
    } else if (this.ap) {
      const a = this.ap; if (a.dest) a.hdg = Math.atan2(a.dest.x - ac.pos[0], -(a.dest.z - ac.pos[2]));
      const cap = Math.min(45, V * 0.14), vs = clamp((a.alt - ac.pos[1]) * 0.11, -cap, ac.units > 14 ? 1 : cap), ve = vs - ac.vel[1]; qT = clamp(ve * 0.8 / V, -0.8 * g, 1.2 * g) + g * (1 / Math.max(0.5, cb) - cb);
      const bt = clamp(wrap(a.hdg - ac.heading) * 1.6, -0.6, 0.6); pT = clamp((bt - bank) * 1.5, -0.6, 0.6);
    } else {
      const G = ac.gCmd ?? 5.5, up = Math.min(0.5, G * g), dn = Math.min(0.3, 3 * g); qT = pitch > 0 ? pitch * up : pitch * dn;
      if (Math.abs(bank) < 1.2 && Math.abs(pitch) < 0.9) qT += g * (1 / Math.max(0.42, cb) - cb) * (1 - Math.abs(pitch));
      if (pitch > 0.1) qT += clamp(1 + pitch * G - ac.g, 0, 5) * 0.028 * clamp(V / 150 - 0.3, 0, 1);
      if (ac.launchT !== null && Math.abs(pitch) < 0.08) qT = clamp((0.2 - ac.pitch) * 1.6, -0.1, 0.16); // sortida de catapulta: 11° de morro
      pT = roll * (ac.rollRate ? ac.rollRate / 3 : 1) * lerpR(ac); if (Math.abs(roll) < 0.03) { if (this.holdBank === null) this.holdBank = Math.abs(bank) < 0.06 ? 0 : Math.abs(bank) < 1.9 ? clamp(bank, -1.05, 1.05) : bank; if (Math.abs(this.holdBank) < 1.3 && this.on) pT = clamp((this.holdBank - bank) * 1.8, -0.7, 0.7); } else this.holdBank = null;
    }
    if (ac.fbw && !this.ap && pitch < 0.3 && ac.launchT === null) qT -= clamp(ac.alpha - 0.28, 0, 0.6) * 1.8 * (1 - Math.max(0, pitch) / 0.3); // sense palanca, el morro torna a baixar
    const lim = (ac.aLim ?? 0.36) - ac.surf.flap * (ac.aLim ? ac.aLim - 0.28 : 0.08); if (ac.alpha > lim - 0.09) qT = Math.min(qT, Math.max(0, ac.g - 1) * g + (lim - ac.alpha) * 3.5);
    const gc = Math.max(3, V / 65), eq = qT - w[0]; this.ip = clamp(this.ip + eq * dt * 1.5 * gc, -1, 1); c.pitch = clamp(eq * 0.55 * gc + this.ip, -1, 1); // un g demana sempre la mateixa palanca
    const ep = pT + w[2], gr = clamp(120 / V, 0.3, 1.6); this.ir = clamp(this.ir + ep * dt * 0.8 * gr, -0.4, 0.4); c.roll = clamp(ep * 0.55 * gr + this.ir, -1, 1);
    const gy = clamp(9000 / Math.max(900, ac.qbar), 0.4, 3); this.iy = clamp(this.iy + ac.beta * dt * 0.2 * gy, -0.4, 0.4);
    // esmorteïdor de guinyada: només frena el que sobra del viratge coordinat
    const rx = w[1] + g * Math.sin(bank) * Math.max(0.2, Math.cos(ac.pitch)); c.yaw = clamp(yaw + (Math.abs(yaw) < 0.05 ? ac.beta * 0.5 * gy + rx * 1.6 * gy + this.iy : this.iy), -1, 1);
  }
}
const lerpR = ac => 1.5 + 1.5 * clamp((ac.ias - 80) / 120, 0, 1);
