import * as THREE from 'three';
import { U, COMMON, ghash } from './glsl.js';
import { toLonLat, lonTile, latTile, tileLat, tileLon, toWorld } from './geo.js';
import { AIRPORTS, PLACES } from './airports.js';
import { cityMesh } from './city.js';
import { depthMat } from './shadow.js';
const N = 64, W = N + 1;
const WIDE = [-4.5, 35.8, 9.0, 46.2];

const VERT = COMMON + /* glsl */`
attribute vec4 nrm; varying vec3 vP, vN; varying vec2 vUv; varying float vH, vCity; uniform vec4 uCity[48];
void main(){
  vUv = uv; vN = nrm.xyz; vec4 w = modelMatrix * vec4(position, 1.); vH = position.y; vCity = 0.;
  if (uNight > .01) for (int i = 0; i < 48; i++) { vec2 d = (w.xz - uCity[i].xy) / uCity[i].z; vCity += exp(-dot(d, d)); }
  w.y -= dot(w.xz, w.xz) / (2. * RE); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = COMMON + ghash + /* glsl */`
uniform sampler2D uMap, uPar; uniform vec4 uPT; uniform float uMix, uFine; varying vec3 vP, vN; varying vec2 vUv; varying float vH, vCity;
vec3 waterN(vec2 p, float d){
  float w = clamp(length(uWind.xz) / 14., .12, 1.6); vec2 dir = uWind.xz * .12; vec3 n = vec3(0.);
  float f1 = 1. / (1. + d * .0012), f2 = 1. / (1. + d * .00022), f3 = 1. / (1. + d * .00003);
  n.xz += (texture2D(uNoise, (p + dir * uTime * 2.) / 23.).xy - .5) * .5 * f1;
  n.xz += (texture2D(uNoise, (p.yx - dir.yx * uTime * 1.3) / 61.).xy - .5) * .7 * f1;
  n.xz += (texture2D(uNoise, (p + dir * uTime * 5.) / 310.).xy - .5) * .8 * f2;
  n.xz += (texture2D(uNoise, (p - dir.yx * uTime * 4.) / 2350.).xy - .5) * .5 * f3;
  n.xz *= w; n.y = 1.; return normalize(n);
}
void main(){
  vec4 t = texture2D(uMap, vUv); if (uMix < 1.) t = mix(texture2D(uPar, vUv * uPT.z + uPT.xy), t, uMix);
  float d = length(vP); vec3 V = vP / d, n = normalize(vN); vec2 wp = vP.xz + uOrg.zw; // coordenades mòdul 65.536 m
  float sh = sunVis(vP, n); vec3 col; float land = smoothstep(.35, .65, t.a);
  vec3 alb = t.rgb * 1.55;
  if (land > 0.) {
    float nr = 1. / (1. + d / 420.);
    if (nr > .06) { // microdetall procedimental a prop del terra
      vec3 a = texture2D(uNoise, wp / 7.3).rgb, b = texture2D(uNoise, wp / 41.).rgb, c = texture2D(uNoise, wp / 1.7).rgb;
      float k = (a.b - .5) * .8 + (b.b - .5) * .7 + (c.b - .5) * .7 * smoothstep(.4, .9, nr); alb *= 1. + k * nr * 1.05;
      n = normalize(n + vec3(a.x - .5, 0., a.y - .5) * .5 * nr);
    }
    if (d < 170.) { // arran de terra la foto no dona prou detall: pedra als talussos, terra i brossa al pla
      float dn = 1. - smoothstep(35., 170., d), st = smoothstep(.86, .66, n.y); vec2 q = vec2(abs(n.x) > abs(n.z) ? wp.y : wp.x, vH);
      vec3 r1 = texture2D(uNoise, q / vec2(3.1, 1.15) + texture2D(uNoise, q / 9.).rg * .25).rgb, r2 = texture2D(uNoise, q / .57).rgb, g1 = mix(texture2D(uNoise, mat2(.8, .6, -.6, .8) * wp / .43).rgb, texture2D(uNoise, mat2(.39, -.92, .92, .39) * wp / .61).rgb, .5) * 1.4 - .2, g2 = texture2D(uNoise, wp.yx / 2.3).rgb;
      float lu = dot(alb, vec3(.3, .55, .15)), gn = smoothstep(.98, 1.12, alb.g / max(alb.r, .01)); lu = mix(lu, .13, .45);
      float cr = smoothstep(.03, .0, abs(r1.b - .5)) * .5; vec3 rock = mix(vec3(1.18, .98, .78), vec3(1.0, .97, .92), r1.g) * lu * (.55 + .75 * r1.b + .5 * (r2.b - .5)) * (1. - cr) * 1.12;
      float tuft = smoothstep(.50, .62, g2.b + (g1.b - .5) * .35); vec3 soil = mix(vec3(1.28, 1.02, .74), vec3(1.08, .99, .82), g2.g) * lu * (.72 + .62 * g1.b), herb = mix(vec3(1.02, .98, .48), vec3(.66, .92, .36), max(gn, g2.r - .2)) * lu * (.45 + .85 * g1.b);
      alb = mix(alb, mix(mix(soil, herb, tuft * .85), rock, st), dn * .82);
      n = normalize(n + (st > .5 ? vec3((r1.x - .5) * .7 + (r2.x - .5) * .5, (r1.y - .5) * .6, (r1.x - r1.y) * .5) : vec3(g1.x - .5, 0., g1.y - .5) * .7 + vec3(g2.x - .5, 0., g2.y - .5) * .4) * dn);
    }
    float sn = smoothstep(uSnow - 90., uSnow + 260., vH + (texture2D(uNoise, wp / 900.).b - .5) * 420. + (n.y - .8) * 500.) * smoothstep(.45, .72, n.y);
    alb = mix(alb, vec3(.86, .9, .96), sn * .93); alb *= 1. - .3 * uWet * (1. - sn);
    float nl = max(dot(n, uSun), 0.), flat_ = max(uSun.y, 0.);
    vec3 L = uSunCol * mix(nl, flat_, .25) * sh + uAmb * (.62 + .45 * n.y) + uSunCol * flat_ * (.07 - .035 * n.y) + uFlash * vec3(.5, .55, .7) + headLight(vP, n) * 2.;
    col = alb * L;
    if (uNight > .01) { // enllumenat urbà
      float lum = dot(t.rgb, vec3(.33)); vec2 c = floor(wp / 26.), f = fract(wp / 26.) - .5; float r = h21(c);
      float pt = smoothstep(.22, .0, length(f + (vec2(r, fract(r * 7.)) - .5) * .5)) * step(.45, r), far = smoothstep(900., 5000., d);
      float ds = texture2D(uNoise, wp / 2900.).b * .6 + texture2D(uNoise, wp / 640.).b * .7; // densitat per barris
      float urb = smoothstep(.12, .75, vCity) * smoothstep(.06, .17, lum) * smoothstep(1.08, .98, t.g / max(t.r, .01)) * smoothstep(.35, .95, ds);
      vec2 w2 = mat2(.707, .707, -.707, .707) * wp / 92. + (texture2D(uNoise, wp / 1700.).rg - .5) * 5.; vec2 c2 = floor(w2), f2 = fract(w2) - .5; float r2 = h21(c2 + 7.); float px = clamp(d / 30000., .07, .3); // punts agrupats, de lluny
      float pf = smoothstep(px, px * .25, length(f2 + (vec2(r2, fract(r2 * 7.)) - .5) * .8)) * step(.5, r2) * (.35 + 1.6 * r2 * r2) * smoothstep(26000., 9000., d);
      col += uNight * urb * mix(vec3(1., .62, .28), vec3(1., .86, .68), step(.75, fract(r * 13.))) * mix(pt * 1.2, .016 + pf * .34, far) * .5;
    }
  }
  if (land < 1.) {
    vec3 wn = waterN(wp, d), R = reflect(V, wn); R.y = abs(R.y) + .015; float c = max(dot(-V, wn), .02), F = .02 + .98 * pow(1. - c, 5.) ; F = mix(F, min(F, .55), smoothstep(200., 9000., d) * clamp(length(uWind.xz) / 12., 0., 1.));
    vec3 H = normalize(uSun - V); float s = max(dot(wn, H), 0.), rough = mix(420., 60., clamp(d / 20000. + length(uWind.xz) * .02, 0., 1.));
    vec3 shallow = t.rgb * 1.5, deep = vec3(.006, .032, .058); float sl = smoothstep(.035, .16, t.g);
    vec3 body = mix(deep, shallow * vec3(.55, 1.05, 1.), sl * .85) * (uAmb * .9 + uSunCol * max(uSun.y, 0.) * .75 * sh);
    float w = length(uWind.xz), fo = texture2D(uNoise, (wp + uWind.xz * uTime * .25) / 37.).b * texture2D(uNoise, wp.yx / 171.).b;
    float foam = smoothstep(.62 - .024 * clamp(w - 6., 0., 14.), .72, fo * 1.75) * smoothstep(6., 13., w) / (1. + d * .00035);
    if (uFine > .5 && d < 7000. && sl > .02) { // rompent: franges d'escuma que entren cap a la platja
      float b = texture2D(uMap, vUv, 3.6).a, bn = texture2D(uNoise, wp / 23.).b, ph = b * 9. - uTime * .34 + bn * 1.7 + texture2D(uNoise, wp / 210.).b * 5.; float cr = pow(.5 + .5 * sin(ph * 2.), 7.), lace = smoothstep(.42, .60, texture2D(uNoise, wp / 5.3 + bn * .1).b * .6 + bn * .45);
      foam = max(foam, smoothstep(.03, .30, b) * sl * clamp(.35 + w * .09, 0., 1.) * max(cr * (.35 + .65 * lace), smoothstep(.40, .62, b) * lace * .8) / (1. + d * .00025));
    }
    vec3 W = body * (1. - F) + skyCol(R) * F + uSunCol * pow(s, rough) * rough * .011 * sh * smoothstep(-.02, .05, uSun.y);
    W = mix(W, (uSunCol * uSun.y * sh + uAmb) * .8, clamp(foam, 0., 1.) * .75); col = mix(W, col, land);
  }
  gl_FragColor = vec4(haze(col, vP), 1.);
}`;

const INST_VERT = COMMON + /* glsl */`
attribute vec4 aP; attribute vec4 aC; varying vec3 vC, vP, vN2; varying float vY; uniform float uKind, uFar;
void main(){
  vec3 o = (modelMatrix * vec4(aP.xyz, 1.)).xyz; float d = length(o), k = 1. - smoothstep(uFar * .7, uFar, d); vec3 p = position, n = normal;
  if (uKind < .5) { p *= vec3(aP.w * .62, aP.w * k, aP.w * .62); vC = mix(vec3(.020, .032, .014), vec3(.058, .072, .030), aC.x); }
  else { float c = cos(aC.x), s = sin(aC.x); p = vec3(p.x * aP.w, p.y * aC.y * k, p.z * aP.w * 1.15); p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz;
    float u = aC.z; vec3 rf = vec3(floor(u / 65536.), floor(mod(u, 65536.) / 256.), mod(u, 256.)) / 255.; rf = pow(rf, vec3(2.2)) * 1.5; vC = normal.y > .3 ? rf : mix(vec3(.42, .36, .29), rf, .25); }
  vY = position.y; vN2 = n; vec3 w = o + p; w.y -= dot(w.xz, w.xz) / (2. * RE) + (1. - k) * 1.; vP = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
  if (k <= 0.) gl_Position = vec4(2., 2., 2., 1.);
}`;
const INST_FRAG = COMMON + /* glsl */`
varying vec3 vC, vP, vN2; varying float vY; uniform float uKind;
void main(){ vec3 n = normalize(vN2); float lf = 1.; if (uKind < .5) { float d = length(vP); if (d < 500.) { vec3 q = vP + vec3(uOrg.z, uCamH, uOrg.w); vec4 a = texture2D(uNoise, (q.xz + q.yy * .7) / 5.3), b = texture2D(uNoise, (q.xz * 1.3 - q.yy) / 1.9); float r = max(0., dot(n, -vP / d)); if (d < 260. && r < .55 * b.b + .12 * a.b - .05) discard; n = normalize(n + (vec3(a.x + b.x, a.b + b.b, a.y + b.y) - 1.) * .9); lf = .62 + .5 * a.b + .28 * b.b; } } float s = cloudShadow(vP) * (uKind < .5 ? worldShadow1(vP + uSun) : worldShadow(vP, n)); vec3 c = vC * (uSunCol * max(dot(n, uSun), 0.) * s + uAmb * (.6 + .4 * n.y)) * (uKind < .5 ? (.45 + .75 * vY) * lf : .6 + .4 * vY) + vC * headLight(vP, n);
  if (uKind < .5) c += vC * uSunCol * .12 * s; else if (uNight > .1) c += step(.5, fract(vY * 3.)) * step(abs(n.y), .3) * vec3(1., .65, .3) * .06 * uNight;
  gl_FragColor = vec4(haze(c, vP), 1.); }`;

export class Terrain {
  constructor(scene, renderer, manifest, quality) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.img12 = new Set(manifest.img12); this.tiles = new Map(); this.queue = new Map(); this.ready = []; this.busy = 0; this.K = quality.lod; this.maxZ = quality.maxZ; this.frame = 0; this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); this.renderer = renderer; this.far = quality.trees;
    const n = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));
    this.workers = Array.from({ length: n }, () => { const w = new Worker(new URL('./tileworker.js', import.meta.url), { type: 'module' }); w.postMessage({ manifest }); w.load = 0; w.onmessage = e => { w.load--; this.busy--; this.ready.push(e.data); }; return w; });
    // índexs i UV compartits
    const uv = new Float32Array((W * W + 4 * W) * 2), idx = [];
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { uv[(j * W + i) * 2] = i / N; uv[(j * W + i) * 2 + 1] = j / N; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * W + i; idx.push(a, a + W, a + W + 1, a, a + W + 1, a + 1); }
    let s = W * W; const sk = (f, flip) => { for (let i = 0; i < W; i++) { const o = f(i); uv[(s + i) * 2] = uv[o * 2]; uv[(s + i) * 2 + 1] = uv[o * 2 + 1]; if (i < N) { const a = f(i), b = f(i + 1), c = s + i, d = s + i + 1; flip ? idx.push(a, c, d, a, d, b) : idx.push(a, d, c, a, b, d); } } s += W; };
    sk(i => i, false); sk(i => (W - 1) * W + i, true); sk(i => i * W, true); sk(i => i * W + W - 1, false);
    this.uv = new THREE.BufferAttribute(uv, 2); this.index = new THREE.BufferAttribute(new Uint16Array(idx), 1);
    this.cities = Array.from({ length: 48 }, () => new THREE.Vector4(1e9, 1e9, 1, 0));
    this.white = new THREE.DataTexture(new Uint8Array([20, 40, 75, 255]), 1, 1); this.white.needsUpdate = true;
    const inst = kind => new THREE.ShaderMaterial({ vertexShader: INST_VERT, fragmentShader: INST_FRAG, uniforms: { ...U, uKind: { value: kind }, uFar: { value: this.far } }, side: THREE.DoubleSide });
    this.mTree = inst(0); this.mHouse = inst(1); for (const m of [this.mTree, this.mHouse]) m.sh = depthMat(INST_VERT, m.uniforms);
    // capçada baixa en triangles: icosaedre irregular amb normals suaus; el fragment hi posa el fullatge
    const crown = det => {
      const g = new THREE.IcosahedronGeometry(0.62, det).attributes.position, id = new Map(), pos = [], nor = [], ix = []; // vèrtexs compartits: 42 en comptes de 240
      for (let i = 0; i < g.count; i++) { const x = g.getX(i), y = g.getY(i), z = g.getZ(i), key = [x, y, z].map(v => Math.round(v * 1e4)).join(); let n = id.get(key); if (n === undefined) { id.set(key, n = id.size); const k = 1 + 0.16 * Math.sin(x * 9.1 + z * 5.3) * Math.cos(y * 7.7 - x * 4.1); pos.push(x * k, 0.56 + y * k * (y > 0 ? 0.78 : 0.62), z * k); nor.push(x / 0.62, y / 0.62 + 0.15, z / 0.62); } ix.push(n); }
      const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); b.setIndex(ix); return b;
    }, tree = crown(1); this.gTree0 = crown(0);
    const house = new THREE.BoxGeometry(1, 1, 1); house.translate(0, 0.42, 0); this.gTree = tree; this.gHouse = house;
    this.roots = []; const z = 6;
    for (let y = Math.floor(latTile(WIDE[3], z)); y <= latTile(WIDE[1], z); y++) for (let x = Math.floor(lonTile(WIDE[0], z)); x <= lonTile(WIDE[2], z); x++) this.roots.push(this.node(z, x, y, null));
    this.center = [0, 0, 0]; this.stats = { shown: 0, tiles: 0 };
  }
  node(z, x, y, parent) {
    const [cx, cz] = toWorld(tileLon(x + 0.5, z), tileLat(y + 0.5, z)), [ex, ez] = toWorld(tileLon(x, z), tileLat(y, z)), rad = Math.hypot(ex - cx, ez - cz);
    const t = { key: `${z}/${x}/${y}`, z, x, y, parent, cx, cz, rad, lo: 0, hi: 1500, state: 0, kids: null, mesh: null, used: 0, noSplit: false, born: 0 };
    t.noSplit = (z >= 7 && z <= 9 && !inside(t, [-1.2, 37.6, 5.6, 43.9])) || (z >= 10 && !inside(t, [-0.15, 38.55, 4.45, 42.95]));
    if (z === 11 && !t.noSplit) { const q = [0, 1, 2, 3].some(k => this.img12.has(`${x * 2 + (k & 1)}/${y * 2 + (k >> 1)}`)); if (!q) t.noSplit = true; }
    if (z === 10 && !t.noSplit) { let any = false; for (let a = 0; a < 16 && !any; a++) any = this.img12.has(`${x * 4 + (a & 3)}/${y * 4 + (a >> 2)}`); if (!any) t.noSplit = true; }
    this.tiles.set(t.key, t); return t;
  }
  request(t, prio) { if (t.state === 0) { t.state = 1; this.queue.set(t.key, t); } t.prio = prio; }
  // arbres dels trams de ral·li: es guarden perquè un tram creat més tard també els trobi
  veg(k, a) { const m = this.vegs ||= new Map(); if (a) m.set(k, a); else m.delete(k); for (const f of this.onVeg || []) f(k, a); }
  update(cam, frustum, dt, rear) {
    this.frame++; this.center = cam; const vis = this.shown = []; this.cam = cam; this.rear = rear; this.back = []; this.leaf = [];
    this.want = 0;
    for (const r of this.roots) this.visit(r, frustum, vis);
    // peticions per prioritat
    if (this.queue.size && this.busy < this.workers.length * 2) {
      const list = [...this.queue.values()].filter(t => { if (t.used < this.frame - 40) { t.state = 0; this.queue.delete(t.key); return false; } return true; }).sort((a, b) => a.prio - b.prio);
      for (const t of list) { if (this.busy >= this.workers.length * 2) break; const w = this.workers.reduce((a, b) => (b.load < a.load ? b : a)); w.load++; this.busy++; t.state = 2; this.queue.delete(t.key); w.postMessage({ key: t.key, z: t.z, x: t.x, y: t.y }); }
    }
    // com a molt dues pujades a la GPU per fotograma: sense estrebades
    const quota = this.booting ? 12 : 2; for (let i = 0; i < quota && this.ready.length; i++) { const r = this.ready.shift(); this.accept(r); if (r.city && !this.booting) break; }
    for (const t of this.tiles.values()) if (t.mesh) t.mesh.visible = false;
    vis.sort((a, b) => a.d - b.d); let rank = -1; // de prop a lluny: la GPU descarta el que queda tapat
    for (const t of vis) {
      const m = t.mesh; m.renderOrder = rank += 0.001; if (t.extra) for (const e of t.extra) e.renderOrder = e.city ? rank - 0.0005 : rank; m.visible = true; m.position.set(t.cx - cam[0], -cam[1], t.cz - cam[2]);
      if (t.mix < 1) { t.mix = Math.min(1, t.mix + dt * 1.8); m.material.uniforms.uMix.value = t.mix; }
      if (t.extra) for (const e of t.extra) { e.visible = e.city || this.far > 0; if (e.lod) e.geometry = e.lod[t.d < 350 ? 0 : 1]; }
    }
    for (const t of this.back) { t.mesh.position.set(t.cx - cam[0], -cam[1], t.cz - cam[2]); if (t.mix < 1) { t.mix = 1; t.mesh.material.uniforms.uMix.value = 1; } }
    if (this.frame % 30 === 0) this.evict();
    PLACES.forEach((p, i) => { if (i < 48) this.cities[i].set(p.x - cam[0], p.z - cam[2], p.r * 1.25, 0); });
    this.stats.shown = vis.length; this.stats.tiles = this.tiles.size;
  }
  // ensenya les rajoles del darrere mentre es dibuixa el mirall
  swap(on) { for (const t of this.back) t.mesh.visible = on; for (const t of this.shown) t.mesh.visible = !on || this.rear.intersectsSphere(S.set(P.copy(t.mesh.position).setY(P.y + (t.lo + t.hi) / 2), t.rad + 300)); }
  dist(t) { const dx = Math.max(0, Math.abs(t.cx - this.cam[0]) - t.rad * 0.71), dz = Math.max(0, Math.abs(t.cz - this.cam[2]) - t.rad * 0.71), dy = Math.max(0, this.cam[1] - t.hi); return Math.sqrt(dx * dx + dy * dy + dz * dz); }
  visit(t, fr, out) {
    t.used = this.frame; const d = this.dist(t); t.d = d;
    if (t.state === 0) this.request(t, d / t.rad - (6 - t.z) * 0); else if (t.state === 1) t.prio = d / t.rad;
    if (t.state !== 3) { this.want++; return false; }
    if (d < this.K * t.rad * 1.41 && !t.noSplit && t.z < (this.stage && this.stage.near(t.cx, t.cz, t.rad + 300) ? 18 : this.maxZ)) {
      if (!t.kids) t.kids = [0, 1, 2, 3].map(k => this.node(t.z + 1, t.x * 2 + (k & 1), t.y * 2 + (k >> 1), t));
      let ok = true; for (const k of t.kids) { k.used = this.frame; if (k.state < 3) { ok = false; k.d = this.dist(k); this.request(k, k.d / k.rad); this.want++; } else if (k.state === 4) { ok = false; } }
      if (ok) { for (const k of t.kids) this.visit(k, fr, out); return true; }
    }
    const dx = t.cx - this.cam[0], dz = t.cz - this.cam[2], drop = (dx * dx + dz * dz) / 12742000;
    S.center.set(dx, (t.lo + t.hi) / 2 - this.cam[1] - drop, dz); S.radius = Math.hypot(t.rad, (t.hi - t.lo) / 2) + 40;
    this.leaf.push(t); if (fr.intersectsSphere(S)) out.push(t); else if (this.rear?.intersectsSphere(S) && d < 9000) this.back.push(t); return true;
  }
  accept(r) {
    const t = this.tiles.get(r.key); if (!t) { r.bitmap?.close(); return; }
    if (r.error || r.empty) { t.state = 4; if (r.error) console.warn('rajola', r.key, r.error); if (t.parent) t.parent.noSplit = true; return; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(r.pos, 3)); g.setAttribute('nrm', new THREE.BufferAttribute(r.nor, 4, true)); g.setAttribute('uv', this.uv); g.setIndex(this.index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r.rad + 4000);
    for (const k of ['position', 'nrm']) g.attributes[k].onUpload(function () { this.array = null; });
    const tex = new THREE.Texture(r.bitmap); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = this.aniso; tex.needsUpdate = true; tex.onUpdate = () => { r.bitmap.close(); tex.onUpdate = null; };
    const p = t.parent, par = p?.tex, m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...U, uCity: { value: this.cities }, uMap: { value: tex }, uPar: { value: par || this.white }, uPT: { value: new THREE.Vector4((t.x & 1) / 2, (t.y & 1) / 2, 0.5, 0) }, uMix: { value: par && !this.booting ? 0 : 1 }, uFine: { value: t.z >= 13 ? 1 : 0 } } });
    if (r.veg) this.veg(t.key, r.veg); t.mix = m.uniforms.uMix.value; t.tex = tex; t.heights = r.heights; t.lo = r.lo; t.hi = r.hi; t.state = 3; if (r.leaf) t.noSplit = true;
    const mesh = t.mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; this.group.add(mesh); this.renderer.initTexture(tex);
    if (r.city) { t.hi += 90; t.top = r.city.top; this.onTile?.(); t.extra = [cityMesh(t, r.city, tex, new THREE.Vector4(...r.city.m), 11000)]; mesh.add(t.extra[0]); }
    if (r.trees?.length || r.houses?.length) {
      t.extra ||= [];
      const add = (base, mat, arr, st, f, kind) => { const n = arr.length / st; if (!n) return; const ig = new THREE.InstancedBufferGeometry(); ig.index = base.index; ig.setAttribute('position', base.attributes.position); ig.setAttribute('normal', base.attributes.normal); const A = new Float32Array(n * 4), B = new Float32Array(n * 4); for (let i = 0; i < n; i++) f(arr, i * st, A, B, i * 4); ig.setAttribute('aP', new THREE.InstancedBufferAttribute(A, 4)); ig.setAttribute('aC', new THREE.InstancedBufferAttribute(B, 4)); ig.instanceCount = n; ig.boundingSphere = g.boundingSphere; const q = new THREE.Mesh(ig, mat); q.frustumCulled = false; q.kind = kind; q.sh = mat.sh; mesh.add(q); t.extra.push(q); if (!kind) { const lo = new THREE.InstancedBufferGeometry(); lo.index = this.gTree0.index; for (const k of ['position', 'normal']) lo.setAttribute(k, this.gTree0.attributes[k]); for (const k of ['aP', 'aC']) lo.setAttribute(k, ig.attributes[k]); lo.instanceCount = n; lo.boundingSphere = g.boundingSphere; q.lod = [ig, lo]; q.geometry = lo; } };
      add(this.gTree, this.mTree, r.trees, 5, (a, i, A, B, o) => { A[o] = a[i]; A[o + 1] = a[i + 1]; A[o + 2] = a[i + 2]; A[o + 3] = a[i + 3]; B[o] = a[i + 4]; }, 0);
      add(this.gHouse, this.mHouse, r.houses, 8, (a, i, A, B, o) => { A[o] = a[i]; A[o + 1] = a[i + 1]; A[o + 2] = a[i + 2]; A[o + 3] = a[i + 3]; B[o] = a[i + 5]; B[o + 1] = a[i + 4]; B[o + 2] = a[i + 6]; }, 1);
    }
  }
  evict() {
    let live = 0; for (const t of this.tiles.values()) if (t.state === 3) live++;
    if (live < 330) return;
    const old = [...this.tiles.values()].filter(t => t.z > 7 && t.used < this.frame - 90 && !t.kids).sort((a, b) => a.used - b.used);
    for (const t of old) {
      if (live < 300) break; const p = t.parent; if (!p?.kids || p.kids.some(k => k.used >= this.frame - 90 || k.kids || k.state === 2)) continue;
      for (const k of p.kids) { if (k.z === 16) this.veg(k.key, null); if (k.mesh) { for (const e of k.extra || []) { if (e.lod) for (const l of e.lod) l.dispose(); else e.geometry.dispose(); if (e.city) e.material.dispose(); } k.mesh.geometry.dispose(); k.mesh.material.dispose(); k.tex.dispose(); this.group.remove(k.mesh); live--; } this.queue.delete(k.key); this.tiles.delete(k.key); } p.kids = null;
    }
  }
  // Altura exacta de la malla més detallada carregada en un punt.
  height(x, z) {
    let t = this.last; const [lon, lat] = toLonLat(x, z), X = lonTile(lon, 20), Y = latTile(lat, 20);
    const holds = q => q && q.state === 3 && Math.floor(X / 2 ** (20 - q.z)) === q.x && Math.floor(Y / 2 ** (20 - q.z)) === q.y;
    if (!holds(t) || !this.tiles.has(t.key)) { t = this.roots.find(holds); if (!t) return 0; }
    while (t.kids) { const k = t.kids.find(holds); if (!k) break; t = k; }
    this.last = t; const s = 2 ** (20 - t.z), a = (X / s - t.x) * N, b = (Y / s - t.y) * N, i = Math.min(N - 1, a | 0), j = Math.min(N - 1, b | 0), f = a - i, g = b - j, H = t.heights, o = j * W + i;
    return f + g > 1 && f > g || f >= g ? H[o] + (H[o + 1] - H[o]) * f + (H[o + W + 1] - H[o + 1]) * g : H[o] + (H[o + W] - H[o]) * g + (H[o + W + 1] - H[o + W]) * f;
  }
  // Cota de la teulada en un punt (o −1e4 si no hi ha cap edifici).
  roof(x, z) { this.height(x, z); const t = this.last; if (!t?.top?.length) return -1e4; const [lon, lat] = toLonLat(x, z), a = (lonTile(lon, t.z) - t.x) * 128, b = (latTile(lat, t.z) - t.y) * 128; return a >= 0 && b >= 0 && a < 128 && b < 128 ? t.top[(b | 0) * 128 + (a | 0)] : -1e4; }
  get loading() { return this.want; }
}
const S = new THREE.Sphere(), P = new THREE.Vector3();
function inside(t, [w, s, e, n]) { return tileLon(t.x + 1, t.z) > w && tileLon(t.x, t.z) < e && tileLat(t.y + 1, t.z) < n && tileLat(t.y, t.z) > s; }
export { AIRPORTS };
