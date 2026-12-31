import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U } from './glsl.js';
import { Terrain } from './terrain.js';
import { Sky } from './sky.js';
import { Post } from './post.js';
import { Weather, PRESETS } from './weather.js';
import { Aircraft } from './fdm/aircraft.js';
import { Tomcat } from './fdm/tomcat.js';
import { Assist, JetAssist } from './fdm/assist.js';
import { atmosphere, KT, FT, MPH } from './fdm/atmosphere.js';
import { Mustang } from './mustang.js';
import { Cockpit } from './cockpit.js';
import { TomcatModel } from './tomcat.js';
import { TomcatCockpit } from './tomcatcockpit.js';
import { Spitfire } from './fdm/spitfire.js';
import { SpitfireModel } from './spitfire.js';
import { SpitfireCockpit } from './spitfirecockpit.js';
import { SuperHornet, FULL18 } from './fdm/hornet.js';
import { HornetModel } from './hornet.js';
import { HornetCockpit } from './hornetcockpit.js';
import { Car, IMPREZA, CELICA, MINI, MGB } from './fdm/car.js';
import { DeltaModel } from './delta.js';
import { rearView } from './carkit.js';
import { WorldShadow } from './shadow.js';
import { litDepth } from './scenery.js';
import { DeltaCockpit } from './deltacockpit.js';
import { ImprezaModel } from './impreza.js';
import { ImprezaCockpit } from './imprezacockpit.js';
import { CelicaModel } from './celica.js';
import { CelicaCockpit } from './celicacockpit.js';
import { MiniModel } from './mini.js';
import { MiniCockpit } from './minicockpit.js';
import { MgbModel } from './mgb.js';
import { MgbCockpit } from './mgbcockpit.js';
import { Stage } from './stage.js';
import { Rally } from './rally.js';
import { STAGES } from './stages.js';
import { Scenery } from './scenery.js';
import { Carrier } from './fdm/carrier.js';
import { CarrierModel } from './carrier.js';
import { Input, WIZARD } from './input.js';
import { Sound } from './audio.js';
import { UI, $ } from './ui.js';
import { TOUCH, APP } from './device.js';
import { Touch } from './touch.js';
import { AIRPORTS, airportsNear } from './airports.js';
import { toLonLat, toWorld, convergence } from './geo.js';

const QUAL = [{ lod: 1.25, maxZ: 15, trees: 900, cloud: 0.3, cap: 1.2e6, sh: 1024, fx: 0 }, { lod: 1.55, maxZ: 16, trees: 1500, cloud: 0.38, cap: 2.1e6, sh: 2048, fx: 2 }, { lod: 1.9, maxZ: 16, trees: 2100, cloud: 0.45, cap: 3.7e6, sh: 2048, fx: 2 }];
if (TOUCH) [0.95e6, 1.6e6, 2.6e6].forEach((cap, i) => { QUAL[i].cap = cap; QUAL[i].sh = [1024, 1536, 2048][i]; }); // iPad: menys píxels i ombres més petites, per anar fluid i no escalfar-lo
const store = { plane: 'p51', ap: 'LEBL', mode: 'rw', wx: 'cumuls', hour: 10.5, assist: '1', inv: '0', cmode: 'full', tram: 'riudecanyes', box: '1', fuel: '0.5', q: '1', vol: 0.7, ...JSON.parse(localStorage.getItem('mustang.cfg') || '{}') };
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
const wx = new Weather(), terrain = new Terrain(world, r, manifest, Q), sky = new Sky(r, world, wx), post = new Post(r), scenery = new Scenery(world, terrain), snd = new Sound(); let ac, model, cockpit, assist, c;
post.out.u.tN.value = U.uNoise.value;
// Cada avió es construeix el primer cop que es tria i després es conserva.
// fuel: càrrega segons el nivell triat · air, fin: velocitats de sortida (m/s) · fl: posicions de flaps
const prep = (model, Cab) => { const cockpit = new Cab(model.root); mergeStatic(cockpit.panel, cockpit.movers); mergeStatic(cockpit.g, null, true); for (const c of cockpit.sides || []) mergeStatic(c); for (const c of cockpit.fuse || []) mergeStatic(c, cockpit.movers); for (const g of model.groups) mergeStatic(g, null, true); return { model, cockpit }; };
const NOAP = { update() { }, reset() { }, ap: null };
const HANGAR = {
  p51: { name: 'P-51D Mustang', long: 'P-51D', title: 'Mustang', fuel: f => [92 * f, 92 * f, f === 1 ? 85 : 40 * f], air: 130, fin: { v: 66, pitch: -0.02, vs: 0, thr: 0.36, fl: 0.6 }, fl: 5, flT: v => `Flaps ${Math.round(v * 50)}°`, tanks: ['esquerre', 'dret', 'del fuselatge'], build() { const model = new Mustang(), cockpit = new Cockpit(model.root); mergeStatic(cockpit.panel, new Set([...Object.values(cockpit.h), cockpit.ball])); mergeStatic(cockpit.g, null, true); mergeStatic(model.root, null, true); return { ac: new Aircraft(), assist: new Assist(), model, cockpit }; } },
  spit: { name: 'Spitfire Mk IX', long: 'Spitfire IX', title: 'Spitfire', fuel: f => [57.6 * Math.min(1, f * 1.4), 44.4 * Math.min(1, f * 1.2), 0], air: 115, fin: { v: 56, pitch: -0.03, vs: -2.5, thr: 0.34, fl: 1 }, fl: 1, flMax: 160 * MPH, flT: v => v ? 'Flaps avall (85°)' : 'Flaps amunt', build: () => ({ ac: new Spitfire(), assist: new Assist(), ...prep(new SpitfireModel(), SpitfireCockpit) }) },
  f18: { name: 'F/A-18F Super Hornet', long: 'F/A-18F', title: 'Super Hornet', fuel: f => [FULL18 / 2 * f, FULL18 / 2 * f], air: 175, fin: { v: 70, pitch: 0.12, vs: -3.6, thr: 0.42, fl: 1 }, fl: 2, flMax: 250 * KT, gearMax: 250, flT: v => ['Flaps AUTO', 'Flaps HALF (30°)', 'Flaps FULL (40°)'][Math.round(v * 2)], aoa: '8,1° d’angle d’atac', build: () => ({ ac: new SuperHornet(), assist: new JetAssist(), ...prep(new HornetModel(), HornetCockpit) }) },
  f14: { name: 'F-14B Tomcat', long: 'F-14B', title: 'Tomcat', fuel: f => [8100 * f, 8100 * f], air: 175, fin: { v: 70, pitch: 0.12, vs: -3.6, thr: 0.42, fl: 1 }, fl: 2, flMax: 250 * KT, gearMax: 280, flT: v => v ? `Flaps ${Math.round(v * 35)}°, ala a 20°` : 'Flaps amunt', aoa: '15 unitats', build() { const model = new TomcatModel(), cockpit = new TomcatCockpit(model.root); mergeStatic(cockpit.panel, cockpit.movers); mergeStatic(cockpit.g, null, true); for (const c of cockpit.sides) mergeStatic(c); for (const g of model.groups) mergeStatic(g, null, true); return { ac: new Tomcat(), assist: new JetAssist(), model, cockpit }; } },
  ...(manifest.rally?.length ? {
    delta: { name: 'Lancia Delta HF Integrale', long: 'Delta Integrale', title: 'Delta HF', car: true, fuel: () => [55], fl: 1, flT: () => '', build: () => ({ ac: new Car(), assist: NOAP, ...prep(new DeltaModel(), DeltaCockpit) }) },
    impreza: { name: 'Subaru Impreza Grup A', long: 'Impreza', title: 'Impreza', car: true, fuel: () => [55], fl: 1, flT: () => '', build: () => ({ ac: new Car(IMPREZA), assist: NOAP, ...prep(new ImprezaModel(), ImprezaCockpit) }) },
    celica: { name: 'Toyota Celica GT-Four', long: 'Celica GT-Four', title: 'Celica', car: true, fuel: () => [55], fl: 1, flT: () => '', build: () => ({ ac: new Car(CELICA), assist: NOAP, ...prep(new CelicaModel(), CelicaCockpit) }) },
    mini: { name: 'Mini Cooper S de ral·li', long: 'Mini Cooper S', title: 'Mini Cooper', car: true, fuel: () => [36], fl: 1, flT: () => '', build: () => ({ ac: new Car(MINI), assist: NOAP, ...prep(new MiniModel(), MiniCockpit) }) },
    mgb: { name: 'MG MGB Roadster 1969', long: 'MGB Roadster', title: 'MGB', car: true, fuel: () => [45], fl: 1, flT: () => '', build: () => ({ ac: new Car(MGB), assist: NOAP, ...prep(new MgbModel(), MgbCockpit) }) },
  } : {}),
};
if (!HANGAR[store.plane]) store.plane = 'p51'; if (!manifest.rally?.includes(store.tram)) store.tram = manifest.rally?.[0] || 'riudecanyes'; let rally = null; const stages = new Map();
const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -6.6, right: 6.6, top: 6.6, bottom: -6.6, near: 1, far: 40 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; plane.add(sun, sun.target); const flood = new THREE.HemisphereLight(0xffc98a, 0x4a3a28, 0); plane.add(flood); // focus de coberta, de nit
// silueta de l'avió vista des del sol, per projectar l'ombra al terreny
const shRT = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false }), shCam = new THREE.OrthographicCamera(-8, 8, 8, -8, 0, 600), white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }); U.uShTex.value = shRT.texture;

const sim = { wx, terrain, paused: true, started: false, view: 0, rate: 1, dest: null, fps: 60, scale: innerWidth * innerHeight * devicePixelRatio ** 2 > 8e6 ? 0.7 : 1, showFps: false, headingTrue: 0, hour: store.hour, day: Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 864e5) }; globalThis.sim = sim;
function choosePlane(key) {
  const h = HANGAR[key] || HANGAR.p51; if (sim.plane === h) return; const b = h.made ||= h.build(); b.model.root.traverse(o => { const m = o.material; if (m?.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true; }); // vidres: en dues passades, three.js els torna a preparar a cada fotograma
  if (model) plane.remove(model.root); ({ ac, model, cockpit, assist } = b); c = ac.ctl; plane.add(model.root); Object.assign(sim, { plane: h, ac, assist, model, cockpit, warm: false }); fly = null; gh = null; ign = null;
  const V = model.view; shCam.left = shCam.bottom = -V.sil; shCam.right = shCam.top = V.sil; shCam.updateProjectionMatrix(); ui.setPlane(ac.type, ac.jet); if (!!sim.wasCar !== !!h.car) { sim.wasCar = !!h.car; ui.showLabels = !h.car; ui.zoom = h.car ? 12 : 9; $('map').hidden = true; } sim.rally = h.car ? rally : null; $('rally').hidden = true; $('load').querySelector('b').textContent = h.long; document.title = `${h.name} · Catalunya i Balears`;
}
const camPos = [0, 0, 0], camQ = new THREE.Quaternion(), acQ = new THREE.Quaternion(), lagQ = new THREE.Quaternion(), head = { x: 0, y: 0, g: 0 }; let fly = null, gh = null, ign = null;
const wsh = new WorldShadow(r, world, terrain); terrain.onTile = () => { wsh.dirty = true; }; sim.wsh = wsh; wsh.size(Q.sh); post.tier = Q.fx;
const env = { wind: wx.wind, gustRate: wx.gustRate, cloud: 0, wet: 0, air: (p, o) => wx.airAt(p, o), ground: (x, z) => terrain.height(x, z), normal: (x, z) => { const e = 4, a = terrain.height(x + e, z) - terrain.height(x - e, z), b = terrain.height(x, z + e) - terrain.height(x, z - e), l = Math.hypot(a, 2 * e, b); return [-a / l, 2 * e / l, -b / l]; }, surface: (x, z) => { for (const a of near) for (const q of a.runways) { const dx = x - q.ax, dz = z - q.az, t = dx * q.ux + dz * q.uz, s = Math.abs(dx * -q.uz + dz * q.ux); if (t > -60 && t < q.len + 60) { if (s < q.width / 2 + 4) return 'runway'; if (s < 400) return 'grass'; } } return terrain.height(x, z) <= 0.02 ? 'water' : 'grass'; } };
let near = [];
// ---------- portaavions: davant la costa, entre Barcelona i Mallorca ----------
const ship = new Carrier(...toWorld(2.62, 41.02)), shipM = new CarrierModel(world, plane, ship), envS = ship.wrap(env, () => ac), shipD = { id: 'CV', name: 'Portaavions', x: ship.x, z: ship.z, elev: 20, runways: [{ ux: 0, uz: -1 }], ship: true }; sim.ship = ship; ui.addShip(shipD);
const gnd = (x, z) => ship.deck(x, z) ?? terrain.height(x, z), shipNear = () => Math.hypot(ac.pos[0] - ship.x, ac.pos[2] - ship.z);
for (const q of shipM.casters) wsh.add(q, shipM.depth, 1, 2); for (const q of scenery.casters) wsh.add(q, litDepth, 1, 2);
function shipEvents(dt) {
  shipD.x = ship.x; shipD.z = ship.z; const f = ship.dir(-0.157); shipD.runways[0].ux = f[0]; shipD.runways[0].uz = f[1];
  for (const [k, a, b] of ship.ev.splice(0)) {
    if (k === 'cat') { snd.thump(1.1, 70); ui.msg('Catapulta!', 1.5); } else if (k === 'off') { snd.thump(1.2, 40); ui.msg(`${Math.round(a / KT)} nusos. Puja el tren`, 3); }
    else if (k === 'set') ui.msg(`Enganxat a la catapulta. Gas a fons i ${input.pad ? 'A' : 'Espai'} per saludar`, 5); else if (k === 'trap') { snd.thump(1.2, 50); sim.trap = { w: a, g: ship.grade(a) }; ui.msg(`Cable ${a}!`, 2); }
    else if (k === 'stop') ui.msg(`Cable ${a}${sim.trap?.g ? `. Nota de l’LSO: ${sim.trap.g}` : ''}. Treu gas i prem ${input.pad ? 'A' : 'Espai'} per tornar a la catapulta`, 8); else if (k === 'bolter') { ui.msg('BOLTER! Cap cable: gas a fons i amunt', 3); ship.groove = null; }
  }
  ac.onCat = !!ship.cat; const l = ac.naval ? ship.lso(ac, dt) : null; ship.wave = !!l && l.startsWith('WAVE'); sim.lsoT = Math.max(0, (sim.lsoT || 0) - dt); if (l && (!sim.lsoT || ship.wave && sim.lsoL !== l)) { ui.msg(`LSO: ${l}`, 1.6); sim.lsoT = 2.2; sim.lsoL = l; }
  sim.app = ac.naval && !ac.onGround && ac.surf.gear > 0.5 && ship.valid(ac) ? ship.approach(ac) : null;
}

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
  if (HANGAR[store.plane].car) return startCar(); choosePlane(store.plane); terrain.stage = null; const jet = !!ac.jet, H = sim.plane;
  let mode = store.mode; const sea = mode === 'cat' || mode === 'trap'; if (sea && !jet) mode = 'rw'; const a = AIRPORTS.find(q => q.id === store.ap); sim.hour = +store.hour; wx.set(store.wx, true); const w = runwayFor(a); near = airportsNear(w.x, w.z, 3000); ship.wind(wx.now.dir * Math.PI / 180, wx.now.kt * KT); ship.reset(); sim.app = null; if (sea) sim.dest = null; else if (sim.dest === shipD && !jet) sim.dest = null;
  Object.assign(c, { pitch: 0, roll: 0, yaw: 0, throttle: 0, prop: 1, mixture: 0.7, mags: 3, boostPump: true, starter: false, primer: false, carbHeat: false, tank: 0, gear: 1, flaps: 0, trimP: 0, trimR: 0, trimY: 0, canopy: 0, park: false }); const fu = +store.fuel; ac.fuel = H.fuel(fu); const oat = 15 + wx.now.dT;
  if (mode === 'rw' || mode === 'cold') { ac.place(w.x + w.ux * 45, w.y + ac.restH + 0.05, w.z + w.uz * 45, w.h, 0.2, 0, mode === 'rw', oat); c.park = true; if (mode === 'cold') { c.mags = 0; c.boostPump = false; c.canopy = 1; } }
  else if (mode === 'air') { ac.place(w.x - w.ux * 6000, 3500 * FT + a.elev, w.z - w.uz * 6000, w.h, 0.02, H.air, true, oat); c.throttle = jet ? 0.5 : 0.55; c.prop = 0.6; c.gear = 0; }
  else if (mode === 'cat') { ship.seat(ac, 0); c.flaps = 1; ac.surf.flap = 1; ac.surf.sweep = 20; }
  else if (mode === 'trap') { const d = 5600, f = ship.dir(-0.157), u = 70 - d, [x0, z0] = ship.world(8, 163), wod = ship.spd; c.flaps = 1; ac.surf.flap = 1; ac.place(x0 + f[0] * u, 19.5 + (ac.trapRef?.[0] ?? 3.3) + d * 0.0612, z0 + f[1] * u, ship.hdg - 0.157, 0.12, Math.max(56, 66 - wx.now.kt * KT * 0.9)); ac.vel[1] = -2.8; c.throttle = 0.42; c.hook = ac.surf.hook = 1; sim.dest = shipD; }
  else { const d = 7400; c.flaps = H.fin.fl; ac.place(w.x - w.ux * d, w.y + d * 0.0524 + 15, w.z - w.uz * d, w.h, H.fin.pitch, H.fin.v, true, oat); if (H.fin.vs) ac.vel[1] = H.fin.vs; c.throttle = H.fin.thr; c.prop = 0.85; ac.surf.flap = c.flaps; }
  ac.surf.gear = c.gear; ac.surf.elev = ac.surf.ail = ac.surf.rud = 0; ac.agl = 2; gh = null; assist.reset(); assist.ap = null; assist.on = store.assist === '1'; input.invert = store.inv === '1'; snd.vol = +store.vol; ui.trail = []; sim.rate = 1; sim.view = 0; wx.cloud = 0; lagQ.set(...ac.q); input.look.x = input.look.y = 0; input.look.zoom = 1; sim.runway = w; sim.airport = sea && jet ? shipD : a; assist.hdg0 = null;
  Object.assign(camPos, ac.pos); await loadTerrain(); if (!sim.warm) { sim.warm = true; for (const k of [1, 4, 0]) { sim.view = k; render(1 / 60); } r.setRenderTarget(post.plane); r.compile(plane, pcam); r.setRenderTarget(null); } if (mode === 'rw' || mode === 'cold') ac.pos[1] = terrain.height(ac.pos[0], ac.pos[2]) + ac.restH; sim.sky0 = true;
}
// Sortida del cotxe: carrega el tram el primer cop i col·loca el cotxe a la línia
async function startCar() {
  const info = STAGES[store.tram]; $('loadtxt').textContent = `Preparant el tram ${info.de}…`; $('load').classList.remove('off'); $('load').querySelector('b').textContent = HANGAR[store.plane].long; await new Promise(q => setTimeout(q, 40)); let st = stages.get(store.tram); if (!st) stages.set(store.tram, st = await Stage.create(world, r, terrain, info)); const H = HANGAR[store.plane], b = H.made ||= H.build(); rally ||= new Rally(st, world, b.ac, ui, snd); if (rally.stage !== st) rally.use(st); st.shadow = wsh; st.link(); rally.ac = b.ac; rally.begin(store.cmode); choosePlane(store.plane); sim.rally = rally; terrain.stage = rally.stage.rg; sim.hour = +store.hour; wx.set(store.wx, true); near = []; sim.dest = null; sim.app = null; ac.fuel = H.fuel(); ac.assist = store.assist === '1'; ac.auto = store.box === '1'; Object.assign(c, { throttle: 0, brake: 0, hand: 0, steer: 0, lights: 1, gear: 1, flaps: 0, canopy: 0, park: true }); rally.begin(store.cmode); ac.eng.running = true;
  gh = null; fly = null; snd.vol = +store.vol; ui.trail = []; sim.rate = 1; sim.view = 0; wx.cloud = 0; lagQ.setFromEuler(new THREE.Euler(0, -ac.heading, 0)); input.look.x = input.look.y = 0; input.look.zoom = 1; Object.assign(camPos, ac.pos); await loadTerrain(); rally.stage.boost = true; sim.sky0 = true; if (!sim.warm) { sim.warm = true; for (const k of [1, 4, 0]) { sim.view = k; render(1 / 60); } } $('loadtxt').textContent = 'Carregant el terreny…';
}
function loadTerrain() {
  $('load').classList.remove('off'); terrain.booting = true; let peak = 1, idle = 0, t0 = performance.now(); return new Promise(done => { const tick = () => { setCam(0.016); terrain.update(camPos, frustum, 0.016); const w = terrain.want + terrain.ready.length + terrain.busy; peak = Math.max(peak, w); $('bar').style.width = `${(1 - w / peak) * 100}%`; idle = w ? 0 : idle + 1; if (idle > 6 || performance.now() - t0 > 25000) { terrain.booting = false; $('load').classList.add('off'); done(); } else setTimeout(tick, 16); }; tick(); });
}

// ---------- càmera ----------
const VIEWS = ['Cabina', 'Persecució', 'Lliure', 'Passada', 'Ala'], VCAR = ['Cabina', 'Persecució', 'Lliure', 'Des de la cuneta', 'Capó']; const v = new THREE.Vector3(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler();
function setCam(dt) {
  const W = model.view; acQ.set(...ac.q); const L = input.look, pl = input.padLook, k = Math.min(1, dt * 7); let inside = sim.view === 0;
  if (pl && L.held > 0 && (pl[0] || pl[1])) { if (inside) { L.x += (-pl[0] * 2.4 - L.x) * k; L.y += (-pl[1] * 0.9 - L.y) * k; } else { L.x -= pl[0] * dt * 2.2; L.y = cl(L.y - pl[1] * dt * 1.6, -1.35, 1.5); } } else if (!L.held && sim.view !== 2 && !(sim.paused && !sim.started)) { L.x *= 1 - k * 0.6; L.y *= 1 - k * 0.6; }
  if (inside) {
    L.x = cl(L.x, -2.7, 2.7); head.g += ((cl(ac.g, -3, 9) - 1) * 0.008 - head.g) * Math.min(1, dt * 5); const vib = ac.car ? 0.0005 + Math.min(0.0012, ac.tas * 0.00003) : (ac.eng.running ? 0.0007 : 0) + ac.stall * 0.006 + (ac.onGround ? Math.min(0.003, ac.tas * 0.00006) : 0); if (ac.car) { const k2 = Math.min(1, dt * 6); head.x += (cl(ac.gx, -1.4, 1.4) * -0.022 - head.x) * k2; head.y += (cl(ac.gy, -1.4, 1.2) * -0.03 - head.y) * k2; } else head.x = head.y = 0; v.set((W.eye[0] || 0) + head.x - L.x * 0.05 + (Math.random() - 0.5) * vib, W.eye[1] - head.g + (Math.random() - 0.5) * vib, W.eye[2] - head.y + Math.abs(L.x) * 0.02).applyQuaternion(acQ); camPos[0] = ac.pos[0] + v.x; camPos[1] = ac.pos[1] + v.y; camPos[2] = ac.pos[2] + v.z; e1.set(L.y + W.tilt, L.x - (ac.car ? ac.steer * 0.22 : 0), 0, 'YXZ'); camQ.copy(acQ).multiply(q1.setFromEuler(e1));
  } else if (sim.view === 3) {
    if (ac.car) { if (!fly || Math.hypot(fly[0] - ac.pos[0], fly[2] - ac.pos[2]) > sim.flyR) { fly = rally.flyPoint(); sim.flyR = Math.max(42, Math.hypot(fly[0] - ac.pos[0], fly[2] - ac.pos[2]) * 1.12); } } else if (!fly || Math.hypot(fly[0] - ac.pos[0], fly[2] - ac.pos[2]) > (sim.flyR || 520)) { const s = Math.max(40, ac.tas), a = Math.max(330, s * 2.4), o = W.dist * 1.85; sim.flyR = a * 1.58; fly = [ac.pos[0] + ac.vel[0] / s * a + ac.vel[2] / s * o, 0, ac.pos[2] + ac.vel[2] / s * a - ac.vel[0] / s * o]; fly[1] = Math.max(gnd(fly[0], fly[2]) + 2.2, ac.pos[1] + ac.vel[1] / s * a - 9); } Object.assign(camPos, fly); M4.lookAt(v.set(0, 0, 0), new THREE.Vector3(ac.pos[0] - fly[0], ac.pos[1] + (ac.car ? 0.6 : 0) - fly[1], ac.pos[2] - fly[2]), THREE.Object3D.DEFAULT_UP); camQ.setFromRotationMatrix(M4);
  } else if (sim.view === 4) { v.set(W.wing[0], W.wing[1], W.wing[2]).applyQuaternion(acQ); for (let i = 0; i < 3; i++) camPos[i] = ac.pos[i] + v.getComponent(i); camQ.copy(acQ).multiply(q1.setFromEuler(e1.set(-0.03 + L.y, W.wing[3] + L.x, 0, 'YXZ'))); }
  else {
    const free = sim.view === 2; if (free) lagQ.setFromEuler(e1.set(0, -ac.heading, 0, 'YXZ')); else lagQ.slerp(q1.setFromEuler(e1.set(0, -ac.heading, 0, 'YXZ')), 1 - Math.exp(-dt * (ac.car ? 5.5 : 4))); sim.cp = (sim.cp || 0) + ((free ? 0 : ac.pitch * 0.8) - (sim.cp || 0)) * Math.min(1, dt * 4); const d = W.dist * L.zoom; q1.setFromEuler(e1.set(cl(-0.1 + L.y + (sim.cp || 0) * Math.cos(L.x), -1.5, 1.5), L.x + (free ? 0.6 : 0), 0, 'YXZ')); camQ.copy(lagQ).multiply(q1); v.set(0, free ? 0.4 : W.up, d).applyQuaternion(camQ); for (let i = 0; i < 3; i++) camPos[i] = ac.pos[i] + v.getComponent(i); camPos[1] = Math.max(camPos[1], ac.car ? rally.su(camPos[0], camPos[2], sim.cs ||= {}).y + 0.45 : gnd(camPos[0], camPos[2]) + 1.1);
  }
  cam.quaternion.copy(camQ); const agl = Math.min(camPos[1] - terrain.height(camPos[0], camPos[2]), shipNear() < 400 ? Math.max(3, Math.abs(camPos[1] - 19.5)) : 1e9); cam.near = ac.car ? inside ? 0.6 : cl(agl * 0.3, 0.15, 2) : cl(agl * 0.35, 0.7, 25); cam.fov = pcam.fov = inside ? (ac.car ? 62 : 66) * cl(L.zoom, 0.35, 1.35) : sim.view === 3 ? cl(262 * W.dist / Math.max(45, Math.hypot(ac.pos[0] - camPos[0], ac.pos[1] - camPos[1], ac.pos[2] - camPos[2])), 6, 60) : 52; pcam.near = inside ? 0.03 : ac.car && sim.view === 4 ? 0.08 : 0.4; pcam.quaternion.copy(camQ);
  for (const c of [cam, pcam]) { c.updateProjectionMatrix(); c.updateMatrixWorld(); } frustum.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
}

// tapadora: on el vehicle és opac, el món no es calcula (tauler, carrosseria)
const mask = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthFunc: THREE.AlwaysDepth, uniforms: { t: { value: post.plane.texture } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, -1., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ if (texture2D(t, u).a < .999) discard; gl_FragColor = vec4(0., 0., 0., 1.); }' })); mask.frustumCulled = false; mask.renderOrder = -1e6; world.add(mask);

// ---------- retrovisors ----------
const mirRT = new THREE.WebGLRenderTarget(640, 200, { type: THREE.HalfFloatType, samples: 2 }), mcam = new THREE.PerspectiveCamera(17, 3.2, 0.8, 6e4), mFr = new THREE.Frustum(); rearView.value = mirRT.texture;
function aimMirror() { mcam.quaternion.copy(acQ).multiply(q1.setFromEuler(e1.set(-0.035, Math.PI, 0, 'YXZ'))); mcam.near = 2.6; mcam.updateProjectionMatrix(); mcam.updateMatrixWorld(); mFr.setFromProjectionMatrix(M4.multiplyMatrices(mcam.projectionMatrix, mcam.matrixWorldInverse)); return mFr; }
function drawMirror() { mask.visible = false; const gm = rally?.stage.gm, gv = gm?.visible; if (gm) gm.visible = false; terrain.swap(true); const d = sky.dome.q.visible, iv = sky.inv.value.clone(); sky.inv.value.multiplyMatrices(mcam.matrixWorld, mcam.projectionMatrixInverse); r.setRenderTarget(mirRT); r.setClearColor(0, 1); r.clear(); r.render(world, mcam); terrain.swap(false); mask.visible = true; if (gm) gm.visible = gv; sky.inv.value.copy(iv); sky.dome.q.visible = d; }

// ---------- ordres ----------
const FLAP = d => { const H = sim.plane; if (d > 0 && H.flMax && ac.ias > H.flMax) return ui.msg(`Massa ràpid per als flaps (màxim ${ac.jet ? `${Math.round(H.flMax / KT)} kt` : `${Math.round(H.flMax / MPH)} mph`})`, 2.5); c.flaps = cl(Math.round(c.flaps * H.fl + d) / H.fl, 0, 1); ui.msg(H.flT(c.flaps), 1.5); };
// Ordres pròpies dels reactors; retorna true si la tecla ja està atesa.
function jetAct(code) {
  switch (code) {
    case 'Space': case 'pad:A': {
      if (ship.cat?.st === 'set') { const r = ship.fire(ac); if (r === 'gas') ui.msg('Posa els dos motors a potència militar abans de saludar', 3); return true; }
      if (ac.onGround && ship.deck(ac.pos[0], ac.pos[2]) !== null && !ship.cat && !ship.wire && Math.hypot(...ac.vel) < ship.spd + 2 && c.throttle < 0.3) { const fu = [...ac.fuel]; ship.seat(ac, 0); ac.fuel = fu; c.throttle = 0; c.park = false; c.flaps = 1; ac.surf.flap = 1; ac.surf.sweep = 20; ui.msg('Remolcat a la catapulta 1. Gas a fons i saluda', 4); return true; }
      return code === 'Space'; }
    case 'KeyJ': c.hook = c.hook ? 0 : 1; ui.msg(c.hook ? 'Ganxo avall' : 'Ganxo amunt', 1.5); return true;
    case 'KeyT': case 'pad:B': if (!assist.ap && !ac.onGround && c.gear && ship.valid(ac)) { assist.engage(ac); assist.ap.ship = ship; if (!assist.athr) assist.engageAthr(ac); ui.msg('ACLS acoblat: aproximació automàtica al portaavions', 3); return true; } return false;
    case 'KeyF': case 'pad:down': case 'KeyR': case 'pad:up': FLAP(code === 'KeyF' || code === 'pad:down' ? 1 : -1); return true;
    case 'KeyX': case 'pad:right': c.brake = c.brake ? 0 : 1; ui.msg(c.brake ? 'Fre aerodinàmic fora' : 'Fre aerodinàmic dins', 1.5); return true;
    case 'KeyK': case 'pad:left': if (cockpit.nextPage) { ui.msg(`Pantalla central: ${cockpit.nextPage()}`, 1.8); return true; } if (c.flaps > 0.02 || ac.surf.flap > 0.02) { ui.msg(c.flaps > 0.02 ? `Ales bloquejades: puja els flaps (${input.pad ? 'creueta ↑' : 'R'}) per plegar-les` : 'Els flaps encara pugen: torna-ho a provar en uns segons', 3.5); return true; } c.sweepMan = c.sweepMan === null ? 68 : c.sweepMan > 60 ? 45 : null; ui.msg(c.sweepMan === null ? 'Ala: automàtica (CADC)' : `Ala: manual, ${c.sweepMan}°`, 2); return true;
    case 'KeyZ': if (assist.athr) { assist.athr = null; ui.msg('Gas automàtic desconnectat', 2); } else if (!ac.onGround && ac.eng.running) { assist.engageAthr(ac); ui.msg(ac.surf.gear > 0.9 ? `APC: ${sim.plane.aoa.replace('unitats', 'unitats d’angle d’atac')}` : `Gas automàtic: ${Math.round(ac.ias / KT)} kt`, 2.5); } return true;
    case 'Digit1': case 'Digit2': { const i = +code[5] - 1; c.cut[i] = !c.cut[i]; ui.msg(`Motor ${i ? 'dret' : 'esquerre'}: ${c.cut[i] ? 'combustible tallat' : 'combustible obert'}`, 2.5); return true; }
    case 'Digit3': return true;
  }
  return false;
}
// Ordres del cotxe; tot el que no és de conducció (vista, mapa, dades) segueix el camí comú
function carAct(code) {
  switch (code) {
    case 'Enter': case 'pad:A': if (rally.done) { start(); return true; } return code === 'pad:A';
    case 'KeyR': case 'pad:down': rally.reset(); return true;
    case 'KeyE': case 'pad:R1': if (!ac.auto) ac.shift(1); return true; case 'KeyQ': case 'pad:L1': if (!ac.auto) ac.shift(-1); return true;
    case 'KeyL': case 'pad:up': c.lights = c.lights ? 0 : 1; ui.msg(c.lights ? 'Llums automàtics' : 'Llums apagats', 1.5); return true;
    case 'KeyV': case 'pad:left': rally.voice = !rally.voice; if (!rally.voice) speechSynthesis?.cancel(); ui.msg(rally.voice ? 'Copilot: veu activada' : 'Copilot: només notes a la pantalla', 1.8); return true;
    case 'KeyX': case 'pad:right': ac.auto = !ac.auto; store.box = ac.auto ? '1' : '0'; save(); $('box').value = store.box; ui.msg(ac.auto ? 'Canvi automàtic' : `Canvi manual: ${input.pad ? 'R1 puja, L1 baixa' : 'E puja, Q baixa'}`, 2.2); return true;
    case 'KeyC': case 'pad:Y': case 'KeyM': case 'pad:more': case 'KeyN': case 'KeyH': case 'KeyU': case 'pad:R3': return false;
  }
  return true;
}
function act(code, e) {
  if (code === 'padOn') { ui.msg('Comandament connectat', 3); return padStatus(); } if (code === 'padOff') return padStatus();
  if (code === 'Escape' || code === 'KeyP' || code === 'pad:menu') { if (input.capture) return input.capture.cancel(); if (sim.started) sim.paused ? resume() : pause(); return; }
  if (sim.paused) { if (code === 'pad:A') { if (sim.started && !ac.crashed) resume(); else $('fly').click(); } return; } if (ac.crashed) { if (['Enter', 'Space', 'pad:A'].includes(code)) start(); return; }
  if (ac.car && carAct(code)) return void (snd.on && snd.click());
  if (ac.jet && jetAct(code)) return void (snd.on && snd.click());
  switch (code) {
    case 'KeyG': case 'pad:X': if (ac.onGround && c.gear) return ui.msg('El tren està bloquejat a terra'); if (ac.jet && !c.gear && ac.ias / KT > sim.plane.gearMax) return ui.msg(`Massa ràpid per al tren (màxim ${sim.plane.gearMax} kt)`, 2.5); c.gear = c.gear ? 0 : 1; if (ac.naval) { if (c.gear && shipNear() < 15000 && ac.pos[1] < 1500) { c.hook = 1; ui.msg('Tren i ganxo avall', 2); break; } if (!c.gear) c.hook = 0; } ui.msg(c.gear ? 'Tren avall' : 'Tren amunt', 2); break;
    case 'KeyF': case 'pad:down': FLAP(1); break; case 'KeyR': case 'pad:up': FLAP(-1); break;
    case 'KeyB': if (e.shiftKey) c.park = !c.park; else c.park = false; break; case 'pad:A': c.park = false; break;
    case 'KeyC': case 'pad:Y': sim.view = (sim.view + 1) % 5; fly = null; input.look.x = input.look.y = 0; input.look.zoom = 1; ui.msg((ac.car ? VCAR : VIEWS)[sim.view], 1.2); break;
    case 'KeyT': case 'pad:B': if (assist.ap) { assist.ap = null; assist.reset(); ui.msg('Pilot automàtic desconnectat', 2); } else if (!ac.onGround && ac.agl > 80) { assist.engage(ac); assist.ap.dest = sim.dest; ui.msg('Pilot automàtic: altitud i ' + (sim.dest ? `rumb a ${sim.dest.name}` : 'rumb'), 2.5); } break;
    case 'KeyI': case 'pad:L3': ignition(); break; case 'KeyK': c.carbHeat = !c.carbHeat; ui.msg(c.carbHeat ? 'Aire calent al carburador' : 'Aire dinàmic', 2); break; case 'KeyO': c.canopy = c.canopy ? 0 : 1; break;
    case 'Digit1': case 'Digit2': case 'Digit3': if (!sim.plane.tanks) { ui.msg('El dipòsit superior alimenta l’inferior: no cal triar', 2.5); break; } c.tank = +code[5] - 1; ui.msg('Dipòsit ' + sim.plane.tanks[c.tank], 2); break;
    case 'KeyM': case 'pad:more': ui.map.hidden = !ui.map.hidden; ui.mapT = 0; break; case 'KeyN': ui.showLabels = !ui.showLabels; break; case 'KeyH': ui.hudMode = (ui.hudMode + 1) % 3; ui.msg(['Dades: totes', 'Dades: només vent i avisos', 'Dades: amagades'][ui.hudMode], 1.5); break; case 'KeyY': input.mouseFly = !input.mouseFly; ui.msg(input.mouseFly ? 'Pilotatge amb ratolí' : 'Ratolí lliure', 2); break; case 'KeyU': sim.showFps = !sim.showFps; break;
    case 'Period': sim.rate = Math.min(8, sim.rate * 2); break; case 'Comma': sim.rate = Math.max(1, sim.rate / 2); break; case 'pad:R3': input.look.x = input.look.y = 0; input.look.zoom = 1; break;
  } snd.on && snd.click();
}
function ignition() { if (ac.autostart) { if (!ac.onGround || Math.hypot(ac.vel[0], ac.vel[2]) > 3) { if (ac.eng.running) return act('KeyZ'); c.cut = [false, false]; return ui.msg('Reengegada en vol', 2); } if (ac.eng.running || ac.startT !== null) { ac.startT = null; c.cut = [true, true]; return ui.msg('Motors parats', 2); } ac.autostart(); return ui.msg(`${ac.type === 'f18' ? 'APU en marxa' : 'Aire extern'}: engegant el motor dret i després l’esquerre`, 5); } if (ac.eng.running) { c.mixture = 0; ui.msg('Mescla tallada: motor parat', 2); return; } if (ac.eng.health <= 0) return ui.msg('El motor està avariat'); ign = { t: 0 }; ui.msg('Bateria, bomba, encebador…', 2); }
function stepIgnition(dt) { if (!ign || ac.autostart) return; ign.t += dt; c.mags = 3; c.boostPump = true; c.mixture = 0.7; c.primer = ign.t < 1.6; c.starter = ign.t > 1.6 && ign.t < 9 && !ac.eng.running; if (ign.t < 9) c.throttle = Math.max(c.throttle, 0.05); if (ac.eng.running || ign.t > 9) { c.starter = c.primer = false; if (ac.eng.running) ui.msg('Motor en marxa', 2); ign = null; } }
const input = new Input(canvas, act), touch = APP ? new Touch(input, act) : null; ui.onDest = a => { sim.dest = a; if (assist.ap) { assist.ap.dest = a; if (!a) assist.ap.hdg = ac.heading; } ui.mapT = 0; };
function autoTank() { if (ac.type !== 'p51') return; if (ac.fuel[c.tank] < 0.6) { const i = ac.fuel.indexOf(Math.max(...ac.fuel)); if (ac.fuel[i] > 1) { c.tank = i; ui.msg('Canvi automàtic de dipòsit: ' + ['esquerre', 'dret', 'fuselatge'][i], 3); } } }
function pause() { sim.paused = true; $('menu').hidden = false; $('resume').hidden = !!ac.crashed; $('labels').style.visibility = 'hidden'; $('hud').hidden = true; $('rally').hidden = true; if (ac.car) speechSynthesis?.cancel(); }
function resume() { sim.paused = false; $('menu').hidden = true; $('labels').style.visibility = ''; canvas.focus(); snd.start(); document.activeElement?.blur(); }

// ---------- menú ----------
$('ap').innerHTML = AIRPORTS.map(a => `<option value="${a.id}">${a.name}</option>`).join(''); const DESC = k => wx.key === k && wx.status ? wx.status : PRESETS[k].desc;
$('wx').innerHTML = Object.entries(PRESETS).map(([k, p]) => `<button type="button" data-k="${k}">${p.name}</button>`).join('');
$('plane').innerHTML = Object.entries(HANGAR).map(([k, h]) => `<button type="button" data-k="${k}">${h.name}</button>`).join('');
$('plane').addEventListener('click', async e => { const k = e.target.dataset.k; if (!k || k === store.plane || terrain.booting) return; store.plane = k; save(); sync(); sim.started = false; sim.paused = true; $('resume').hidden = true; $('menu').hidden = true; $('load').classList.remove('off'); await new Promise(q => setTimeout(q, 60)); await start(); sim.paused = true; $('menu').hidden = false; });
$('tram').innerHTML = (manifest.rally || []).map(k => `<option value="${k}">Tram ${STAGES[k].de}</option>`).join('');
function starts() { const S = STAGES[store.tram].starts; if (!S[store.cmode]) store.cmode = 'full'; if (starts.k !== store.tram) { starts.k = store.tram; $('cmode').innerHTML = Object.entries(S).map(([k, s]) => `<option value="${k}">${s[0]}</option>`).join(''); } }
const sync = () => { $('plane').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === store.plane)); const car = !!HANGAR[store.plane]?.car; $('ap').hidden = $('mode').hidden = $('invl').hidden = $('fuell').hidden = car; $('tram').hidden = $('cmode').hidden = $('boxl').hidden = !car; starts(); $('sub').textContent = car ? STAGES[store.tram].sub : 'Catalunya i Illes Balears'; $('fly').textContent = car ? 'Conduir' : 'Volar'; $('optl').textContent = car ? 'Conducció' : 'Pilotatge'; const naval = ['f14', 'f18'].includes(store.plane); $('title').textContent = (HANGAR[store.plane] || HANGAR.p51).title; for (const o of $('mode').options) if (o.value === 'cat' || o.value === 'trap') o.hidden = o.disabled = !naval; if (!naval && ['cat', 'trap'].includes(store.mode)) { store.mode = 'rw'; save(); } $('ap').disabled = ['cat', 'trap'].includes(store.mode); for (const k of ['ap', 'mode', 'assist', 'inv', 'fuel', 'q', 'vol', 'hour', 'tram', 'cmode', 'box']) $(k).value = store[k]; const h = +store.hour % 24; $('hourv').textContent = `${Math.floor(h)}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}`; $('wx').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === store.wx)); $('wxd').textContent = DESC(store.wx); };
for (const k of ['ap', 'mode', 'assist', 'inv', 'fuel', 'q', 'vol', 'hour', 'tram', 'cmode', 'box']) $(k).addEventListener('input', () => { store[k] = $(k).value; save(); sync(); if (k === 'hour') sim.hour = +store.hour; if (k === 'vol') snd.vol = +store.vol; if (k === 'assist') { assist.on = store.assist === '1'; assist.reset(); if (ac.car) ac.assist = assist.on; } if (k === 'box' && ac.car) ac.auto = store.box === '1'; if (k === 'inv') input.invert = store.inv === '1'; if (k === 'q') { Q = QUAL[+store.q]; terrain.K = Q.lod; wsh.size(Q.sh); post.tier = Q.fx; terrain.maxZ = Q.maxZ; terrain.mTree.uniforms.uFar.value = terrain.mHouse.uniforms.uFar.value = Q.trees; fresh(); } });
$('wx').addEventListener('click', e => { const k = e.target.dataset.k; if (!k) return; store.wx = k; save(); wx.set(k, !sim.started || sim.paused); sync(); setTimeout(sync, 2500); });
$('fly').addEventListener('click', async () => { snd.start(); $('fly').disabled = true; $('menu').hidden = true; await start(); $('fly').disabled = false; sim.started = true; fresh(); sim.view = 0; input.look.x = input.look.y = 0; input.look.zoom = 1; resume(); if (touch && !input.pad) return ui.msg(ac.car ? 'Arrossega el dit a l’esquerra per girar; pedals a la dreta' : 'Per volar cal un comandament: connecta el Nimbus+ per Bluetooth i prem-ne un botó', 7); if (ac.car) return ui.msg(input.pad ? 'R2 gas, L2 fre, A fre de mà' : 'Fletxes per conduir, Espai fre de mà', 4); ui.msg(store.mode === 'cat' ? `Catapulta 1. ${input.pad ? 'R2 a fons (dos cops per a la postcombustió) i A' : 'W fins a dalt i Espai'} per saludar` : store.mode === 'trap' ? `Portaavions a 3 milles. Bola centrada, ${sim.plane.aoa}. ${input.pad ? 'B' : 'T'} acobla l’aproximació automàtica` : store.mode === 'cold' ? (input.pad ? 'Prem la palanca esquerra per engegar el motor' : 'Prem I per engegar el motor') : store.mode === 'rw' ? `${sim.airport.name}, pista ${sim.runway.n}. ${input.pad ? 'A deixa anar el fre, R2 dona gas.' : 'B deixa anar el fre, W dona gas.'}${ac.jet && sim.runway.q.len < 1200 ? ` Compte: ${Math.round(sim.runway.q.len)} m són pocs per a un ${sim.plane.long}; fes servir la postcombustió i flaps.` : ''}` : sim.airport.name, 7); });
$('resume').addEventListener('click', resume);
function padStatus() { const p = input.current(); let t = 'Cap comandament detectat. Aparella el Nimbus+ per Bluetooth i prem-ne un botó.'; if (p) { const n = /nimbus|steelseries/i.test(p.id) ? 'SteelSeries Nimbus+' : p.id.split('(')[0].trim(); t = input.mapFor(p) ? `${n} a punt${input.custom ? ' (calibrat)' : ''}.` : `${n} connectat, però cal calibrar-lo abans de sortir.`; } $('padst').textContent = t; $('calreset').hidden = !input.custom || !p; }
$('cal').addEventListener('click', () => { if (!input.current()) return padStatus(); $('wiz').hidden = false; input.startWizard(i => { $('wizt').textContent = WIZARD[i][1]; $('wizn').textContent = `Pas ${i + 1} de ${WIZARD.length}. Deixa-ho anar tot entre passos.`; }, () => { $('wiz').hidden = true; padStatus(); }); }); $('wizs').addEventListener('click', () => input.capture?.skip()); $('wizc').addEventListener('click', () => input.capture?.cancel()); $('calreset').addEventListener('click', () => { input.forget(); padStatus(); });
sync(); padStatus();
for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, () => { if (sim.started || snd.ctx) snd.wake(true); }, { capture: true, passive: true });
if (APP) {
  document.documentElement.classList.add('app'); $('appbar').hidden = false; const f = $('fpsb'); f.onclick = () => { sim.showFps = !sim.showFps; f.textContent = sim.showFps ? 'Amagar els fotogrames' : 'Mostrar els fotogrames'; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (sim.started && !sim.paused) pause(); snd.ctx?.suspend(); } else snd.wake(); }); // en canviar d'app, pausa
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('load').classList.remove('off'); $('loadtxt').textContent = 'L’iPad ha recuperat la memòria gràfica. Tornant a carregar…'; setTimeout(() => location.reload(), 1200); });
  $('fly').addEventListener('click', () => { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; globalThis.speechSynthesis?.speak(new SpeechSynthesisUtterance('')); } catch { } }, { capture: true }); // l'iPad només deixa sonar la veu si comença amb un toc
}

// ---------- bucle ----------
let last = performance.now(), dtS = 1 / 60, acc = 0, slow = 0, tStat = 0, frames = 0, crashT = 0, ambL = new THREE.Color(), prevCam = [0, 0, 0], camV = [0, 0, 0]; const gl = r.getContext(), tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let query = null, gpuMs = 0; sim.gpu = () => gpuMs;
let gx = 0, gz = 0; // quan una rajola més fina en substitueix una altra, l'avió a terra puja o baixa amb el terreny
function simulate(dt) {
  if (ac.car) { wx.update(dt, ac.pos, 1.5, [0, 0], cl(U.uSun.value.y * 2, 0, 1)); env.cloud = wx.cloud; wx.airTemp = ac.air.T - 273.15; rally.pad = !!input.pad; rally.step(dt, input, wx); if (ac.eng.pop) { ac.eng.pop = 0; if (Math.random() < 0.75) { snd.pop(); model.flame = 0.12; } } gh = null; sim.hour = (sim.hour + dt / 3600) % 24; return; }
  if (gh !== null && ac.agl < 6 && !ac.crashed) { const d = terrain.height(gx, gz) - gh; if (Math.abs(d) > 0.004 && Math.abs(d) < 30) ac.pos[1] += d; }
  near = airportsNear(ac.pos[0], ac.pos[2], 3000); const s = 160, x = ac.pos[0], z = ac.pos[2], slope = [(terrain.height(x + s, z) - terrain.height(x - s, z)) / (2 * s), (terrain.height(x, z + s) - terrain.height(x, z - s)) / (2 * s)]; wx.update(dt, ac.pos, Math.max(1, ac.agl), slope, cl(U.uSun.value.y * 2, 0, 1)); env.cloud = wx.cloud; env.wet = wx.wet; wx.airTemp = ac.air.T - 273.15;
  ship.wind(wx.now.dir * Math.PI / 180, wx.now.kt * KT); ship.auto = assist.on; stepIgnition(dt); autoTank(); const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; for (let i = 0; i < n; i++) { assist.update(h, ac, input); ship.step(h, ac); ac.step(h, envS); if (ac.crashed) break; } if (!ac.crashed && !ac.onGround && ac.agl < 170 && ac.pos[1] < terrain.roof(ac.pos[0], ac.pos[2]) + 0.8) ac.crash('Has xocat contra un edifici'); shipEvents(dt); gx = ac.pos[0]; gz = ac.pos[2]; gh = terrain.height(gx, gz); sim.hour = (sim.hour + dt / 3600) % 24; if (ac.crashed && !crashT) { crashT = 1; snd.thump(1.2, 60); ui.msg(`${ac.crashed}. ${input.pad ? 'A' : 'Retorn'} per tornar a començar.`, 0); sim.view = 1; } else if (!ac.crashed && crashT) { crashT = 0; ui.msg('', 0.01); }
}
sim.step = (dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) simulate(dt); };
function frame(now) {
  requestAnimationFrame(frame); if (TOUCH && now - last < 12) return; /* pantalles de 120 Hz: amb 60 n'hi ha prou */ let dt = Math.min(0.05, (now - last) / 1000); last = now; if (dt <= 0) return; dtS += (dt - dtS) * 0.2; const real = dt; dt = Math.abs(dt - dtS) < 0.004 ? dtS : dt;
  if (input.capture) input.capture.tick(); input.poll(real, ac); if (!sim.paused && !terrain.booting) simulate(dt * sim.rate); else { env.cloud = wx.cloud; if (!sim.started) { wx.now.dir += 0; } }
  render(real); stats(real); touch?.update(ac, sim, input.pad);
}
function render(dt) {
  r.info.reset(); const inside = sim.view === 0 && !(sim.paused && !sim.started); if (sim.paused && !sim.started) { sim.view = 2; input.look.x += dt * 0.06; input.look.y = -0.02; input.look.zoom = 1.05; } setCam(dt); for (let i = 0; i < 3; i++) { camV[i] += ((camPos[i] - prevCam[i]) / dt - camV[i]) * 0.5; prevCam[i] = camPos[i]; } const [lon, lat] = toLonLat(ac.pos[0], ac.pos[2]); sim.headingTrue = ((ac.heading * 180 / Math.PI + convergence(lon)) % 360 + 360) % 360;
  U.uTime.value += sim.paused && sim.started ? 0 : dt * Math.min(2, sim.rate); U.uOrg.value.set(camPos[0], camPos[2], camPos[0], camPos[2]); U.uCOff.value.set(wx.off[0], wx.off[1]); const mw = wx.meanWind || [0, 0]; U.uWind.value.set(-Math.sin(wx.now.dir * Math.PI / 180) * wx.now.kt * KT, 0, Math.cos(wx.now.dir * Math.PI / 180) * wx.now.kt * KT); U.uWet.value = wx.wet; U.uFlash.value = wx.lightning > 0 ? wx.lightning * (0.5 + 0.5 * Math.sin(now10())) : 0; if (wx.strike) { snd.thunder(wx.strike.d); wx.strike = null; }
  sky.update(sim.hour, sim.day, [lon, lat], Math.max(1, camPos[1]), wx.now); if (sim.sky0) { for (let i = 0; i < 80; i++) sky.update(sim.hour, sim.day, [lon, lat], Math.max(1, camPos[1]), wx.now); } const mir = (ac.car || ac.jet) && !sim.noMir && inside && !(sim.paused && sim.started); terrain.update(camPos, frustum, dt, mir ? aimMirror() : null); scenery.update(camPos, wx, camV, dt, U.uAmb.value, sim.px); if (rally) { for (const s of stages.values()) s.update(camPos, dt, ac.car && s === rally.stage ? ac.pos : null); rally.trail.m.visible = rally.trail.sm.visible = !!ac.car; if (ac.car) { rally.trail.update(camPos, sim.paused ? 0 : dt, wx.wind || [0, 0, 0]); rally.hud(!sim.paused && ui.hudMode < 2); } } headlights(); shipM.update(camPos, ac, sim.paused ? 0 : dt, sim.px, cam.fov, inside);
  // avió: posició relativa a la càmera, sol atenuat pels núvols
  const V = model.view, half = inside && V.inHalf ? V.inHalf : V.half; if (sun.shadow.camera.right !== half) { const s = sun.shadow.camera; s.left = s.bottom = -half; s.right = s.top = half; s.updateProjectionMatrix(); } model.night = U.uNight.value; const root = model.root; root.position.set(ac.pos[0] - camPos[0], ac.pos[1] - camPos[1], ac.pos[2] - camPos[2]); root.quaternion.copy(acQ); root.updateMatrixWorld(true); model.ao.inv.value.copy(root.matrixWorld).invert(); const cs = ac.pos[1] < wx.now.top ? 1 - 0.82 * THREE.MathUtils.smoothstep(wx.coverAt(ac.pos[0] + U.uSun.value.x / Math.max(0.12, U.uSun.value.y) * Math.max(0, wx.now.base - ac.pos[1]), ac.pos[2] + U.uSun.value.z / Math.max(0.12, U.uSun.value.y) * Math.max(0, wx.now.base - ac.pos[1])), 0.04, 0.4) : 1; sim.shade = (sim.shade ?? cs) + (cs - (sim.shade ?? cs)) * Math.min(1, dt * 3);
  flood.intensity = U.uNight.value * 0.3 * cl(1.5 - shipNear() / 200, 0, 1); sun.color.copy(U.uSunCol.value); sun.intensity = Math.PI * sim.shade * cl(U.uSun.value.y * 20 + 0.6, 0, 1); sun.target.position.copy(root.position); if (inside && V.inHalf) sun.target.position.add(v.set(...V.eye).applyQuaternion(acQ)); sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 20); ambL.copy(U.uAmb.value).multiplyScalar(1.1); const amb = new THREE.Color().copy(U.uSunCol.value).multiplyScalar(0.10 * sim.shade * Math.max(0, U.uSun.value.y)).add(U.uAmb.value).multiplyScalar(0.9);
  if (!(sim.paused && sim.started)) { model.update(ac, dt, amb, inside); } cockpit.update(ac, wx, dt, sim.hour, amb, U.uNight.value, inside, (sim.headingTrue + 360) % 360 * Math.PI / 180, acQ, sim); sky.env(plane, sim.sky0, now10() / 100); plane.environmentIntensity = 1; sim.sky0 = false;
  // ulls i diafragma: a l'ombra del relleu l'exposició s'obre a poc a poc
  if (frames % 3 === 0) { const S = U.uSun.value, y = camPos[1]; let k = 0; if (S.y > 0.012 && wsh.s) for (let t = 12, i = 0; i < 26 && !k; i++, t *= 1.28) if (terrain.height(camPos[0] + S.x * t, camPos[2] + S.z * t) > y + S.y * t) k = 1; sim.dk = k; } sim.dark = (sim.dark ?? 0) + ((sim.dk || 0) - (sim.dark ?? 0)) * Math.min(1, dt * 1.6);
  { const g = Math.max(2, camPos[1] - Math.max(0, terrain.height(camPos[0], camPos[2]))); wsh.update(camPos, v.set(0, 0, -1).applyQuaternion(cam.quaternion), g, !!ac.car, inside, ac.pos); }
  U.uShOn.value = ac.agl < 160 && U.uSun.value.y > 0.03 && sim.shade > 0.3 ? 1 : 0; if (U.uShOn.value) { shCam.position.copy(root.position).addScaledVector(U.uSun.value, 40); shCam.up.set(0, 0, 1); shCam.lookAt(root.position); shCam.updateMatrixWorld(); U.uShMat.value.multiplyMatrices(shCam.projectionMatrix, shCam.matrixWorldInverse); const vis = model.noShadow.map(o => o.visible); model.noShadow.forEach(o => { o.visible = false; }); const hid = cockpit.g.visible ? cockpit.g.children.filter(o => o.visible && !o.isLight) : []; for (const o of hid) o.visible = false; /* el llum es queda: si se'n va, three.js recalcula tots els materials */ shipM.occ.visible = false; plane.overrideMaterial = white; const en = plane.environment; r.shadowMap.autoUpdate = false; r.setRenderTarget(shRT); r.setClearColor(0, 0); r.clear(); r.render(plane, shCam); plane.overrideMaterial = null; plane.environment = en; r.shadowMap.autoUpdate = true; model.noShadow.forEach((o, i) => { o.visible = vis[i]; }); for (const o of hid) o.visible = true; shipM.occ.visible = !inside && shipNear() < 1500; }
  if (tq && !query && frames % 7 === 0) { query = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, query); query.open = true; }
  r.setClearColor(0, 0); r.setRenderTarget(post.plane); r.clear(); r.render(plane, pcam); // el vehicle primer: tapa el món que queda darrere
  r.setClearColor(0, 1); sky.inv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); if (mir && frames % 3 === 0) { drawMirror(); r.setClearColor(0, 1); } r.setRenderTarget(post.world); r.render(world, cam); rally?.trail.sent(); const ct = sky.clouds(cam, post.world.depthTexture, camPos); 
  const o = post.out.u; o.uExp.value += ((sky.exposure || 1) * (ac.car ? 1.18 + 0.55 * (1 - (sim.shade ?? 1) * (1 - 0.75 * sim.dark)) * (1 - U.uNight.value) : 1 + 0.25 * sim.dark * (1 - U.uNight.value)) - o.uExp.value) * (sim.first ? Math.min(1, dt * 2) : 1); sim.first = true; o.uTime.value = U.uTime.value % 1000; o.uIn.value = inside ? 1 : 0; o.uRain.value = wx.rainHere || 0; o.uSpeed.value = cl(ac.tas / 90, 0.15, 1.4); const gt = ac.g > 5.2 ? cl((ac.g - 5.2) / 4, 0, 1) : ac.g < -1.8 ? -cl((-1.8 - ac.g) / 2, 0, 1) : 0; sim.gv = (sim.gv || 0) + (gt - (sim.gv || 0)) * Math.min(1, dt * (gt ? 0.35 : 0.8)); o.uG.value = inside ? sim.gv : 0; o.uFl.value = U.uFlash.value * 0.5; const jump = Math.hypot(...camV) > 900 || sim.view !== sim.pv; sim.pv = sim.view; post.finish(ct, sim.cw, sim.ch, cam.near, { cam, move: camPos.map((q, i) => q - (sim.pc?.[i] ?? q)), blur: jump || sim.paused ? 0 : 0.55 * Math.min(1, 0.0167 / dt), sun: U.uSun.value, rays: 0.32 * U.uWOn.value }); sim.pc = [...camPos];
  if (query?.open) { gl.endQuery(tq.TIME_ELAPSED_EXT); query.open = false; } else if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(tq.GPU_DISJOINT_EXT)) { const m = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; gpuMs = gpuMs ? gpuMs * 0.8 + m * 0.2 : m; } gl.deleteQuery(query); query = null; }
  if (sim.paused || snd.dead < 0.5) sim.muted = false; else if (snd.dead > 1.5 && !sim.muted && snd.vol > 0) { sim.muted = true; ui.msg(TOUCH ? 'Toca la pantalla per activar el so' : 'Fes clic per activar el so', 5); }
  snd.update(ac, wx, inside, sim.paused, Math.hypot(ac.pos[0] - camPos[0], ac.pos[1] - camPos[1], ac.pos[2] - camPos[2]), [ac.pos[0] - camPos[0], ac.pos[1] - camPos[1], ac.pos[2] - camPos[2]]); ui.hud(dt, ac, wx, sim); ui.place(cam, camPos, sim); ui.drawMap(dt, ac, sim); frames++;
}
function headlights() { const on = ac.car && c.lights && (U.uNight.value > 0.15 || ac.rain > 0.1); U.uHL.value = on ? 0.35 + U.uNight.value * 2.2 : 0; if (!on) return; const p = ac.toWorld(0, 0.68, -ac.K.half[1]), f = ac.fwd, u = 0.045; U.uHP.value.set(p[0] - camPos[0], p[1] - camPos[1], p[2] - camPos[2]); U.uHD.value.set(f[0], f[1] - u, f[2]).normalize(); }
const now10 = () => performance.now() / 10;
// Resolució adaptativa: baixa si el fotograma s'allarga, puja només si la GPU va sobrada.
let late = 0, ceil = 1, ceilT = 0, wait = 12, up = 99, settle = 0;
// La resolució que ha anat bé es recorda per finestra, qualitat i tipus de vehicle: canviar-la talla la imatge un instant.
const scaleKey = () => `${store.q}${ac.car ? 'c' : 'a'}${Math.round(innerWidth * innerHeight * devicePixelRatio ** 2 / 1e6)}`, keep = () => { (store.sc ||= {})[scaleKey()] = +sim.scale.toFixed(3); save(); };
function fresh() { sim.scale = ceil = cl(store.sc?.[scaleKey()] || 1, 0.5, 1); ceilT = ceil < 1 ? 45 : 0; slow = late = tStat = acc = 0; gpuMs = 0; wait = 30; up = 99; settle = 4; resize(); } // sortida nova: la càrrega no compta
function stats(dt) {
  acc += dt; tStat++; if (dt > 0.0225) late++; if (acc < 1) return;
  sim.fps = tStat / acc; const lf = late / tStat; acc = 0; tStat = 0; late = 0; if (document.hidden || terrain.booting) return; up++; if (settle > 0) { settle--; return; }
  if (ceilT > 0 && --ceilT === 0) ceil = Math.min(1, ceil * 1.12); // al cap d'una estona torna a provar més resolució
  // fotogrames tard: inclou el cost de compondre la pantalla, que el temporitzador de la GPU no veu
  const over = gpuMs > 13.5 || lf > 0.1, under = (!gpuMs || gpuMs < 10.8) && lf < 0.04; slow = over ? Math.max(1, slow + 1) : under ? Math.min(-1, slow - 1) : 0;
  if (slow >= (gpuMs > 13.5 ? 2 : 3) && sim.scale > 0.5) { wait = up < 12 ? Math.min(300, wait * 2) : 30; sim.scale = Math.max(0.5, sim.scale * 0.9); ceil = sim.scale; ceilT = wait; slow = 0; up = 99; resize(); keep(); } // si acabava de pujar, triga més a tornar-ho a provar
  else if (slow <= -4 && sim.scale < ceil - 0.01) { sim.scale = Math.min(ceil, sim.scale * 1.1); slow = 0; up = 0; resize(); keep(); }
}
await start(); sim.paused = true; $('menu').hidden = false; sync(); requestAnimationFrame(frame); sim.render = render; sim.post = post; sim.r = r; sim.world = world; sim.scenery = scenery; sim.start = start; sim.store = store; sim.input = input; sim.resume = resume; sim.sky = sky; sim.U = U; sim.choosePlane = choosePlane; sim.act = act; sim.snd = snd; sim.cam = () => camPos;
