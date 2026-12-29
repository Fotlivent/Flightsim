// Contrasta l'F-14B amb xifres publicades (NATOPS, fitxes de la US Navy i de Grumman).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Tomcat, FULL } from '../src/fdm/tomcat.js';
import { JetAssist } from '../src/fdm/assist.js';
import { atmosphere, KT, FT } from '../src/fdm/atmosphere.js';
const env = (o = {}) => ({ wind: [0, 0, 0], cloud: 0, air: (p, out) => atmosphere(p[1], o.wx, out), ground: () => 0, normal: () => [0, 1, 0], surface: () => 'runway', ...o });
const DT = 1 / 240, Z = { pitch: 0, roll: 0, yaw: 0 };
const near = (v, lo, hi, what) => { console.log(`  ${what}: ${v.toFixed(2)}  [${lo}–${hi}]`); assert.ok(v >= lo && v <= hi, `${what} = ${v}`); };
function run(ac, e, secs, as, fn, each) { for (let i = 0; i < secs / DT; i++) { as.update(DT, ac, fn ? fn(ac, i * DT) : Z); ac.step(DT, e); each?.(ac, i * DT); if (ac.crashed) throw new Error(ac.crashed); } }
const at = (alt, v, thr, fuel = 0.5) => { const a = new Tomcat(); a.ctl.gear = a.surf.gear = 0; a.air = atmosphere(alt); a.fuel = [FULL / 2 * fuel, FULL / 2 * fuel]; a.place(0, alt, 0, 0, 0.03, v); a.ctl.throttle = thr; return a; };
const level = (alt, v, thr, secs, o = {}) => { const a = at(alt, v, thr, o.fuel); const as = new JetAssist(); as.engage(a); as.ap.alt = alt; const f = [...a.fuel]; run(a, env({ wx: o.wx }), secs, as, null, () => { a.fuel = [...f]; }); return a; };

test('velocitat màxima al nivell del mar', () => { const a = level(150, 360, 1, 90); near(a.mach, 1.08, 1.22, 'Mach'); near(a.surf.sweep, 67.9, 68, '° de fletxa'); near(a.eng.ff, 90000, 150000, 'lb/h totals'); });
test('velocitat màxima a 40.000 ft', () => { const a = level(40000 * FT, 480, 1, 260); near(a.mach, 1.8, 2.3, 'Mach'); });
test('amb potència militar no passa de Mach 1 en vol horitzontal', () => { const a = level(5000 * FT, 260, 0.8, 150); near(a.mach, 0.86, 1.0, 'Mach'); });
test('creuer a 35.000 ft', () => { const a = level(35000 * FT, 225, 0.6, 40); const as = new JetAssist(); as.engage(a); as.ap.alt = a.pos[1]; as.engageAthr(a); run(a, env(), 240, as); near(a.mach, 0.6, 0.9, 'Mach'); near(a.eng.ff, 3200, 6500, 'lb/h totals'); });
test('règim de pujada al nivell del mar amb postcombustió', () => {
  const a = at(300, 230, 1, 0.9); const as = new JetAssist(); let h0 = 0, t0 = 0, best = 0; run(a, env(), 30, as, q => ({ pitch: Math.max(-1, Math.min(1, (q.mach - 0.75) * 9 + (0.9 - q.pitch) * 0.2)), roll: 0, yaw: 0 }), (q, t) => { if (t - t0 > 1) { best = Math.max(best, (q.pos[1] - h0) / (t - t0)); h0 = q.pos[1]; t0 = t; } if (t < 0.01) h0 = q.pos[1]; }); near(best / FT * 60, 30000, 56000, 'ft/min');
});
test('aproximació: 15 unitats, tren i flaps fora', () => {
  const a = new Tomcat(); a.ctl.flaps = a.surf.flap = 1; a.ctl.gear = a.surf.gear = 1; a.fuel = [2500, 2500]; a.place(0, 600, 0, 0, 0.12, 70); a.ctl.throttle = 0.4; const as = new JetAssist(); as.engage(a); as.ap.alt = 600; as.engageAthr(a); run(a, env(), 60, as);
  near(a.units, 14.4, 15.6, 'unitats'); near(a.ias / KT, 120, 140, 'nusos'); near(a.eng.ff, 4500, 13000, 'lb/h totals'); near(a.pos[1], 585, 615, 'm');
});
test('l’ala segueix el programa del CADC i respecta els flaps', () => { const slow = level(3000, 125, 0.45, 8); near(slow.surf.sweep, 20, 22, '° a baix Mach'); const a = at(3000, 125, 0.45); a.ctl.flaps = a.surf.flap = 1; a.ctl.sweepMan = 68; run(a, env(), 5, new JetAssist()); near(a.surf.sweep, 20, 20.01, '° amb flaps'); });
test('gir a 6,5 g i velocitat de maniobra', () => { const a = at(1500, 200, 1); const as = new JetAssist(); let g = 0; run(a, env(), 8, as, (q, t) => ({ pitch: t > 2 ? 1 : 0, roll: t < 0.9 ? 0.6 : 0, yaw: 0 }), q => { g = Math.max(g, q.g); }); near(g, 5.2, 7.6, 'g'); });
test('velocitat de balanceig', () => { const a = at(3000, 210, 0.8); let p = 0; run(a, env(), 3, new JetAssist(), (q, t) => ({ pitch: 0, roll: t > 0.5 ? 1 : 0, yaw: 0 }), q => { p = Math.max(p, -q.w[2]); }); near(p * 57.3, 110, 200, '°/s'); });
test('enlairament des de pista amb potència militar', () => {
  const a = new Tomcat(); a.place(0, 2, 0, 0, 0, 0); a.ctl.flaps = a.surf.flap = 1; const as = new JetAssist(); a.ctl.brakeL = a.ctl.brakeR = 1; run(a, env(), 4, as); near(a.pitch * 57.3, -1.5, 2.5, '° assegut a terra'); near(a.pos[1], 1.85, 2.1, 'm d’alçada del CG'); a.ctl.brakeL = a.ctl.brakeR = 0; const z0 = a.pos[2]; let lift = 0, v = 0;
  run(a, env(), 40, as, (q, t) => { q.ctl.throttle = Math.min(0.8, t / 3); return { pitch: q.ias > 118 * KT && q.pitch < 0.17 ? 0.6 : 0, roll: 0, yaw: 0 }; }, q => { if (!lift && q.agl > 6) { lift = z0 - q.pos[2]; v = q.ias; } }); near(lift, 450, 1200, 'm fins a 6 m'); near(v / KT, 120, 175, 'nusos'); near(a.pos[0], -20, 20, 'm de desviació');
});
test('la calor redueix l’empenyiment', () => { const t = dT => { const a = new Tomcat(); a.place(0, 2, 0, 0, 0, 0, true, 15 + dT); a.ctl.throttle = 0.8; a.ctl.brakeL = a.ctl.brakeR = 1; run(a, env({ wx: { dT } }), 9, new JetAssist()); return a.eng.thrust; }; const cold = t(-15), hot = t(25); console.log(`  fred ${(cold / 4448).toFixed(1)} klbf · calor ${(hot / 4448).toFixed(1)} klbf`); assert.ok(cold > hot * 1.05); });
test('un motor parat: guinyada controlable i es torna a engegar', () => { const a = at(3000, 170, 0.7); a.ctl.cut[0] = true; const as = new JetAssist(); run(a, env(), 20, as); assert.equal(a.eng.L.running, false); near(Math.abs(a.bank) * 57.3, 0, 8, '° de balanceig'); a.ctl.cut[0] = false; run(a, env(), 25, as); assert.equal(a.eng.L.running, true); });
test('engegada en fred, assegut i estable', () => { const a = new Tomcat(); a.place(0, 2, 0, 1, 0, 0, false); a.ctl.brakeL = a.ctl.brakeR = 1; const as = new JetAssist(); a.autostart(); let t = 0; run(a, env(), 80, as, null, (q, s) => { if (!t && q.startT === null) t = s; }); near(t, 25, 70, 's fins a tenir els dos motors'); near(a.eng.L.n2, 62, 67, '% N2'); near(a.eng.L.egt, 430, 560, '°C'); assert.ok(Math.hypot(a.pos[0], a.pos[2]) < 1.5); });
test('pèrdua i mode realista: continua sent finit i recuperable', () => { const a = at(6000, 130, 0.4); const as = new JetAssist(); as.on = false; run(a, env(), 25, as, (q, t) => ({ pitch: t < 9 ? 1 : t < 14 ? -0.6 : 0, roll: 0, yaw: t < 6 ? 0.3 : 0 })); assert.ok([...a.pos, ...a.q, ...a.w].every(Number.isFinite)); near(a.alpha * 57.3, -12, 20, '° després de recuperar'); });
test('aterratge: contacte a uns 3,5 m/s, spoilers i frenada fins a aturar-se', () => {
  const a = new Tomcat(); a.ctl.flaps = a.surf.flap = 1; a.ctl.gear = a.surf.gear = 1; a.fuel = [2500, 2500]; a.place(0, 120, 0, 0, 0.12, 66); a.vel[1] = -3.5; a.ctl.throttle = 0.42; const as = new JetAssist(); as.engageAthr(a); let td = null, vs = 0;
  run(a, env(), 90, as, q => { if (q.onGround) { q.ctl.throttle = 0; q.ctl.brakeL = q.ctl.brakeR = 1; return Z; } return { pitch: Math.max(-1, Math.min(1, (-3.5 - q.vel[1]) * 0.12)), roll: 0, yaw: 0 }; }, q => { if (!q.onGround) vs = q.vel[1]; else if (td === null) td = [q.pos[2], vs, q.ias, q.pitch]; });
  near(-td[1], 2.2, 5, 'm/s de descens al contacte'); near(td[2] / KT, 112, 145, 'nusos'); near(a.tas, 0, 0.5, 'm/s al final'); near(td[0] - a.pos[2], 350, 1300, 'm de frenada'); near(a.pos[0], -12, 12, 'm de desviació');
});
test('sense balanceig holandès a velocitat d’aproximació', () => {
  const a = new Tomcat(); a.ctl.flaps = a.surf.flap = 1; a.ctl.gear = a.surf.gear = 1; a.fuel = [2500, 2500]; a.place(0, 600, 0, 0, 0.12, 66); a.ctl.throttle = 0.42; const as = new JetAssist(); as.engage(a); as.ap.alt = 600; as.engageAthr(a); run(a, env(), 20, as); as.ap.hdg = a.heading + 0.12; let b = 0, bk = 0;
  run(a, env(), 40, as, null, (q, t) => { if (t > 20) { b = Math.max(b, Math.abs(q.beta)); bk = Math.max(bk, Math.abs(q.bank)); } }); near(b, 0, 0.01, 'rad de lliscada'); near(bk, 0, 0.03, 'rad de balanceig'); near(a.heading, 0.10, 0.14, 'rad de rumb');
});
