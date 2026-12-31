// Controls a la pantalla de l'iPad: volant i pedals per als cotxes i botons comuns per a tots els vehicles.
// El volant i els pedals s'amaguen quan hi ha un comandament connectat.
const cl = (v, a, b) => Math.min(b, Math.max(a, v)), REACH = 120; // píxels de recorregut fins al gir màxim
export class Touch {
  constructor(input, act) {
    const T = input.touch = { steer: 0, gas: 0, brake: 0, hand: 0 }, root = this.root = document.createElement('div'); root.id = 'touch'; root.hidden = true;
    root.innerHTML = '<div class="tbar"></div><div class="tdrive"><div id="tsteer" aria-label="Volant"><i></i></div><div class="tside"></div><div class="tped"><div data-p="brake">Fre</div><div data-p="gas">Gas</div></div></div>'; document.body.append(root);
    const btn = (to, label, code, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.className = cls; b.addEventListener('pointerdown', e => { e.preventDefault(); act(code, {}); }); root.querySelector(to).append(b); return b; };
    btn('.tbar', 'Menú', 'Escape'); btn('.tbar', 'Vista', 'KeyC'); btn('.tbar', 'Mapa', 'KeyM'); btn('.tbar', 'Dades', 'KeyH'); this.again = btn('.tbar', 'Tornar-hi', 'Enter', 'on');
    this.up = btn('.tside', 'Marxa +', 'KeyE'); this.down = btn('.tside', 'Marxa −', 'KeyQ'); btn('.tside', 'A la carretera', 'KeyR'); btn('.tside', 'Llums', 'KeyL');
    // arrossega el dit des del punt on l'has posat; b(e, origen) actualitza el valor i end() el torna a zero
    const hold = (el, move, end) => { let id = null, o = null; el.addEventListener('pointerdown', e => { if (id !== null) return; e.preventDefault(); id = e.pointerId; o = [e.clientX, e.clientY]; el.setPointerCapture(id); el.classList.add('on'); move(e, o); }); el.addEventListener('pointermove', e => { if (e.pointerId === id) move(e, o); }); const up = e => { if (e.pointerId !== id) return; id = null; el.classList.remove('on'); end(); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); (this.rel ||= []).push(() => { id = null; el.classList.remove('on'); end(); }); };
    const S = root.querySelector('#tsteer'), knob = S.firstChild, turn = v => { T.steer = Math.sign(v) * Math.abs(v) ** 1.35; knob.style.transform = `translateX(${v * REACH}px)`; }; hold(S, (e, o) => turn(cl((e.clientX - o[0]) / REACH, -1, 1)), () => turn(0));
    for (const el of root.querySelectorAll('[data-p]')) { const k = el.dataset.p; hold(el, e => { const q = el.getBoundingClientRect(), v = cl(1.15 - (e.clientY - q.top) / q.height, 0.3, 1); T[k] = v; el.style.setProperty('--v', v); }, () => { T[k] = 0; el.style.setProperty('--v', 0); }); } // més amunt, més fort
    const h = document.createElement('button'); h.type = 'button'; h.textContent = 'Fre de mà'; root.querySelector('.tside').prepend(h); hold(h, () => { T.hand = 1; }, () => { T.hand = 0; });
  }
  update(ac, sim, pad) {
    const show = !sim.paused && sim.started, drive = !!ac.car && !pad, again = !!ac.crashed || !!(ac.car && sim.rally?.done), gears = drive && !ac.auto, key = `${show}${drive}${again}${gears}`; if (key === this.key) return; this.key = key;
    this.root.hidden = !show; this.root.querySelector('.tdrive').hidden = !drive; this.again.hidden = !again; this.up.hidden = this.down.hidden = !gears; if (!show || !drive) for (const f of this.rel) f();
  }
}
