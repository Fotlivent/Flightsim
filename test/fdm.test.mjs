// Contrasta el model de vol amb les xifres publicades del P-51D (≈9.600 lb).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Aircraft } from '../src/fdm/aircraft.js';
import { Assist } from '../src/fdm/assist.js';
import { atmosphere, MPH, FT } from '../src/fdm/atmosphere.js';

export const env = (o = {}) => ({ wind: [0, 0, 0], cloud: 0, air: (p, out) => atmosphere(p[1], o.wx, out), ground: () => 0, normal: () => [0, 1, 0], surface: () => 'runway', ...o });
const DT = 1 / 240;
function fly(ac, e, secs, inp, each) {
  const as = new Assist(); as.on = true;
  if (inp?.ap) { as.engage(ac); as.ap.alt = inp.ap; }
  for (let i = 0; i < secs / DT; i++) { const c = inp?.fn ? inp.fn(ac, i * DT) : { pitch: 0, roll: 0, yaw: 0 }; as.update(DT, ac, c); ac.step(DT, e); each?.(ac, i * DT); if (ac.crashed) throw new Error(ac.crashed); }
  return as;
}
const level = (alt, thr, prop, secs = 240, v = 150, wx) => {
  const ac = new Aircraft(); ac.place(0, alt, 0, 0, 0.03, v); ac.ctl.throttle = thr; ac.ctl.prop = prop; ac.ctl.gear = ac.surf.gear = 0;
  fly(ac, env({ wx }), secs, { ap: alt }); return ac;
};
const near = (v, lo, hi, what) => { console.log(`  ${what}: ${v.toFixed(1)}  [${lo}–${hi}]`); assert.ok(v >= lo && v <= hi, `${what} = ${v}`); };

test('velocitat màxima al nivell del mar, 67"', () => { const a = level(100, 1, 1); near(a.tas / MPH, 345, 385, 'mph'); near(a.eng.hp, 1550, 1780, 'hp'); near(a.eng.gph, 150, 205, 'gal/h'); });
test('velocitat màxima a 25.000 ft, 67"', () => { const a = level(25000 * FT, 1, 1, 300, 180); near(a.tas / MPH, 415, 450, 'mph'); assert.equal(a.eng.blower, 1); });
test('creuer econòmic a 10.000 ft', () => { const a = level(10000 * FT, 0.52, 0.45); near(a.tas / MPH, 240, 330, 'mph'); near(a.eng.gph, 38, 75, 'gal/h'); near(a.eng.coolant, 85, 115, '°C refrigerant'); });
test('el vent, la calor i la humitat canvien la marxa del motor', () => {
  const cold = level(300, 0.9, 1, 150, 150, { dT: -20 }), hot = level(300, 0.9, 1, 150, 150, { dT: 22, rh: 0.95 });
  console.log(`  fred ${cold.eng.hp.toFixed(0)} hp / ${cold.eng.gph.toFixed(0)} gph · calor ${hot.eng.hp.toFixed(0)} hp / ${hot.eng.gph.toFixed(0)} gph`);
  assert.ok(cold.eng.hp > hot.eng.hp * 1.04); assert.ok(cold.eng.gph > hot.eng.gph);
});
test('règim de pujada a 67"', () => {
  const ac = new Aircraft(); ac.place(0, 500, 0, 0, 0.2, 76); ac.ctl.throttle = 1; ac.ctl.gear = ac.surf.gear = 0;
  let h0, h1; fly(ac, env(), 60, { fn: a => ({ pitch: Math.max(-1, Math.min(1, (a.ias - 76) * 0.06 - a.acc[2] * 0)), roll: 0, yaw: 0 }) }, (a, t) => { if (t < 20) h0 = a.pos[1]; h1 = a.pos[1]; });
  near((h1 - h0) / 40 / FT * 60, 2900, 4000, 'ft/min');
});
for (const [fl, gear, lo, hi] of [[0, 0, 96, 118], [1, 1, 82, 104]]) test(`pèrdua sense motor, flaps ${fl * 50}°`, () => {
  const ac = new Aircraft(); ac.place(0, 2500, 0, 0, 0.05, 70); Object.assign(ac.ctl, { throttle: 0.02, flaps: fl, gear }); ac.surf.flap = fl; ac.surf.gear = gear;
  let v = 0; const as = new Assist(); as.on = false;
  for (let i = 0; i < 60 / DT; i++) { // desacceleració d'uns 1 kt/s amb l'elevador a mà
    ac.ctl.pitch = Math.max(-1, Math.min(1, ac.ctl.pitch + ((-0.6 - ac.vel[1]) * 0.35 - ac.w[0] * 6) * DT)); ac.ctl.roll = Math.max(-1, Math.min(1, ac.w[2] * 1.5 - ac.bank * 2)); ac.ctl.yaw = Math.max(-1, Math.min(1, ac.beta * 4));
    ac.step(DT, env()); if (ac.stall > 0.5) { v = ac.ias; break; }
  }
  near(v / MPH, lo, hi, 'mph IAS');
});
test('enlairament des de pista', () => {
  const ac = new Aircraft(); ac.place(0, 2.0, 0, 0, 0.2, 0); ac.ctl.throttle = 0;
  fly(ac, env(), 4); near(ac.pitch * 57.3, 9, 14, '° assegut a terra'); assert.ok(ac.onGround);
  const z0 = ac.pos[2]; let lift = 0;
  fly(ac, env(), 60, { fn: (a, t) => { a.ctl.throttle = Math.min(0.9, t / 5); a.ctl.flaps = 0.4; return { pitch: a.ias > 48 ? 0.35 : 0, roll: 0, yaw: 0 }; } }, a => { if (!lift && a.agl > 6) { lift = z0 - a.pos[2]; a.drift = a.pos[0]; } });
  near(lift, 250, 900, 'm fins a 6 m d’altura'); near(ac.drift, -15, 15, 'm de desviació');
});
test('assegut amb frens no es mou ni oscil·la', () => {
  const ac = new Aircraft(); ac.place(0, 2.0, 0, 1, 0.2, 0); ac.ctl.brakeL = ac.ctl.brakeR = 1; fly(ac, env(), 8); const p = [...ac.pos]; fly(ac, env(), 8);
  assert.ok(Math.hypot(ac.pos[0] - p[0], ac.pos[2] - p[2]) < 1.5); assert.ok(Math.abs(ac.vel[1]) < 0.02);
});
test('sense combustible el motor es para', () => { const ac = new Aircraft(); ac.place(0, 2000, 0, 0, 0, 120); ac.fuel = [0.05, 0, 0]; ac.ctl.throttle = 0.6; fly(ac, env(), 40); assert.equal(ac.eng.running, false); assert.ok(ac.eng.thrust < 0); });
test('arrencada en fred', () => {
  const ac = new Aircraft(); ac.place(0, 2, 0, 0, 0.2, 0, false); Object.assign(ac.ctl, { throttle: 0.06, brakeL: 1, brakeR: 1, primer: true, starter: false }); fly(ac, env(), 2);
  ac.ctl.primer = false; ac.ctl.starter = true; fly(ac, env(), 5); ac.ctl.starter = false; fly(ac, env(), 6); assert.ok(ac.eng.running); near(ac.eng.rpm, 600, 1300, 'rpm al ralentí');
});
