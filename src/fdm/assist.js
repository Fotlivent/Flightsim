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
