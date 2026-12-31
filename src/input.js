// Teclat, ratolí i comandaments. L'assignació per defecte és per a l'SteelSeries Nimbus+
// (i qualsevol comandament amb «mapping: standard»); si el navegador no el reconeix com a
// estàndard, l'assistent de calibratge aprèn cada palanca i botó i ho desa.
const cl = (v, a, b) => Math.min(b, Math.max(a, v));
const STD = { lx: ['a', 0, 1], ly: ['a', 1, 1], rx: ['a', 2, 1], ry: ['a', 3, 1], A: ['b', 0], B: ['b', 1], X: ['b', 2], Y: ['b', 3], L1: ['b', 4], R1: ['b', 5], L2: ['b', 6], R2: ['b', 7], more: ['b', 8], menu: ['b', 9], L3: ['b', 10], R3: ['b', 11], up: ['b', 12], down: ['b', 13], left: ['b', 14], right: ['b', 15] };
export const WIZARD = [['lx', 'Palanca esquerra cap a la DRETA'], ['ly', 'Palanca esquerra cap AVALL'], ['rx', 'Palanca dreta cap a la DRETA'], ['ry', 'Palanca dreta cap AVALL'], ['R2', 'Gatell R2 (dret, a fons)'], ['L2', 'Gatell L2 (esquerre, a fons)'], ['R1', 'Botó R1'], ['L1', 'Botó L1'], ['A', 'Botó A'], ['B', 'Botó B'], ['X', 'Botó X'], ['Y', 'Botó Y'], ['up', 'Creueta AMUNT'], ['down', 'Creueta AVALL'], ['left', 'Creueta ESQUERRA'], ['right', 'Creueta DRETA'], ['menu', 'Botó MENÚ (≡)'], ['more', 'Botó •••'], ['L3', 'Prémer la palanca esquerra'], ['R3', 'Prémer la palanca dreta']];
// lectura d'un control lògic: eixos −1..1, botons 0..1
export function readPad(pad, m) {
  if (!m) return 0; const [k, i, s = 1, rest = 0, val] = m;
  if (k === 'b') return pad.buttons[i]?.value ?? 0;
  if (k === 'h') return Math.abs((pad.axes[i] ?? 9) - val) < 0.12 ? 1 : 0; // creueta com a eix «hat»
  if (k === 't') return cl(((pad.axes[i] ?? rest) - rest) / (val - rest), 0, 1);
  return cl((pad.axes[i] ?? 0) * s, -1, 1);
}
const curve = (v, dz = 0.09, ex = 1.7) => { const a = Math.abs(v); return a < dz ? 0 : Math.sign(v) * ((a - dz) / (1 - dz)) ** ex; };
export class Input {
  constructor(canvas, act) {
    this.keys = new Set(); this.act = act; this.pitch = this.roll = this.yaw = 0; this.look = { x: 0, y: 0, zoom: 1, held: 0 }; this.prev = {}; this.pad = null; this.invert = false; this.mouseFly = false; this.mx = this.my = 0; this.usingPad = 0; this.capture = null; this.enabled = true; this.car = { steer: 0, gas: 0, brake: 0, hand: 0 };
    addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.target.matches?.('input,select')) return; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) { if (!this.enabled && e.code === 'Tab') return; if (this.enabled) e.preventDefault(); } if (!e.repeat) { this.keys.add(e.code); act(e.code, e); } });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    const pts = new Map(), gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }; canvas.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); }); for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => pts.delete(e.pointerId));
    canvas.addEventListener('pointermove', e => { this.mx = e.clientX / innerWidth * 2 - 1; this.my = e.clientY / innerHeight * 2 - 1; const p = pts.get(e.pointerId); if (!p) return; const g = pts.size === 2 ? gap() : 0, dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; this.look.held = 4; if (g) this.look.zoom = cl(this.look.zoom * g / Math.max(20, gap()), 0.35, 5); /* pinça */ else { this.look.x -= dx * 0.0035; this.look.y = cl(this.look.y - dy * 0.0035, -1.35, 1.5); } });
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.look.zoom = cl(this.look.zoom * Math.exp(e.deltaY * 0.0012), 0.35, 5); }, { passive: false });
    addEventListener('gamepadconnected', e => { this.lastPad = e.gamepad.index; act('padOn', e.gamepad); }); addEventListener('gamepaddisconnected', e => act('padOff', e.gamepad));
  }
  key(id) { return `mustang.pad.${id}`; }
  mapFor(p) { if (this.mapId !== p.id) { this.mapId = p.id; let s = null; try { s = JSON.parse(localStorage.getItem(this.key(p.id))); } catch { } this.map = s || (p.mapping === 'standard' ? STD : null); this.custom = !!s; } return this.map; }
  current() { const l = [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected && p.axes.length >= 2 && p.buttons.length >= 4); return l.find(p => p.index === this.lastPad) || l.find(p => /nimbus|steelseries/i.test(p.id)) || l[0] || null; }
  poll(dt, ac) {
    if (ac.car) return this.pollCar(dt, ac);
    const k = this.keys, c = ac.ctl, d = (a, b) => (k.has(a) ? 1 : 0) - (k.has(b) ? 1 : 0); let P = d('ArrowDown', 'ArrowUp'), R = d('ArrowRight', 'ArrowLeft'), Y = d('KeyD', 'KeyA');
    const ramp = (v, t, up, dn) => v + cl(t - v, -dt * (Math.abs(t) > 0.01 ? up : dn), dt * (Math.abs(t) > 0.01 ? up : dn));
    this.kp = ramp(this.kp || 0, P, 2.2, 5); this.kr = ramp(this.kr || 0, R, 3.2, 6); this.ky = ramp(this.ky || 0, Y, 2, 4);
    let p = this.kp, r = this.kr, y = this.ky, brake = k.has('KeyB') ? 1 : 0;
    if (this.mouseFly) { p += curve(this.my, 0.04, 1.4); r += curve(this.mx, 0.04, 1.4); }
    const jet = !!ac.jet; let gas = d('KeyW', 'KeyS') * 0.45; if (!jet) c.throttle = cl(c.throttle + gas * dt, 0, 1); c.prop = cl(c.prop + d('KeyE', 'KeyQ') * dt * 0.35, 0, 1);
    c.trimP = cl(c.trimP + d('Home', 'End') * dt * 0.25, -1, 1);
    const pad = this.current(); this.pad = pad;
    if (pad && !this.capture) {
      const m = this.mapFor(pad);
      if (m) {
        const v = n => readPad(pad, m[n]), lx = curve(v('lx')), ly = curve(v('ly')); if (Math.abs(lx) + Math.abs(ly) > 0.02 || v('R2') > 0.05) this.usingPad = 5;
        r += lx; p += (this.invert ? -1 : 1) * ly; y += v('R1') - v('L1');
        const tg = (v('R2') ** 1.5 - v('L2') ** 1.5) * 0.55; if (jet) gas += tg; else c.throttle = cl(c.throttle + tg * dt, 0, 1); c.prop = cl(c.prop + (v('right') - v('left')) * dt * 0.35, 0, 1); brake = Math.max(brake, v('A'));
        const rx = curve(v('rx'), 0.12, 1.5), ry = curve(v('ry'), 0.12, 1.5); this.padLook = [rx, ry]; if (rx || ry) this.look.held = 1.2;
        for (const n of ['B', 'X', 'Y', 'up', 'down', 'left', 'right', 'menu', 'more', 'L3', 'R3', 'A']) { const on = v(n) > 0.5; if (on && !this.prev[n]) this.act('pad:' + n); this.prev[n] = on; }
      } else this.padLook = null;
    } else this.padLook = null;
    // F-14: el gas s'atura a potència militar; cal deixar anar i tornar a prémer per a la postcombustió
    if (jet) { this.gas = Math.abs(gas) > 0.04; if (gas <= 0.04) this.stop = false; let t = cl(c.throttle + gas * dt, 0, 1); if (gas > 0 && c.throttle < c.detent - 1e-6 && t >= c.detent) { t = c.detent; this.stop = true; } else if (this.stop && gas > 0) t = c.throttle; if (gas < 0 && c.throttle > c.detent && t < c.detent) t = c.detent - 0.001; c.throttle = t; }
    this.usingPad = Math.max(0, this.usingPad - dt); this.pitch = cl(p, -1, 1); this.roll = cl(r, -1, 1); this.yaw = cl(y, -1, 1);
    const park = c.park ? 1 : 0; c.brakeL = Math.max(brake * (1 - Math.max(0, this.yaw) * 0.6), park); c.brakeR = Math.max(brake * (1 - Math.max(0, -this.yaw) * 0.6), park);
    this.look.held = Math.max(0, this.look.held - dt);
  }
  // Cotxe: direcció progressiva amb el teclat (més lenta com més de pressa vas) i analògica amb el comandament
  pollCar(dt, ac) {
    const k = this.keys, on = (...a) => a.some(x => k.has(x)) ? 1 : 0, C = this.car, go = (v, t, r) => v + cl(t - v, -dt * r, dt * r), v = Math.abs(ac.speed), t = on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'); let s = this.ks = go(this.ks || 0, t, t && Math.sign(t) === Math.sign(this.ks || t) ? 3.4 / (1 + v / 45) : 6.5), gas = this.kg = go(this.kg || 0, on('ArrowUp', 'KeyW'), 5), brk = this.kb = go(this.kb || 0, on('ArrowDown', 'KeyS'), 4.5), hand = on('Space');
    if (this.mouseFly) s += curve(this.mx, 0.03, 1.3); const pad = this.current(); this.pad = pad; this.padLook = null; const m = pad && !this.capture ? this.mapFor(pad) : null;
    if (m) { const r = n => readPad(pad, m[n]), lx = curve(r('lx'), 0.07, 1.45); if (Math.abs(lx) > 0.02 || r('R2') > 0.05) this.usingPad = 5; this.ps = go(this.ps || 0, lx, 9); s += this.ps; gas = Math.max(gas, cl(r('R2') * 1.06, 0, 1)); brk = Math.max(brk, cl(r('L2') * 1.06, 0, 1)); hand = Math.max(hand, r('A') > 0.5 ? 1 : 0); const rx = curve(r('rx'), 0.12, 1.5), ry = curve(r('ry'), 0.12, 1.5); this.padLook = [rx, ry]; if (rx || ry) this.look.held = 1.2; for (const n of ['B', 'X', 'Y', 'up', 'down', 'left', 'right', 'menu', 'more', 'L3', 'R3', 'A', 'L1', 'R1']) { const o = r(n) > 0.5; if (o && !this.prev[n]) this.act('pad:' + n); this.prev[n] = o; } }
    const t2 = this.touch; if (t2 && !pad) { this.ts = go(this.ts || 0, t2.steer, 9); s += this.ts; gas = Math.max(gas, t2.gas); brk = Math.max(brk, t2.brake); hand = Math.max(hand, t2.hand); }
    this.usingPad = Math.max(0, this.usingPad - dt); this.look.held = Math.max(0, this.look.held - dt); C.steer = cl(s, -1, 1); C.gas = gas; C.brake = brk; C.hand = hand;
  }
  // Assistent: retorna una promesa per a cada pas; compara amb la posició de repòs.
  startWizard(onStep, onEnd) {
    const pad = this.current(); if (!pad) return onEnd(null); const rest = { a: [...pad.axes], b: pad.buttons.map(b => b.value) }, map = {}; let i = 0, wait = true, calm = 0; onStep(0);
    const used = m => Object.values(map).some(q => q[0] === m[0] && q[1] === m[1] && q[4] === m[4]);
    const next = m => { if (m) map[WIZARD[i][0]] = m; i++; wait = true; calm = 0; if (i >= WIZARD.length) { this.capture = null; localStorage.setItem(this.key(pad.id), JSON.stringify(map)); this.mapId = null; onEnd(map); } else onStep(i); };
    this.capture = {
      skip: () => next(null), cancel: () => { this.capture = null; onEnd(null); },
      tick: () => {
        const p = this.current(); if (!p) return; const n = WIZARD[i][0], ax = ['lx', 'ly', 'rx', 'ry'].includes(n), da = p.axes.map((v, j) => v - (rest.a[j] ?? 0)), quiet = da.every(v => Math.abs(v) < 0.25) && p.buttons.every(b => b.value < 0.25);
        if (wait) { calm = quiet ? calm + 1 : 0; if (calm > 8) wait = false; return; }
        if (!ax) { const b = p.buttons.findIndex(q => q.value > 0.6); if (b >= 0 && !used(['b', b])) return next(['b', b]); }
        const j = da.reduce((m, v, q) => (Math.abs(v) > Math.abs(da[m]) ? q : m), 0); if (Math.abs(da[j]) < 0.65) { this.hold = 0; return; } if ((this.hold = (this.hold || 0) + 1) < 6) return; this.hold = 0;
        if (ax) { if (Math.abs(rest.a[j]) < 0.4) next(['a', j, Math.sign(da[j])]); } else if (n === 'L2' || n === 'R2') next(['t', j, 1, rest.a[j], p.axes[j]]); else next(['h', j, 1, rest.a[j], p.axes[j]]);
      },
    };
  }
  forget() { const p = this.current(); if (p) localStorage.removeItem(this.key(p.id)); this.mapId = null; }
}
