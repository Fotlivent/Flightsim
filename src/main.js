import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U } from './glsl.js';
import { Terrain } from './terrain.js';
import { Sky } from './sky.js';
import { Post } from './post.js';
import { Weather, PRESETS } from './weather.js';
import { Aircraft } from './fdm/aircraft.js';
import { Assist } from './fdm/assist.js';
import { atmosphere, KT, FT } from './fdm/atmosphere.js';
import { Mustang } from './mustang.js';
import { Cockpit } from './cockpit.js';
import { Scenery } from './scenery.js';
import { Input, WIZARD } from './input.js';
import { Sound } from './audio.js';
import { UI, $ } from './ui.js';
import { AIRPORTS, airportsNear } from './airports.js';
import { toLonLat, convergence } from './geo.js';

const QUAL = [{ lod: 1.25, maxZ: 15, trees: 900, cloud: 0.3, cap: 1.2e6 }, { lod: 1.55, maxZ: 16, trees: 1500, cloud: 0.38, cap: 2.1e6 }, { lod: 1.9, maxZ: 16, trees: 2100, cloud: 0.45, cap: 3.7e6 }];
const store = { ap: 'LEBL', mode: 'rw', wx: 'cumuls', hour: 10.5, assist: '1', inv: '0', fuel: '0.5', q: '1', vol: 0.7, ...JSON.parse(localStorage.getItem('mustang.cfg') || '{}') };
const save = () => localStorage.setItem('mustang.cfg', JSON.stringify(store));
const canvas = $('gl'), ui = new UI(), cl = (v, a, b) => Math.min(b, Math.max(a, v));
let manifest;
try {
  manifest = await (await fetch('/tiles/manifest.json')).json();
  if (!manifest.dem11.length || !manifest.img12.length) throw new Error('Falten les dades del terreny. Executa «npm run data» i torna a carregar la pàgina.');
} catch (e) { $('loadtxt').textContent = e.message.startsWith('Falten') ? e.message : 'No es pot llegir el servidor local. Engega’l amb «npm start».'; throw e; }

// llenç opac: a 5K, barrejar-lo amb el fons costaria uns mil·lisegons per fotograma
const r = new THREE.WebGLRenderer({ canvas, context: canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }) }); r.autoClear = true; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
let Q = QUAL[+store.q];
const world = new THREE.Scene(), plane = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 1, 6e5), pcam = new THREE.PerspectiveCamera(60, 1, 0.03, 4000), frustum = new THREE.Frustum(), M4 = new THREE.Matrix4();
const wx = new Weather(), ac = new Aircraft(), terrain = new Terrain(world, r, manifest, Q), sky = new Sky(r, world, wx), post = new Post(r), scenery = new Scenery(world, terrain), snd = new Sound(), assist = new Assist();
post.out.u.tN.value = U.uNoise.value;
const model = new Mustang(), cockpit = new Cockpit(model.root); plane.add(model.root);
mergeStatic(cockpit.panel, new Set([...Object.values(cockpit.h), cockpit.ball])); mergeStatic(cockpit.g, null, true); mergeStatic(model.root, null, true);
const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -6.6, right: 6.6, top: 6.6, bottom: -6.6, near: 1, far: 40 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; plane.add(sun, sun.target);
// silueta de l'avió vista des del sol, per projectar l'ombra al terreny
const shRT = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false }), shCam = new THREE.OrthographicCamera(-8, 8, 8, -8, 0, 600), white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }); U.uShTex.value = shRT.texture;

const sim = { ac, wx, terrain, assist, paused: true, started: false, view: 0, rate: 1, dest: null, fps: 60, scale: innerWidth * innerHeight * devicePixelRatio ** 2 > 8e6 ? 0.7 : 1, showFps: false, headingTrue: 0, hour: store.hour, day: Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 864e5) }; globalThis.sim = sim;
const camPos = [0, 0, 0], camQ = new THREE.Quaternion(), acQ = new THREE.Quaternion(), lagQ = new THREE.Quaternion(), head = { x: 0, y: 0, g: 0 }; let fly = null;
const env = { wind: wx.wind, gustRate: wx.gustRate, cloud: 0, wet: 0, air: (p, o) => wx.airAt(p, o), ground: (x, z) => terrain.height(x, z), normal: (x, z) => { const e = 4, a = terrain.height(x + e, z) - terrain.height(x - e, z), b = terrain.height(x, z + e) - terrain.height(x, z - e), l = Math.hypot(a, 2 * e, b); return [-a / l, 2 * e / l, -b / l]; }, surface: (x, z) => { for (const a of near) for (const q of a.runways) { const dx = x - q.ax, dz = z - q.az, t = dx * q.ux + dz * q.uz, s = Math.abs(dx * -q.uz + dz * q.ux); if (t > -60 && t < q.len + 60) { if (s < q.width / 2 + 4) return 'runway'; if (s < 400) return 'grass'; } } return terrain.height(x, z) <= 0.02 ? 'water' : 'grass'; } };
let near = [];

function mergeStatic(parent, skip, shallow) {
  parent.updateMatrixWorld(true); const inv = parent.matrixWorld.clone().invert(), by = new Map(), rm = []; const walk = o => { for (const c of o.children) { if (skip?.has(c)) continue; if (c.isMesh) { const m = c.material; if (!m.transparent && !m.isShaderMaterial && !m.isMeshBasicMaterial && !c.children.length) { const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.applyMatrix4(inv.clone().multiply(c.matrixWorld)); if (!by.has(m)) by.set(m, []); by.get(m).push(g); rm.push(c); } } if (!shallow) walk(c); } }; walk(parent); rm.forEach(c => c.parent.remove(c)); for (const [m, l] of by) { const q = new THREE.Mesh(mergeGeometries(l), m); q.castShadow = q.receiveShadow = true; parent.add(q); }
}
function resize() {
  const css = Math.min(devicePixelRatio, Math.sqrt(Q.cap / (innerWidth * innerHeight))) * sim.scale, w = Math.max(320, Math.round(innerWidth * css)), h = Math.max(200, Math.round(innerHeight * css)); r.setSize(w, h, false); post.size(w, h); sim.cw = Math.round(w * Q.cloud); sim.ch = Math.round(h * Q.cloud); sky.size(sim.cw, sim.ch); cam.aspect = pcam.aspect = innerWidth / innerHeight; post.out.u.uAsp.value = cam.aspect; sim.px = h / 1000;
}
addEventListener('resize', resize); resize();

// ---------- sortida ----------
function runwayFor(a) { let best = null, bs = -1e9; for (const q of a.runways) for (const d of [1, -1]) { const h = q.heading + (d < 0 ? Math.PI : 0), s = q.len / 1000 + Math.cos(h - wx.now.dir * Math.PI / 180) * wx.now.kt * 0.25; if (s > bs) { bs = s; best = { q, d, h, x: d > 0 ? q.ax : q.bx, z: d > 0 ? q.az : q.bz, y: d > 0 ? q.ea : q.eb, ux: q.ux * d, uz: q.uz * d, n: d > 0 ? q.n1 : q.n2 }; } } return best; }
async function start() {
  const a = AIRPORTS.find(q => q.id === store.ap), mode = store.mode; sim.hour = +store.hour; wx.set(store.wx, true); const w = runwayFor(a); near = airportsNear(w.x, w.z, 3000);
  const c = ac.ctl; Object.assign(c, { pitch: 0, roll: 0, yaw: 0, throttle: 0, prop: 1, mixture: 0.7, mags: 3, boostPump: true, starter: false, primer: false, carbHeat: false, tank: 0, gear: 1, flaps: 0, trimP: 0, trimR: 0, trimY: 0, canopy: 0, park: false }); const fu = +store.fuel; ac.fuel = [92 * fu, 92 * fu, fu === 1 ? 85 : 20 * fu * 2]; const oat = 15 + wx.now.dT;
  if (mode === 'rw' || mode === 'cold') { ac.place(w.x + w.ux * 45, w.y + 1.8, w.z + w.uz * 45, w.h, 0.2, 0, mode === 'rw', oat); c.park = true; if (mode === 'cold') { c.mags = 0; c.boostPump = false; c.canopy = 1; } }
  else if (mode === 'air') { ac.place(w.x - w.ux * 6000, 3500 * FT + a.elev, w.z - w.uz * 6000, w.h, 0.02, 130, true, oat); c.throttle = 0.55; c.prop = 0.6; c.gear = 0; }
  else { const d = 7400; ac.place(w.x - w.ux * d, w.y + d * 0.0524 + 15, w.z - w.uz * d, w.h, -0.02, 66, true, oat); c.throttle = 0.36; c.prop = 0.85; c.flaps = 0.6; ac.surf.flap = 0.6; }
  ac.surf.gear = c.gear; ac.surf.elev = ac.surf.ail = ac.surf.rud = 0; ac.agl = 2; gh = null; assist.reset(); assist.ap = null; assist.on = store.assist === '1'; input.invert = store.inv === '1'; snd.vol = +store.vol; ui.trail = []; sim.rate = 1; sim.view = 0; wx.cloud = 0; lagQ.set(...ac.q); input.look.x = input.look.y = 0; input.look.zoom = 1; sim.runway = w; sim.airport = a; assist.hdg0 = null;
  Object.assign(camPos, ac.pos); await loadTerrain(); if (!sim.warm) { sim.warm = true; for (const k of [1, 4, 0]) { sim.view = k; render(1 / 60); } } if (mode === 'rw' || mode === 'cold') ac.pos[1] = terrain.height(ac.pos[0], ac.pos[2]) + 1.75; sim.sky0 = true;
}
function loadTerrain() {
  $('load').classList.remove('off'); terrain.booting = true; let peak = 1, idle = 0, t0 = performance.now(); return new Promise(done => { const tick = () => { setCam(0.016); terrain.update(camPos, frustum, 0.016); const w = terrain.want + terrain.ready.length + terrain.busy; peak = Math.max(peak, w); $('bar').style.width = `${(1 - w / peak) * 100}%`; idle = w ? 0 : idle + 1; if (idle > 6 || performance.now() - t0 > 25000) { terrain.booting = false; $('load').classList.add('off'); done(); } else setTimeout(tick, 16); }; tick(); });
}

// ---------- càmera ----------
const VIEWS = ['Cabina', 'Persecució', 'Lliure', 'Passada', 'Ala']; const v = new THREE.Vector3(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler();
function setCam(dt) {
  acQ.set(...ac.q); const L = input.look, pl = input.padLook, k = Math.min(1, dt * 7); let inside = sim.view === 0;
  if (pl && L.held > 0 && (pl[0] || pl[1])) { if (inside) { L.x += (-pl[0] * 2.4 - L.x) * k; L.y += (-pl[1] * 0.9 - L.y) * k; } else { L.x -= pl[0] * dt * 2.2; L.y = cl(L.y - pl[1] * dt * 1.6, -1.35, 1.5); } } else if (!L.held && sim.view !== 2 && !(sim.paused && !sim.started)) { L.x *= 1 - k * 0.6; L.y *= 1 - k * 0.6; }
  if (inside) {
    L.x = cl(L.x, -2.7, 2.7); head.g += ((cl(ac.g, -3, 9) - 1) * 0.008 - head.g) * Math.min(1, dt * 5); const vib = (ac.eng.running ? 0.0007 : 0) + ac.stall * 0.006 + (ac.onGround ? Math.min(0.003, ac.tas * 0.00006) : 0); v.set(-L.x * 0.05 + (Math.random() - 0.5) * vib, 0.862 - head.g + (Math.random() - 0.5) * vib, 0.36 + Math.abs(L.x) * 0.02).applyQuaternion(acQ); camPos[0] = ac.pos[0] + v.x; camPos[1] = ac.pos[1] + v.y; camPos[2] = ac.pos[2] + v.z; e1.set(L.y - 0.085, L.x, 0, 'YXZ'); camQ.copy(acQ).multiply(q1.setFromEuler(e1));
  } else if (sim.view === 3) {
    if (!fly || Math.hypot(fly[0] - ac.pos[0], fly[2] - ac.pos[2]) > 520) { const s = Math.max(40, ac.tas); fly = [ac.pos[0] + ac.vel[0] / s * 330 + ac.vel[2] / s * 24, 0, ac.pos[2] + ac.vel[2] / s * 330 - ac.vel[0] / s * 24]; fly[1] = Math.max(terrain.height(fly[0], fly[2]) + 2.2, ac.pos[1] + ac.vel[1] / s * 330 - 9); } Object.assign(camPos, fly); M4.lookAt(v.set(0, 0, 0), new THREE.Vector3(ac.pos[0] - fly[0], ac.pos[1] - fly[1], ac.pos[2] - fly[2]), THREE.Object3D.DEFAULT_UP); camQ.setFromRotationMatrix(M4);
  } else if (sim.view === 4) { v.set(5.0, 0.75, 1.9).applyQuaternion(acQ); for (let i = 0; i < 3; i++) camPos[i] = ac.pos[i] + v.getComponent(i); camQ.copy(acQ).multiply(q1.setFromEuler(e1.set(-0.03 + L.y, 0.62 + L.x, 0, 'YXZ'))); }
  else {
    const free = sim.view === 2; if (free) lagQ.setFromEuler(e1.set(0, -ac.heading, 0, 'YXZ')); else lagQ.slerp(q1.setFromEuler(e1.set(0, -ac.heading, 0, 'YXZ')), 1 - Math.exp(-dt * 4)); sim.cp = (sim.cp || 0) + ((free ? 0 : ac.pitch * 0.8) - (sim.cp || 0)) * Math.min(1, dt * 4); const d = 13 * L.zoom; q1.setFromEuler(e1.set(cl(-0.1 + L.y + (sim.cp || 0) * Math.cos(L.x), -1.5, 1.5), L.x + (free ? 0.6 : 0), 0, 'YXZ')); camQ.copy(lagQ).multiply(q1); v.set(0, free ? 0.4 : 1.1, d).applyQuaternion(camQ); for (let i = 0; i < 3; i++) camPos[i] = ac.pos[i] + v.getComponent(i); camPos[1] = Math.max(camPos[1], terrain.height(camPos[0], camPos[2]) + 1.1);
  }
  cam.quaternion.copy(camQ); const agl = camPos[1] - terrain.height(camPos[0], camPos[2]); cam.near = cl(agl * 0.35, 0.7, 25); cam.fov = pcam.fov = inside ? 66 * cl(L.zoom, 0.35, 1.35) : sim.view === 3 ? cl(3400 / Math.max(45, Math.hypot(ac.pos[0] - camPos[0], ac.pos[1] - camPos[1], ac.pos[2] - camPos[2])), 6, 60) : 52; pcam.near = inside ? 0.03 : 0.4; pcam.quaternion.copy(camQ);
  for (const c of [cam, pcam]) { c.updateProjectionMatrix(); c.updateMatrixWorld(); } frustum.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
}

// ---------- ordres ----------
const c = ac.ctl;
function act(code, e) {
  if (code === 'padOn') { ui.msg('Comandament connectat', 3); return padStatus(); } if (code === 'padOff') return padStatus();
  if (code === 'Escape' || code === 'KeyP' || code === 'pad:menu') { if (input.capture) return input.capture.cancel(); if (sim.started) sim.paused ? resume() : pause(); return; }
  if (sim.paused) { if (code === 'pad:A') { if (sim.started && !ac.crashed) resume(); else $('fly').click(); } return; } if (ac.crashed) { if (['Enter', 'Space', 'pad:A'].includes(code)) start(); return; }
  switch (code) {
    case 'KeyG': case 'pad:X': if (ac.onGround && c.gear) return ui.msg('El tren està bloquejat a terra'); c.gear = c.gear ? 0 : 1; ui.msg(c.gear ? 'Tren avall' : 'Tren amunt', 2); break;
    case 'KeyF': case 'pad:down': c.flaps = Math.min(1, Math.round(c.flaps * 5 + 1) / 5); ui.msg(`Flaps ${Math.round(c.flaps * 50)}°`, 1.5); break; case 'KeyR': case 'pad:up': c.flaps = Math.max(0, Math.round(c.flaps * 5 - 1) / 5); ui.msg(`Flaps ${Math.round(c.flaps * 50)}°`, 1.5); break;
    case 'KeyB': if (e.shiftKey) c.park = !c.park; else c.park = false; break; case 'pad:A': c.park = false; break;
    case 'KeyC': case 'pad:Y': sim.view = (sim.view + 1) % 5; fly = null; input.look.x = input.look.y = 0; input.look.zoom = 1; ui.msg(VIEWS[sim.view], 1.2); break;
    case 'KeyT': case 'pad:B': if (assist.ap) { assist.ap = null; assist.reset(); ui.msg('Pilot automàtic desconnectat', 2); } else if (!ac.onGround && ac.agl > 80) { assist.engage(ac); assist.ap.dest = sim.dest; ui.msg('Pilot automàtic: altitud i ' + (sim.dest ? `rumb a ${sim.dest.name}` : 'rumb'), 2.5); } break;
    case 'KeyI': case 'pad:L3': ignition(); break; case 'KeyK': c.carbHeat = !c.carbHeat; ui.msg(c.carbHeat ? 'Aire calent al carburador' : 'Aire dinàmic', 2); break; case 'KeyO': c.canopy = c.canopy ? 0 : 1; break;
    case 'Digit1': case 'Digit2': case 'Digit3': c.tank = +code[5] - 1; ui.msg('Dipòsit ' + ['esquerre', 'dret', 'del fuselatge'][c.tank], 2); break;
    case 'KeyM': case 'pad:more': ui.map.hidden = !ui.map.hidden; ui.mapT = 0; break; case 'KeyN': ui.showLabels = !ui.showLabels; break; case 'KeyH': ui.hudMode = (ui.hudMode + 1) % 3; ui.msg(['Dades: automàtiques', 'Dades: sempre', 'Dades: amagades'][ui.hudMode], 1.5); break; case 'KeyY': input.mouseFly = !input.mouseFly; ui.msg(input.mouseFly ? 'Pilotatge amb ratolí' : 'Ratolí lliure', 2); break; case 'KeyU': sim.showFps = !sim.showFps; break;
    case 'Period': sim.rate = Math.min(8, sim.rate * 2); break; case 'Comma': sim.rate = Math.max(1, sim.rate / 2); break; case 'pad:R3': input.look.x = input.look.y = 0; input.look.zoom = 1; break;
  } snd.on && snd.click();
}
let ign = null;
function ignition() { if (ac.eng.running) { c.mixture = 0; ui.msg('Mescla tallada: motor parat', 2); return; } if (ac.eng.health <= 0) return ui.msg('El motor està avariat'); ign = { t: 0 }; ui.msg('Bateria, bomba, encebador…', 2); }
function stepIgnition(dt) { if (!ign) return; ign.t += dt; c.mags = 3; c.boostPump = true; c.mixture = 0.7; c.primer = ign.t < 1.6; c.starter = ign.t > 1.6 && ign.t < 9 && !ac.eng.running; if (ign.t < 9) c.throttle = Math.max(c.throttle, 0.05); if (ac.eng.running || ign.t > 9) { c.starter = c.primer = false; if (ac.eng.running) ui.msg('Motor en marxa', 2); ign = null; } }
const input = new Input(canvas, act); ui.onDest = a => { sim.dest = a; if (assist.ap) { assist.ap.dest = a; if (!a) assist.ap.hdg = ac.heading; } ui.mapT = 0; };
function autoTank() { if (ac.fuel[c.tank] < 0.6) { const i = ac.fuel.indexOf(Math.max(...ac.fuel)); if (ac.fuel[i] > 1) { c.tank = i; ui.msg('Canvi automàtic de dipòsit: ' + ['esquerre', 'dret', 'fuselatge'][i], 3); } } }
function pause() { sim.paused = true; $('menu').hidden = false; $('resume').hidden = !!ac.crashed; $('labels').style.visibility = 'hidden'; $('hud').hidden = true; }
function resume() { sim.paused = false; $('menu').hidden = true; $('labels').style.visibility = ''; canvas.focus(); snd.start(); document.activeElement?.blur(); }

// ---------- menú ----------
$('ap').innerHTML = AIRPORTS.map(a => `<option value="${a.id}">${a.name}</option>`).join(''); const DESC = k => wx.key === k && wx.status ? wx.status : PRESETS[k].desc;
$('wx').innerHTML = Object.entries(PRESETS).map(([k, p]) => `<button type="button" data-k="${k}">${p.name}</button>`).join('');
const sync = () => { for (const k of ['ap', 'mode', 'assist', 'inv', 'fuel', 'q', 'vol', 'hour']) $(k).value = store[k]; const h = +store.hour % 24; $('hourv').textContent = `${Math.floor(h)}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}`; $('wx').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === store.wx)); $('wxd').textContent = DESC(store.wx); };
for (const k of ['ap', 'mode', 'assist', 'inv', 'fuel', 'q', 'vol', 'hour']) $(k).addEventListener('input', () => { store[k] = $(k).value; save(); sync(); if (k === 'hour') sim.hour = +store.hour; if (k === 'vol') snd.vol = +store.vol; if (k === 'assist') { assist.on = store.assist === '1'; assist.reset(); } if (k === 'inv') input.invert = store.inv === '1'; if (k === 'q') { Q = QUAL[+store.q]; terrain.K = Q.lod; terrain.maxZ = Q.maxZ; terrain.mTree.uniforms.uFar.value = terrain.mHouse.uniforms.uFar.value = Q.trees; sim.scale = 1; resize(); } });
$('wx').addEventListener('click', e => { const k = e.target.dataset.k; if (!k) return; store.wx = k; save(); wx.set(k, !sim.started || sim.paused); sync(); setTimeout(sync, 2500); });
$('fly').addEventListener('click', async () => { snd.start(); $('fly').disabled = true; $('menu').hidden = true; await start(); $('fly').disabled = false; sim.started = true; sim.view = 0; input.look.x = input.look.y = 0; input.look.zoom = 1; resume(); ui.msg(store.mode === 'cold' ? (input.pad ? 'Prem la palanca esquerra per engegar el motor' : 'Prem I per engegar el motor') : store.mode === 'rw' ? `${sim.airport.name}, pista ${sim.runway.n}. ${input.pad ? 'A deixa anar el fre, R2 dona gas.' : 'B deixa anar el fre, W dona gas.'}` : sim.airport.name, 7); });
$('resume').addEventListener('click', resume);
function padStatus() { const p = input.current(); let t = 'Cap comandament detectat. Aparella el Nimbus+ per Bluetooth i prem-ne un botó.'; if (p) { const n = /nimbus|steelseries/i.test(p.id) ? 'SteelSeries Nimbus+' : p.id.split('(')[0].trim(); t = input.mapFor(p) ? `${n} a punt${input.custom ? ' (calibrat)' : ''}.` : `${n} connectat, però cal calibrar-lo abans de volar.`; } $('padst').textContent = t; $('calreset').hidden = !input.custom || !p; }
$('cal').addEventListener('click', () => { if (!input.current()) return padStatus(); $('wiz').hidden = false; input.startWizard(i => { $('wizt').textContent = WIZARD[i][1]; $('wizn').textContent = `Pas ${i + 1} de ${WIZARD.length}. Deixa-ho anar tot entre passos.`; }, () => { $('wiz').hidden = true; padStatus(); }); }); $('wizs').addEventListener('click', () => input.capture?.skip()); $('wizc').addEventListener('click', () => input.capture?.cancel()); $('calreset').addEventListener('click', () => { input.forget(); padStatus(); });
sync(); padStatus();

// ---------- bucle ----------
let last = performance.now(), dtS = 1 / 60, acc = 0, slow = 0, tStat = 0, frames = 0, crashT = 0, ambL = new THREE.Color(), prevCam = [0, 0, 0], camV = [0, 0, 0]; const gl = r.getContext(), tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let query = null, gpuMs = 0; sim.gpu = () => gpuMs;
let gx = 0, gz = 0, gh = null; // quan una rajola més fina en substitueix una altra, l'avió a terra puja o baixa amb el terreny
function simulate(dt) {
  if (gh !== null && ac.agl < 6 && !ac.crashed) { const d = terrain.height(gx, gz) - gh; if (Math.abs(d) > 0.004 && Math.abs(d) < 30) ac.pos[1] += d; }
  near = airportsNear(ac.pos[0], ac.pos[2], 3000); const s = 160, x = ac.pos[0], z = ac.pos[2], slope = [(terrain.height(x + s, z) - terrain.height(x - s, z)) / (2 * s), (terrain.height(x, z + s) - terrain.height(x, z - s)) / (2 * s)]; wx.update(dt, ac.pos, Math.max(1, ac.agl), slope, cl(U.uSun.value.y * 2, 0, 1)); env.cloud = wx.cloud; env.wet = wx.wet; wx.airTemp = ac.air.T - 273.15;
  stepIgnition(dt); autoTank(); const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; for (let i = 0; i < n; i++) { assist.update(h, ac, input); ac.step(h, env); if (ac.crashed) break; } gx = ac.pos[0]; gz = ac.pos[2]; gh = terrain.height(gx, gz); sim.hour = (sim.hour + dt / 3600) % 24; if (ac.crashed && !crashT) { crashT = 1; snd.thump(1.2, 60); ui.msg(`${ac.crashed}. ${input.pad ? 'A' : 'Retorn'} per tornar a començar.`, 0); sim.view = 1; } else if (!ac.crashed && crashT) { crashT = 0; ui.msg('', 0.01); }
}
sim.step = (dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) simulate(dt); };
function frame(now) {
  requestAnimationFrame(frame); let dt = Math.min(0.05, (now - last) / 1000); last = now; if (dt <= 0) return; dtS += (dt - dtS) * 0.2; const real = dt; dt = Math.abs(dt - dtS) < 0.004 ? dtS : dt;
  if (input.capture) input.capture.tick(); input.poll(real, ac); if (!sim.paused && !terrain.booting) simulate(dt * sim.rate); else { env.cloud = wx.cloud; if (!sim.started) { wx.now.dir += 0; } }
  render(real); stats(real);
}
function render(dt) {
  r.info.reset(); const inside = sim.view === 0 && !(sim.paused && !sim.started); if (sim.paused && !sim.started) { sim.view = 2; input.look.x += dt * 0.06; input.look.y = -0.02; input.look.zoom = 1.05; } setCam(dt); for (let i = 0; i < 3; i++) { camV[i] += ((camPos[i] - prevCam[i]) / dt - camV[i]) * 0.5; prevCam[i] = camPos[i]; } const [lon, lat] = toLonLat(ac.pos[0], ac.pos[2]); sim.headingTrue = ((ac.heading * 180 / Math.PI + convergence(lon)) % 360 + 360) % 360;
  U.uTime.value += sim.paused && sim.started ? 0 : dt * Math.min(2, sim.rate); U.uOrg.value.set(camPos[0], camPos[2], camPos[0], camPos[2]); U.uCOff.value.set(wx.off[0], wx.off[1]); const mw = wx.meanWind || [0, 0]; U.uWind.value.set(-Math.sin(wx.now.dir * Math.PI / 180) * wx.now.kt * KT, 0, Math.cos(wx.now.dir * Math.PI / 180) * wx.now.kt * KT); U.uWet.value = wx.wet; U.uFlash.value = wx.lightning > 0 ? wx.lightning * (0.5 + 0.5 * Math.sin(now10())) : 0; if (wx.strike) { snd.thunder(wx.strike.d); wx.strike = null; }
  sky.update(sim.hour, sim.day, [lon, lat], Math.max(1, camPos[1]), wx.now); if (sim.sky0) { for (let i = 0; i < 80; i++) sky.update(sim.hour, sim.day, [lon, lat], Math.max(1, camPos[1]), wx.now); } terrain.update(camPos, frustum, dt); scenery.update(camPos, wx, camV, dt, U.uAmb.value, sim.px);
  // avió: posició relativa a la càmera, sol atenuat pels núvols
  const root = model.root; root.position.set(ac.pos[0] - camPos[0], ac.pos[1] - camPos[1], ac.pos[2] - camPos[2]); root.quaternion.copy(acQ); const cs = ac.pos[1] < wx.now.top ? 1 - 0.82 * THREE.MathUtils.smoothstep(wx.coverAt(ac.pos[0] + U.uSun.value.x / Math.max(0.12, U.uSun.value.y) * Math.max(0, wx.now.base - ac.pos[1]), ac.pos[2] + U.uSun.value.z / Math.max(0.12, U.uSun.value.y) * Math.max(0, wx.now.base - ac.pos[1])), 0.04, 0.4) : 1; sim.shade = (sim.shade ?? cs) + (cs - (sim.shade ?? cs)) * Math.min(1, dt * 3);
  sun.color.copy(U.uSunCol.value); sun.intensity = Math.PI * sim.shade * cl(U.uSun.value.y * 20 + 0.6, 0, 1); sun.position.copy(root.position).addScaledVector(U.uSun.value, 20); sun.target.position.copy(root.position); ambL.copy(U.uAmb.value).multiplyScalar(1.1); const amb = new THREE.Color().copy(U.uSunCol.value).multiplyScalar(0.10 * sim.shade * Math.max(0, U.uSun.value.y)).add(U.uAmb.value).multiplyScalar(0.9);
  if (!(sim.paused && sim.started)) { model.update(ac, dt, amb, inside); } cockpit.update(ac, wx, dt, sim.hour, amb, U.uNight.value, inside, (sim.headingTrue + 360) % 360 * Math.PI / 180, acQ); sky.env(plane, sim.sky0, now10() / 100); plane.environmentIntensity = 1; sim.sky0 = false;
  U.uShOn.value = ac.agl < 160 && U.uSun.value.y > 0.03 && sim.shade > 0.3 ? 1 : 0; if (U.uShOn.value) { shCam.position.copy(root.position).addScaledVector(U.uSun.value, 40); shCam.up.set(0, 0, 1); shCam.lookAt(root.position); shCam.updateMatrixWorld(); U.uShMat.value.multiplyMatrices(shCam.projectionMatrix, shCam.matrixWorldInverse); const d = model.disc.visible; model.disc.visible = false; model.glass.visible = false; plane.overrideMaterial = white; const en = plane.environment; r.shadowMap.autoUpdate = false; r.setRenderTarget(shRT); r.setClearColor(0, 0); r.clear(); r.render(plane, shCam); plane.overrideMaterial = null; plane.environment = en; r.shadowMap.autoUpdate = true; model.disc.visible = d; model.glass.visible = true; }
  if (tq && !query && frames % 6 === 0) { query = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, query); query.open = true; }
  r.setClearColor(0, 1); sky.inv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); r.setRenderTarget(post.world); r.render(world, cam); const ct = sky.clouds(cam, post.world.depthTexture, camPos); r.setClearColor(0, 0); r.setRenderTarget(post.plane); r.clear(); r.render(plane, pcam);
  const o = post.out.u; o.uExp.value += ((sky.exposure || 1) - o.uExp.value) * (sim.first ? Math.min(1, dt * 2) : 1); sim.first = true; o.uTime.value = U.uTime.value % 1000; o.uIn.value = inside ? 1 : 0; o.uRain.value = wx.rainHere || 0; o.uSpeed.value = cl(ac.tas / 90, 0.15, 1.4); const gt = ac.g > 5.2 ? cl((ac.g - 5.2) / 4, 0, 1) : ac.g < -1.8 ? -cl((-1.8 - ac.g) / 2, 0, 1) : 0; sim.gv = (sim.gv || 0) + (gt - (sim.gv || 0)) * Math.min(1, dt * (gt ? 0.35 : 0.8)); o.uG.value = inside ? sim.gv : 0; o.uFl.value = U.uFlash.value * 0.5; post.finish(ct, sim.cw, sim.ch);
  if (query?.open) { gl.endQuery(tq.TIME_ELAPSED_EXT); query.open = false; } else if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(tq.GPU_DISJOINT_EXT)) { const m = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; gpuMs = gpuMs ? gpuMs * 0.8 + m * 0.2 : m; } gl.deleteQuery(query); query = null; }
  snd.update(ac, wx, inside, sim.paused, Math.hypot(ac.pos[0] - camPos[0], ac.pos[1] - camPos[1], ac.pos[2] - camPos[2])); ui.hud(dt, ac, wx, sim); ui.place(cam, camPos, sim); ui.drawMap(dt, ac, sim); frames++;
}
const now10 = () => performance.now() / 10;
// Resolució adaptativa: baixa si el fotograma s'allarga, puja només si la GPU va sobrada.
let late = 0, ceil = 1, ceilT = 0;
function stats(dt) {
  acc += dt; tStat++; if (dt > 0.0225) late++; if (acc < 1) return;
  sim.fps = tStat / acc; const lf = late / tStat; acc = 0; tStat = 0; late = 0; if (document.hidden || terrain.booting) return;
  if (ceilT > 0 && --ceilT === 0) ceil = Math.min(1, ceil * 1.12); // al cap d'una estona torna a provar més resolució
  // fotogrames tard: inclou el cost de compondre la pantalla, que el temporitzador de la GPU no veu
  const over = gpuMs > 13.5 || lf > 0.1, under = (!gpuMs || gpuMs < 9.5) && lf < 0.03; slow = over ? Math.max(1, slow + 1) : under ? Math.min(-1, slow - 1) : 0;
  if (slow >= 2 && sim.scale > 0.5) { sim.scale = Math.max(0.5, sim.scale * 0.88); ceil = sim.scale; ceilT = 45; slow = 0; resize(); } else if (slow <= -6 && sim.scale < ceil - 0.01) { sim.scale = Math.min(ceil, sim.scale * 1.12); slow = 0; resize(); }
}
await start(); sim.paused = true; $('menu').hidden = false; requestAnimationFrame(frame); sim.render = render; sim.post = post; sim.r = r; sim.world = world; sim.scenery = scenery; sim.start = start; sim.store = store; sim.input = input; sim.resume = resume; sim.sky = sky; sim.U = U; sim.model = model; sim.cockpit = cockpit; sim.act = act;
