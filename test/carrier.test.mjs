// Operacions a coberta: catapulta, senda automàtica, cables i errors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Tomcat } from '../src/fdm/tomcat.js';
import { JetAssist } from '../src/fdm/assist.js';
import { Carrier, AIM, DECK } from '../src/fdm/carrier.js';
import { atmosphere, KT } from '../src/fdm/atmosphere.js';
const DT = 1 / 240, Z = { pitch: 0, roll: 0, yaw: 0 };
const near = (v, lo, hi, what) => { console.log(`  ${what}: ${v.toFixed(2)}  [${lo}–${hi}]`); assert.ok(v >= lo && v <= hi, `${what} = ${v}`); };
function scene({ kt = 12, hdg = 0.7, fuel = 2500 } = {}) {
  const s = new Carrier(500, -300); s.wind(hdg, kt * KT); s.reset(); const a = new Tomcat(), as = new JetAssist(), log = []; a.fuel = [fuel, fuel]; a.ctl.gear = a.surf.gear = 1;
  const wind = [-Math.sin(hdg) * kt * KT, 0, Math.cos(hdg) * kt * KT], env = s.wrap({ wind, cloud: 0, air: (p, o) => atmosphere(p[1], undefined, o), ground: () => 0, normal: () => [0, 1, 0], surface: () => 'water' }, () => a);
  const run = (secs, inp, each) => { for (let i = 0; i < secs / DT; i++) { s.step(DT, a); as.update(DT, a, inp ? inp(a, i * DT) : Z); a.step(DT, env); s.lso(a, DT); log.push(...s.ev.splice(0)); if (a.crashed || each?.(a, i * DT)) break; } };
  const final = (d, w = 0, dh = 0, v = 66) => { const f = s.dir(-0.15708), u = AIM - d, [x0, z0] = s.world(8, 163); s.auto = true; a.ctl.flaps = a.surf.flap = 1; a.place(x0 + f[0] * u - f[1] * w, DECK + 3.3 + d * 0.0612 + dh, z0 + f[1] * u + f[0] * w, s.hdg - 0.157, 0.12, v); a.vel[0] += 0; a.vel[1] = -3; a.ctl.hook = a.surf.hook = 1; a.ctl.throttle = 0.42; };
  return { s, a, as, run, log, final };
}
test('coberta en moviment: aparcat no llisca', () => { const { s, a, as, run } = scene({ kt: 25 }); s.seat(a, 0); s.cat = null; const p = [0, 40]; const [x, z] = s.world(...p); a.pos = [x, s.hAt(...p) + a.restH, z]; a.ctl.park = true; a.ctl.brakeL = a.ctl.brakeR = 1; run(30); assert.equal(a.crashed, null); const l = s.local(a.pos[0], a.pos[2]); near(Math.hypot(l[0] - p[0], l[1] - p[1]), 0, 0.6, 'm de deriva en 30 s'); });
for (const fuel of [2500, 8100]) test(`catapulta amb ${fuel * 2} lb`, () => {
  const { s, a, run, log } = scene({ fuel }); s.seat(a, 0); a.ctl.flaps = 1; run(3); assert.equal(s.fire(a), 'gas'); a.ctl.throttle = fuel > 5000 ? 1 : 0.8; run(8); near(Math.hypot(...s.local(a.pos[0], a.pos[2]).map((v, i) => v - [11, -58][i])), 0, 0.3, 'm mentre espera'); assert.equal(s.fire(a), true);
  let g = 0, t = 0, low = 99; run(4, null, (q, k) => { g = Math.max(g, -q.acc[2] / 9.81); t = k; return log.some(e => e[0] === 'off'); }); near(g, 1.8, 3.6, 'g longitudinals'); near(t, 1.8, 3.6, 's de recorregut'); near(a.ias / KT, 140, 165, 'nusos al final'); run(12, null, q => { low = Math.min(low, q.pos[1]); }); assert.equal(a.crashed, null); near(low, 15, 40, 'm de cota mínima'); near(a.pos[1], 60, 900, 'm al cap de 12 s'); near(Math.abs(a.bank), 0, 0.2, 'rad de balanceig');
});
for (const [kt, w, dh] of [[12, 0, 0], [5, 60, 10], [28, -70, -12]]) test(`ACLS i cable amb ${kt} kt de vent, desplaçat ${w} m`, () => {
  const { s, a, as, run, log, final } = scene({ kt }); final(4500, w, dh); as.engage(a); as.ap.ship = s; let vs = 0, u = 0, gmin = 0; run(140, null, q => { if (!q.onGround) vs = q.vel[1]; gmin = Math.max(gmin, q.acc[2] / 9.81); return log.some(e => e[0] === 'free'); });
  assert.equal(a.crashed, null); const trap = log.find(e => e[0] === 'trap'); const gr = s.grade(trap?.[1]); console.log('  esdeveniments:', JSON.stringify(log), 'nota:', gr); assert.ok(trap, 'ha d’agafar un cable'); near(-vs, 1.5, 6.5, 'm/s de descens'); near(trap[1], 1, 4, 'cable'); near(gmin, 1.3, 4.5, 'g de frenada'); assert.ok(log.some(e => e[0] === 'free')); assert.match(gr || '', /OK|Fair/);
});
test('sense ganxo: toca, marxa i torna a volar', () => { const { s, a, as, run, final } = scene(); final(2500); as.engage(a); as.ap.ship = s; a.ctl.hook = a.surf.hook = 0; let hit = false; run(75, null, q => { if (q.onGround) { hit = true; q.ctl.throttle = 0.8; q.launchT ??= 0; } }); assert.ok(hit); assert.equal(a.crashed, null); near(a.pos[1], 40, 1500, 'm'); });
test('massa baix: xoca contra la popa', () => { const { a, run, final } = scene(); final(300, 0, -28); a.vel[1] = -1; run(20); assert.match(a.crashed || '', /popa|mar|portaavions/); });
