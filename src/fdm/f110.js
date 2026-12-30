// General Electric F110-GE-400: turboventilador amb postcombustió. Empenyiment instal·lat
// segons pressió i temperatura totals a l'entrada (relacions de Mattingly per a turboventiladors
// de baix índex de derivació), amb règim, EGT, tovera i consum propis de cada motor.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const LBF = 4.44822, MIL = 0.8; // posició de la palanca on comença la postcombustió
const IDLE = 64, TR = 1.07;
// empenyiment instal·lat amb postcombustió i a potència militar, consum específic en sec i amb postcombustió
export const GE400 = { ab: 23400 * LBF, mil: 14000 * LBF, sfc: 0.70, sfa: 3.55, egt: 875 };
export const F414 = { ab: 21200 * LBF, mil: 13000 * LBF, sfc: 0.76, sfa: 3.35, egt: 910, spool: 1.35 };

export class F110 {
  constructor(cfg = GE400, running = true, oat = 15) { this.cfg = cfg; this.reset(running, oat); }
  reset(running, oat = 15) { Object.assign(this, { running, n2: running ? IDLE : 0, n1: running ? 30 : 0, egt: running ? 480 : oat, ff: running ? 1100 : 0, noz: running ? 0.85 : 1, ab: 0, thrust: 0, oil: running ? 35 : 0, crank: false, lit: running ? 1 : 0, health: 1, hot: 0 }); }
  stop() { Object.assign(this, { running: false, n2: 0, n1: 0, ff: 0, ab: 0, thrust: 0, oil: 0, crank: false, lit: 0 }); }
  // Retorna les lliures de combustible cremades en aquest pas.
  step(dt, lever, air, M, fuelOk) {
    const { mil: T_MIL, ab: T_AB, sfc, sfa, egt: EG, spool = 1 } = this.cfg, oat = air.T - 273.15, m2 = 1 + 0.2 * M * M, rec = M > 1 ? 1 - 0.075 * (M - 1) ** 1.35 : 1;
    const d0 = air.p / 101325 * m2 ** 3.5 * rec, t0 = air.T / 288.15 * m2, lapse = k => d0 * (t0 > TR ? Math.max(0.05, 1 - k * (t0 - TR) / t0) : 1);
    const mil = T_MIL * lapse(3.3), max = T_AB * lapse(3.3);
    // --- règim
    if (this.running && (!fuelOk || this.health <= 0)) { this.running = false; this.lit = 0; }
    if (!this.running) {
      const wind = clamp(M * 32, 0, 28), goal = this.crank ? Math.max(wind, 26) : wind;
      this.n2 += clamp(goal - this.n2, -4 * dt, 2.6 * dt); this.ab = 0;
      if (this.n2 > 19 && fuelOk && this.health > 0 && (this.crank || M > 0.25) && lever !== null) { this.lit = Math.min(1, this.lit + dt / 2); if (this.lit >= 1) this.running = true; }
      this.ff = this.lit > 0 ? 420 : 0;
    } else {
      const pl = clamp((lever || 0) / MIL, 0, 1), goal = IDLE + (100 - IDLE) * pl ** 0.72 + (t0 < 0.95 ? -(0.95 - t0) * 10 * pl : 0);
      const up = this.n2 < IDLE ? 3.4 : 3.5 + (this.n2 - IDLE) * 0.62;
      this.n2 += clamp((goal - this.n2) * 2.4, -13 * spool, up * spool) * dt;
      if (this.n2 > 50) this.crank = false;
      const zone = lever > MIL + 0.012 && this.n2 > 92 ? 0.12 + 0.88 * clamp((lever - MIL) / (1 - MIL), 0, 1) : 0;
      this.ab += clamp(zone - this.ab, -dt * 1.6, dt * (this.ab < 0.12 ? 0.25 : 0.55));
    }
    const pw = clamp((this.n2 - 60) / 40, 0, 1), dry = this.running ? (0.04 + 0.96 * pw ** 2.1) * mil : -0.004 * d0 * M * T_MIL * 10, aug = Math.max(0, this.ab) * (max - mil);
    // a ralentí, la resistència d'admissió resta empenyiment amb la velocitat
    this.thrust = (dry + aug) * (0.4 + 0.6 * this.health) - (this.running ? (1 - pw) * M * 9000 * d0 : 0);
    // --- consum (lb/h)
    if (this.running) { const sf = (sfc + 0.32 * M) * Math.sqrt(air.T / 288.15); const want = Math.max(700 * Math.sqrt(d0) + 250, dry / LBF * sf + 420 * d0) + aug / LBF * sfa * (0.88 + 0.12 * t0); this.ff += (want - this.ff) * Math.min(1, dt * 4); }
    // --- indicadors
    this.n1 += ((this.running ? 30 + 73 * pw ** 0.85 : this.n2 * 0.35) - this.n1) * Math.min(1, dt * 2.5);
    const egt = this.running ? (this.n2 < IDLE - 1 ? 640 : 470 + (EG - 470) * pw ** 1.4 + 18 * this.ab) + (oat - 15) * 0.9 : this.lit > 0 ? 420 : oat;
    this.egt += (egt - this.egt) * Math.min(1, dt * (egt > this.egt ? 0.9 : 0.16));
    const noz = this.ab > 0.02 ? 0.25 + 0.7 * this.ab : this.running ? 0.05 + 0.8 * (1 - pw) ** 2.2 : 1; this.noz += clamp(noz - this.noz, -dt * 0.8, dt * 0.8);
    this.oil += ((this.n2 > 10 ? 12 + 40 * clamp(this.n2 / 100, 0, 1) : 0) - this.oil) * Math.min(1, dt);
    return this.running ? this.ff / 3600 * dt : 0;
  }
}
// Conjunt dels dos motors, amb la mateixa cara que veu la resta del simulador.
export class TwinEngines {
  constructor(cfg) { this.L = new F110(cfg); this.R = new F110(cfg); }
  reset(run, oat) { this.L.reset(run, oat); this.R.reset(run, oat); }
  stop() { this.L.stop(); this.R.stop(); }
  get running() { return this.L.running || this.R.running; }
  get health() { return Math.min(this.L.health, this.R.health); }
  get rpm() { return (this.L.n2 + this.R.n2) / 2; }
  get thrust() { return this.L.thrust + this.R.thrust; }
  get ff() { return this.L.ff + this.R.ff; }
  get ab() { return (this.L.ab + this.R.ab) / 2; }
}
export { sm, clamp };
