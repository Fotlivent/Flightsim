// Contrasta el model amb xifres d'assaigs publicats del Spitfire LF Mk IX (Merlin 66, +18 lb/in², ≈7.400 lb).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Spitfire, SPIT, psi, chord } from '../src/fdm/spitfire.js';
import { Assist } from '../src/fdm/assist.js';
import { atmosphere, MPH, FT } from '../src/fdm/atmosphere.js';
const env = (o = {}) => ({ wind: [0, 0, 0], cloud: 0, air: (p, out) => atmosphere(p[1], o.wx, out), ground: () => 0, normal: () => [0, 1, 0], surface: () => 'runway', ...o }), DT = 1 / 240;
const near = (v, lo, hi, what) => { console.log(`  ${what}: ${v.toFixed(2)}  [${lo}–${hi}]`); assert.ok(v >= lo && v <= hi, `${what} = ${v}`); };
function fly(ac, e, secs, inp, each) { const as = new Assist(); if (inp?.ap) { as.engage(ac); as.ap.alt = inp.ap; } for (let i = 0; i < secs / DT; i++) { as.update(DT, ac, inp?.fn ? inp.fn(ac, i * DT) : { pitch: 0, roll: 0, yaw: 0 }); ac.step(DT, e); each?.(ac, i * DT); if (ac.crashed) throw new Error(ac.crashed); } return as; }
const level = (alt, thr, prop, secs = 240, v = 140) => { const a = new Spitfire(); a.place(0, alt, 0, 0, 0.03, v); a.ctl.throttle = thr; a.ctl.prop = prop; a.ctl.gear = a.surf.gear = 0; fly(a, env(), secs, { ap: alt }); return a; };
test('superfície alar i pes', () => { let S = 0; for (const p of SPIT.wing()) S += p.S; near(S / 0.955, 22, 22.9, 'm²'); near(new Spitfire().mass / 0.45359, 7150, 7600, 'lb'); });
test('velocitat màxima al nivell del mar, +18', () => { const a = level(100, 1, 1); near(a.tas / MPH, 325, 345, 'mph'); near(psi(a.eng.map), 17.4, 18.4, 'lb/in²'); near(a.eng.hp, 1500, 1800, 'hp'); });
test('velocitat màxima a 21.000 ft, +18', () => { const a = level(21000 * FT, 1, 1, 300, 170); near(a.tas / MPH, 392, 415, 'mph'); assert.equal(a.eng.blower, 1); });
test('creuer a 10.000 ft', () => { const a = level(10000 * FT, 0.5, 0.3); near(a.tas / MPH, 215, 310, 'mph'); near(a.eng.gph * 0.83267, 28, 62, 'gal imp./h'); near(a.eng.coolant, 80, 115, '°C'); });
test('règim de pujada, +18', () => { const a = new Spitfire(); a.place(0, 600, 0, 0, 0.2, 76); a.ctl.throttle = 1; a.ctl.gear = a.surf.gear = 0; let h0, h1; fly(a, env(), 60, { fn: q => ({ pitch: Math.max(-1, Math.min(1, (q.ias - 76) * 0.06)), roll: 0, yaw: 0 }) }, (q, t) => { if (t < 20) h0 = q.pos[1]; h1 = q.pos[1]; }); near((h1 - h0) / 40 / FT * 60, 4000, 5200, 'ft/min'); });
for (const [fl, lo, hi] of [[0, 84, 100], [1, 70, 88]]) test(`pèrdua sense motor, flaps ${fl ? 'fora' : 'dins'}`, () => {
  const a = new Spitfire(); a.place(0, 2500, 0, 0, 0.05, 66); Object.assign(a.ctl, { throttle: 0.02, flaps: fl, gear: fl }); a.surf.flap = a.surf.gear = fl; let v = 0;
  for (let i = 0; i < 60 / DT; i++) { a.ctl.pitch = Math.max(-1, Math.min(1, a.ctl.pitch + ((-0.6 - a.vel[1]) * 0.35 - a.w[0] * 6) * DT)); a.ctl.roll = Math.max(-1, Math.min(1, a.w[2] * 1.5 - a.bank * 2)); a.ctl.yaw = Math.max(-1, Math.min(1, a.beta * 4)); a.step(DT, env()); if (a.stall > 0.5) { v = a.ias; break; } } near(v / MPH, lo, hi, 'mph');
});
test('l’arrel de l’ala entra en pèrdua abans que la punta', () => { const w = SPIT.wing().filter(p => p.s > 0), m = p => p.stall - p.inc; assert.ok(m(w[0]) < m(w[5])); assert.ok(chord(0) > 2.5 && chord(5.6) < 0.3); });
test('gira més tancat que un P-51D', async () => { const { Aircraft } = await import('../src/fdm/aircraft.js'); const wl = a => a.mass / a.cfg.S; assert.ok(wl(new Spitfire()) < wl(new Aircraft()) * 0.8); });
test('enlairament i assegut', () => {
  const a = new Spitfire(); a.place(0, 1.9, 0, 0, 0.19, 0); fly(a, env(), 5); near(a.pitch * 57.3, 8, 14, '° assegut'); near(a.pos[1], 1.5, 1.68, 'm d’alçada'); const z0 = a.pos[2]; let lift = 0, x = 0;
  fly(a, env(), 45, { fn: (q, t) => { q.ctl.throttle = Math.min(0.9, t / 5); return { pitch: q.ias > 42 ? 0.3 : 0, roll: 0, yaw: 0 }; } }, q => { if (!lift && q.agl > 6) { lift = z0 - q.pos[2]; x = q.pos[0]; } }); near(lift, 180, 700, 'm fins a 6 m'); near(x, -12, 12, 'm de desviació');
});
test('aturat amb frens, no es mou', () => { const a = new Spitfire(); a.place(0, 1.9, 0, 1, 0.19, 0); a.ctl.brakeL = a.ctl.brakeR = 1; fly(a, env(), 8); const p = [...a.pos]; fly(a, env(), 8); assert.ok(Math.hypot(a.pos[0] - p[0], a.pos[2] - p[2]) < 1.5); });
test('flaps de dues posicions i dipòsits en ordre', () => { const a = new Spitfire(); a.place(0, 1500, 0, 0, 0, 90); a.ctl.gear = a.surf.gear = 0; a.ctl.throttle = 0.5; a.ctl.flaps = 0.8; a.fuel = [0.3, 40, 0]; fly(a, env(), 60, { ap: 1500 }); assert.equal(a.surf.flap, 1); assert.ok(a.fuel[0] < 0.05 && a.fuel[1] < 40 && a.eng.running); });
test('barrena i mode realista: valors finits', () => { const a = new Spitfire(); a.place(0, 4000, 0, 0, 0, 60); a.ctl.gear = a.surf.gear = 0; const as = new Assist(); as.on = false; for (let i = 0; i < 25 / DT; i++) { as.update(DT, a, { pitch: i * DT < 10 ? 1 : -0.4, roll: 0, yaw: i * DT < 8 ? 1 : 0 }); a.step(DT, env()); if (a.crashed) break; } assert.ok([...a.pos, ...a.q, ...a.w].every(Number.isFinite)); });
