import { Aircraft } from './aircraft.js';
import { MERLIN66 } from './engine.js';
import { MPH } from './atmosphere.js';
// Supermarine Spitfire LF Mk IXe: ala el·líptica amb 2,5° de torsió, flaps de dues posicions,
// via estreta i dipòsits davant del pilot (el superior alimenta l'inferior).
const D = Math.PI / 180, HS = 5.615, C0 = 2.54, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const chord = x => C0 * Math.sqrt(Math.max(0, 1 - (x / HS) ** 2));
const wing = () => { const l = []; for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
  const y0 = i / 6 * HS, y1 = (i + 1) / 6 * HS, y = (y0 + y1) / 2, c = (chord(y0) + 4 * chord(y) + chord(y1)) / 6, t = y / HS;
  // l'arrel entra en pèrdua abans que la punta: avisa amb vibració i conserva els alerons
  l.push({ s, y, x: s * y, yy: -0.5 + y * Math.tan(6 * D), z: -0.075 + 0.012 * y, S: c * HS / 6 * 0.955, c, inc: (2 - 2.5 * t) * D, flap: i < 3 ? 1 : 0, ail: [0, 0, 0, 0.3, 1, 0.9][i], wash: i === 0 ? 0.72 : i === 1 ? 0.14 : 0, tip: 1 - 0.16 * t ** 4, stall: (15.6 + 1.6 * t) * D, stalled: 0, cl: 0 });
} return l; };
const GEAR = [
  { x: -0.87, y: -1.74, y0: -0.75, z: -0.66, k: 150e3, c: 13e3, main: 1 },
  { x: 0.87, y: -1.74, y0: -0.75, z: -0.66, k: 150e3, c: 13e3, main: 1 },
  { x: 0, y: -0.68, y0: -0.68, z: 4.95, k: 80e3, c: 6e3, main: 0 },
];
const HULL = [[-5.55, 0.02, 0.1], [5.55, 0.02, 0.1], [0, -0.3, -3.4], [0, -0.72, 0.3], [0, -0.3, 5.2], [0, 1.45, 5.5], [0, 0.95, 0.5], [0, -1.5, -3.2, 'prop']];
export const SPIT = {
  type: 'spit', span: 11.23, S: 22.48, empty: 2740, load: 330, I: [9600, 14600, 6900], wing, gears: GEAR, hull: HULL, restH: 1.60, sinkMax: 5.6, maxFn: 230e3,
  tail: [-1, 1].map(s => ({ s, x: s * 0.8, y: 0.28, z: 5.0, S: 1.46 })), fin: { x: 0, y: 0.75, z: 5.3, S: 1.62 },
  arm: [-0.62, -0.62, 0], fuel: [57.6, 44.4, 0], engine: MERLIN66, // galons US: 48 + 37 galons imperials
  f0: 0.254, fRad: 0.052, fGear: 0.27, zD: -0.45, tFlap: 1.2, tGear: 8, flapL: 0.98, flapD: 0.135, flapM: 0.07, mdd: 0.735, vne: 450 * MPH, vneT: 'VNE 450 mph', gMax: 12, propZ: -3.2, propY: 0, tailI: 0.75, elev: [28, 23], feel: [12500, 9000],
};
export const IMP = 0.83267, psi = inHg => (inHg - 29.92) * 0.49115; // galons imperials i lb/in² de «boost»
export class Spitfire extends Aircraft {
  constructor() { super(SPIT); }
  step(dt, env) {
    const c = this.ctl, s = this.surf; c.tank = this.fuel[0] > 0.02 ? 0 : 1; c.flaps = c.flaps > 0.5 ? 1 : 0; // pneumàtics: tot o res
    super.step(dt, env); this.air2 = clamp((this.air2 ?? 280) + (this.eng.running ? 1.2 : 0) * dt - (Math.abs(c.flaps - s.flap) > 0.01 ? 14 : 0) * dt - Math.max(c.brakeL, c.brakeR) * (c.park ? 0 : 1.5) * dt, 60, 300);
  }
}
