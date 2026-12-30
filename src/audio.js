// So sintetitzat: 12 cilindres del Merlin (parells d'explosions irregulars), compressor,
// pales, vent, sotragueig de pèrdua, rodes, pluja, trons i avisador de tren.
export class Sound {
  constructor() { this.on = false; this.vol = 0.8; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; } const C = this.ctx = new AudioContext(), SR = C.sampleRate; this.master = C.createGain(); this.master.gain.value = 0; const comp = C.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; this.master.connect(comp).connect(C.destination); this.on = true;
    const buf = (n, f) => { const b = C.createBuffer(2, n, SR); for (let c = 0; c < 2; c++) f(b.getChannelData(c), c); return b; };
    // un cicle = 2 voltes = 12 explosions; 8 cicles amb variació. Referència: 1200 rpm
    const cyc = Math.round(SR * 120 / 1200), N = cyc * 8, gap = Array.from({ length: 12 }, (_, i) => (i % 2 ? 0.006 : -0.004)), amp = Array.from({ length: 12 }, () => 0.72 + Math.random() * 0.5);
    const exh = buf(N, (d, c) => { for (let k = 0; k < 8; k++) for (let i = 0; i < 12; i++) { const side = i % 2 === c ? 1 : 0.55, t0 = Math.floor((k + i / 12 + gap[i]) * cyc), a = amp[i] * side * (0.88 + Math.random() * 0.24), f1 = 92 + Math.random() * 8, f2 = 235 + i * 5; for (let j = 0; j < SR * 0.045; j++) { const t = j / SR, q = ((t0 + j) % N + N) % N; d[q] += a * (Math.sin(6.2832 * f1 * t) * Math.exp(-t * 62) * 0.8 + Math.sin(6.2832 * f2 * t) * Math.exp(-t * 120) * 0.42 + (Math.random() * 2 - 1) * Math.exp(-t * 190) * 0.5); } } let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < N; i++) d[i] = Math.tanh(d[i] / m * 1.9) * 0.8; });
    const noise = buf(SR * 4, d => { let a = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; a = 0.985 * a + 0.12 * w; d[i] = w * 0.35 + a * 0.75; } });
    const loop = (b, g0 = 0) => { const s = C.createBufferSource(); s.buffer = b; s.loop = true; const g = C.createGain(); g.gain.value = g0; s.start(0, Math.random() * 2); return { s, g }; }, filt = (type, f, q = 0.7) => { const n = C.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    const inside = this.inF = filt('lowpass', 1400); inside.connect(this.master); const clean = C.createGain(); clean.connect(this.master);
    this.ex = loop(exh); this.exF = filt('lowpass', 900); this.ex.s.connect(this.exF).connect(this.ex.g).connect(inside); this.low = filt('lowshelf', 130); this.low.gain.value = 7; this.ex.g.connect(this.low).connect(inside);
    const osc = (type, g) => { const o = C.createOscillator(), a = C.createGain(); o.type = type; a.gain.value = 0; o.connect(a).connect(g); o.start(); return { o, g: a }; };
    this.prop = osc('triangle', inside); this.prop2 = osc('sine', inside); this.sc = osc('sine', inside); this.sc2 = osc('sawtooth', inside);
    const nz = (type, f, q, out = inside) => { const l = loop(noise), n = filt(type, f, q); l.s.connect(n).connect(l.g).connect(out); return { g: l.g, f: n, s: l.s }; };
    this.wind = nz('bandpass', 500, 0.5); this.buff = nz('lowpass', 70, 1.5); this.roll = nz('lowpass', 160, 1); this.rain = nz('highpass', 2400, 0.5, clean); this.skid = nz('bandpass', 1100, 6); this.wash = nz('bandpass', 260, 0.7); this.horn = osc('square', clean); this.horn.o.frequency.value = 410; this.noise = noise; this.clean = clean; this.filt = filt;
    // reactor: bramul de la tovera, espetec de la postcombustió, xiulet del ventilador i aire de cabina
    this.j = { roar: nz('lowpass', 420, 0.6), core: nz('bandpass', 900, 0.7), ab: nz('lowpass', 130, 1.1), hiss: nz('highpass', 3200, 0.4, clean), w1: osc('sawtooth', inside), w2: osc('sine', inside), w3: osc('sine', inside) };
  }
  thump(k, f = 90) { if (!this.on) return; const C = this.ctx, t = C.currentTime, s = C.createBufferSource(), g = C.createGain(), l = this.filt('lowpass', f * 4); s.buffer = this.noise; g.gain.setValueAtTime(Math.min(1.2, k), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); s.connect(l).connect(g).connect(this.master); s.start(t, Math.random() * 3); s.stop(t + 0.4); }
  thunder(d) { if (!this.on) return; const C = this.ctx, t = C.currentTime + Math.min(9, d / 340), s = C.createBufferSource(), g = C.createGain(), l = this.filt('lowpass', 900 - Math.min(750, d / 12)); s.buffer = this.noise; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.6 / (1 + d / 2500), t + 0.08); g.gain.linearRampToValueAtTime(0.5 / (1 + d / 2500), t + 0.9); g.gain.exponentialRampToValueAtTime(0.001, t + 4); s.connect(l).connect(g).connect(this.master); s.start(t, 0); s.stop(t + 4); }
  click() { this.thump(0.12, 900); }
  jet(ac, inside, fall, set, wx, t) {
    const j = this.j; if (!ac.jet) { for (const n of Object.values(j)) set(n.g.gain, 0); return; } for (const n of [this.ex, this.prop, this.prop2, this.sc, this.sc2, this.wash]) set(n.g.gain, 0);
    const { L, R } = ac.eng, n1 = (L.n1 + R.n1) / 200, pw = Math.max(0, (L.n2 + R.n2) / 200 - 0.6) / 0.4, on = Math.max(L.n2, R.n2) > 5 ? 1 : 0; let f = inside ? 1 : Math.min(1, 1 / (0.35 + (this.dist / 110) ** 1.15));
    // fora i supersònic: silenci davant del con de Mach i estampida quan passa
    if (!inside && ac.mach > 1.02 && this.rel) { const s = Math.hypot(...ac.vel) || 1, d = -(this.rel[0] * ac.vel[0] + this.rel[1] * ac.vel[1] + this.rel[2] * ac.vel[2]) / s, r = Math.hypot(...this.rel) || 1, hush = Math.acos(Math.max(-1, Math.min(1, d / r))) > Math.asin(1 / ac.mach); if (hush && r > 45) { f = 0; this.quiet = true; } else if (this.quiet) { this.quiet = false; this.thump(1.2, 45); setTimeout(() => this.thump(1.0, 55), 110); } } else this.quiet = false;
    const k = inside ? 0.42 : 1.15; set(j.roar.g.gain, on * f * k * (0.07 + 0.85 * pw ** 1.6)); set(j.roar.f.frequency, 180 + 650 * pw + (inside ? 0 : 500 * f)); set(j.core.g.gain, on * f * k * (0.05 + 0.26 * pw)); set(j.core.f.frequency, 500 + 1500 * n1); set(j.ab.g.gain, f * k * ac.eng.ab * 1.9 * (0.86 + 0.14 * Math.random())); const q = Math.min(1.6, ac.qbar / 26000); set(j.hiss.g.gain, inside ? 0.012 + 0.03 * q : 0.02 * f * on);
    set(j.w1.o.frequency, 260 + 2300 * n1); set(j.w1.g.gain, on * f * (inside ? 0.0045 : 0.012) * (0.3 + n1)); set(j.w2.o.frequency, 900 + 5200 * n1); set(j.w2.g.gain, on * f * (inside ? 0.003 : 0.016)); set(j.w3.o.frequency, 60 + 95 * n1); set(j.w3.g.gain, on * f * 0.05 * n1);
    set(this.wind.g.gain, (inside ? 0.26 : 0.05 * f) * q); set(this.wind.f.frequency, 420 + 1300 * Math.min(1, ac.mach)); set(this.buff.g.gain, Math.min(1.1, ac.stall * 0.9 + ac.surf.brake * q * 0.8 + ac.surf.gear * q * 1.1 + (wx.sigma || 0) * 0.04 * q));
  }
  update(ac, wx, inside, paused, dist, rel) {
    this.dist = dist; this.rel = rel;
    if (!this.on) return; const t = this.ctx.currentTime, set = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k), e = ac.eng, n = e.rpm / 3000, load = Math.max(0, Math.min(1, ((e.map || 0) - 10) / 55)), run = e.running ? 1 : 0, fall = inside ? 1 : 1 / (1 + (dist / 28) ** 1.3);
    set(this.master.gain, paused ? 0 : this.vol, 0.1); set(this.inF.frequency, inside ? 1250 + ac.ctl.canopy * 5000 : 9000);
    set(this.ex.s.playbackRate, Math.max(0.05, e.rpm / 1200 * (1 + (Math.random() - 0.5) * 0.006))); set(this.ex.g.gain, (run * (0.16 + 0.62 * load) * (0.55 + 0.45 * n) + (e.rpm > 40 && !run ? 0.05 : 0)) * fall * (1 - 0.4 * (e.misfire || 0) * Math.random())); set(this.exF.frequency, 380 + 1900 * load * (0.4 + n) + (inside ? 0 : 900));
    const bp = Math.max(1, e.rpm * (e.gear || 0.479) / 15); set(this.prop.o.frequency, bp); set(this.prop.g.gain, 0.20 * n * n * (0.4 + load) * fall); set(this.prop2.o.frequency, bp * 2); set(this.prop2.g.gain, 0.10 * n ** 3 * fall);
    const sf = Math.max(20, e.rpm * (e.blower ? 0.92 : 0.72)); set(this.sc.o.frequency, sf); set(this.sc.g.gain, 0.014 * n * load * fall); set(this.sc2.o.frequency, sf / 2.97); set(this.sc2.g.gain, 0.0035 * n * load * fall);
    const q = Math.min(1.5, (ac.ias / 150) ** 2); set(this.wind.g.gain, (inside ? 0.30 : 0.13) * q + ac.ctl.canopy * 0.4 * q); set(this.wind.f.frequency, 320 + ac.ias * 5.5); set(this.wash.g.gain, 0.1 * n * load * fall); set(this.buff.g.gain, Math.min(1.2, ac.stall * 1.5 + ac.surf.flap * q * 0.35 + ac.surf.gear * q * 0.4 + (wx.sigma || 0) * 0.05 * q));
    this.jet(ac, inside, fall, set, wx, t);
    const v = Math.hypot(ac.vel[0], ac.vel[2]); set(this.roll.g.gain, ac.onGround ? Math.min(0.9, v / 45) : 0); set(this.skid.g.gain, ac.onGround ? Math.min(0.35, ac.skid * 0.3) : 0, 0.03); set(this.rain.g.gain, wx.rainHere * (0.05 + 0.18 * Math.min(1, ac.tas / 100)));
    const horn = ac.type === 'p51' && ac.surf.gear < 0.9 && ac.ctl.throttle < 0.16 && ac.agl < 500 && !ac.crashed && !ac.onGround; set(this.horn.g.gain, horn && (t * 2.6) % 1 < 0.6 ? 0.022 : 0, 0.01);
    if (ac.touch > 0) { this.thump(ac.touch); ac.touch = 0; }
  }
}
