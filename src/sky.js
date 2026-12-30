import * as THREE from 'three';
import { U, COMMON, ghash } from './glsl.js';
import { MAP_N } from './weather.js';
const FS = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }';
export const fsTri = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; })();
export function pass(frag, uniforms, o = {}) {
  const m = new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...o }), s = new THREE.Scene(), q = new THREE.Mesh(fsTri, m); q.frustumCulled = false; s.add(q); return { m, s, u: uniforms, q };
}
const cam0 = new THREE.Camera();
export const draw = (r, p, rt) => { r.setRenderTarget(rt); r.render(p.s, cam0); };
export const hdr = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });

// --- LUT del cel: dispersió simple Rayleigh+Mie+ozó amb aproximació de la múltiple
const ATM = /* glsl */`
precision highp float; varying vec2 vUv; uniform float uCamH, uMie, uGray, uDim; uniform vec3 uSun; const float PI = 3.14159265, R0 = 6360000., R1 = 6440000.;
const vec3 bR = vec3(5.8e-6, 13.5e-6, 33.1e-6), bO = vec3(.65e-6, 1.88e-6, .085e-6);
float hit(vec3 o, vec3 d, float r){ float b = dot(o, d), c = dot(o, o) - r * r, q = b * b - c; return q < 0. ? -1. : -b + sqrt(q); }
float hitG(vec3 o, vec3 d){ float b = dot(o, d), c = dot(o, o) - R0 * R0, q = b * b - c; return (q < 0. || b > 0.) ? -1. : -b - sqrt(q); }
vec3 dens(float h){ return vec3(exp(-h / 8000.), exp(-h / 1300.), max(0., 1. - abs(h - 25000.) / 15000.)); }
vec3 trans(vec3 p, vec3 d){ float L = hit(p, d, R1) / 7.; vec3 a = vec3(0.); for (int i = 0; i < 7; i++) a += dens(length(p + d * L * (float(i) + .5)) - R0); a *= L; float g = hitG(p, d); float sh = g > 0. ? 0. : 1.; return sh * exp(-(bR * a.x + uMie * 1.1 * a.y + bO * a.z)); }
void main(){
  float az = vUv.x * PI, sv = vUv.y * 2. - 1., el = sign(sv) * sv * sv * PI * .5; vec3 s = vec3(cos(asin(uSun.y)), uSun.y, 0.);
  vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az)), o = vec3(0., R0 + max(uCamH, 5.), 0.);
  float L = hit(o, d, R1), g = hitG(o, d); if (g > 0.) L = g; float mu = dot(d, s), pR = 3. / (16. * PI) * (1. + mu * mu), gg = .78, pM = 3. / (8. * PI) * (1. - gg * gg) * (1. + mu * mu) / ((2. + gg * gg) * pow(1. + gg * gg - 2. * gg * mu, 1.5));
  vec3 T = vec3(1.), C = vec3(0.); float t0 = 0.;
  for (int i = 0; i < 28; i++) { float t1 = L * pow(float(i + 1) / 28., 2.), dt = t1 - t0, t = t0 + dt * .5; t0 = t1; vec3 p = o + d * t; vec3 q = dens(length(p) - R0) ; vec3 sR = bR * q.x; float sM = uMie * q.y; vec3 ext = sR + sM * 1.1 + bO * q.z;
    vec3 Ts = trans(p, s), a = exp(-ext * dt); vec3 S = Ts * (sR * pR + sM * pM) + (sR + sM * .8) * .085 * (trans(p, normalize(s + vec3(0., .35, 0.))) * .8 + Ts * .2) * smoothstep(-.18, .15, s.y);
    C += T * S * (1. - a) / max(ext, 1e-9); T *= a; }
  C *= 21.; float lum = dot(C, vec3(.25, .6, .15)); C = mix(C, vec3(lum) * vec3(.9, .97, 1.06), uGray) * uDim; C += vec3(.0011, .0018, .0036) * (1. - smoothstep(-.2, 0., s.y)) ;
  gl_FragColor = vec4(C, 1.);
}`;
// Transmitància solar aproximada (CPU) per a la llum directa.
export function sunTrans(h, sinEl, mie) {
  const R = 6360000; const od = [0, 0, 0], L0 = 120000, n = 40; if (sinEl < -0.12) return [0, 0, 0]; let c = Math.sqrt(1 - sinEl * sinEl); const y0 = R + Math.max(5, h); let t0 = 0; const Lm = Math.min(9e5, L0 / Math.max(0.05, sinEl + 0.06));
  for (let i = 0; i < n; i++) { const t1 = Lm * ((i + 1) / n) ** 2, t = (t0 + t1) / 2, dt = t1 - t0; t0 = t1; const a = Math.hypot(c * t, y0 + sinEl * t) - R; if (a < -200) return [0, 0, 0]; od[0] += Math.exp(-a / 8000) * dt; od[1] += Math.exp(-a / 1300) * dt; od[2] += Math.max(0, 1 - Math.abs(a - 25000) / 15000) * dt; }
  return [[5.8e-6, 0.65e-6], [13.5e-6, 1.88e-6], [33.1e-6, 0.085e-6]].map(([r, o]) => Math.exp(-(r * od[0] + mie * 1.1 * od[1] + o * od[2])));
}

const DOME = COMMON + ghash + /* glsl */`
varying vec2 vUv; uniform mat4 uInv; uniform float uCirrus; uniform vec3 uMoon; uniform mat3 uStar;
void main(){
  vec4 q = uInv * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize(q.xyz); vec3 c = skyCol(d);
  float m = dot(d, uSun); vec3 disc = uSunCol * smoothstep(.99998, .999985, m) * 260. ; vec3 glow = uSunCol * (.28 * pow(max(m, 0.), 1800.) + .035 * pow(max(m, 0.), 90.));
  float ci = 0.;
  if (d.y > .01) { float H = 9500. - uCamH; if (H > 0.) { vec2 p = d.xz / (d.y + .035) * H + uOrg.xy - uCOff * .6; float a = texture2D(uNoise, p * vec2(1., .32) / 52000.).b, b = texture2D(uNoise, (p.yx + a * 5000.) * vec2(.5, 1.) / 17000.).b, e = texture2D(uNoise, p / 5200.).b;
    ci = smoothstep(1.02 - uCirrus * .75, 1.55 - uCirrus * .5, a * .95 + b * .6 + e * .16) * smoothstep(.01, .16, d.y) * .75; } }
  if (uNight > .02 && d.y > 0.) { vec3 r = uStar * d; vec3 k = r * 210., ic = floor(k), f = fract(k) - .5; float h = h21(ic.xy + ic.z * 17.3); if (h > .9955) c += uNight * (1. - ci) * smoothstep(.36, .0, length(f)) * (.02 + .3 * pow(fract(h * 991.), 6.)) * mix(vec3(1., .85, .7), vec3(.8, .9, 1.), fract(h * 77.)) * smoothstep(0., .2, d.y);
    float mw = texture2D(uNoise, r.xy * .4).b * exp(-pow(r.z * 3.2, 2.)); c += uNight * mw * .003 * vec3(.8, .9, 1.1); }
  float mo = dot(d, uMoon); c += smoothstep(.99995, .99997, mo) * vec3(.9, .93, 1.) * (.12 + .5 * uNight) * (.7 + .5 * texture2D(uNoise, d.xz * 9.).b);
  vec3 cc = uSunCol * (.16 + .5 * pow(max(m, 0.), 8.)) + uAmb * .75; c = mix(c + disc * (1. - ci) + glow, cc, ci); c += uFlash * vec3(.18, .2, .28);
  gl_FragColor = vec4(c, 1.);
}`;

const NOISE3 = /* glsl */`
precision highp float; varying vec2 vUv; uniform float uZ;
vec3 h3(vec3 p, float n){ p = mod(p, n); p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
float gr(vec3 p, float n){ vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float r = 0.; for (int k = 0; k < 8; k++) { vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)); vec3 g = h3(i + o, n) * 2. - 1.; vec3 w = mix(1. - u, u, o); r += w.x * w.y * w.z * dot(g, f - o); } return r; }
float wo(vec3 p, float n){ vec3 i = floor(p), f = fract(p); float d = 1.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 o = vec3(float(x), float(y), float(z)); vec3 q = o + h3(i + o, n) - f; d = min(d, dot(q, q)); } return 1. - sqrt(d); }
void main(){ vec3 p = vec3(vUv, uZ); float a = 0., m = 1.; for (int i = 0; i < 5; i++) { float f = 4. * exp2(float(i)); a += m * gr(p * f, f); m *= .55; } a = clamp(a * .62 + .5, 0., 1.);
  float w1 = wo(p * 4., 4.) * .625 + wo(p * 8., 8.) * .25 + wo(p * 16., 16.) * .125, w2 = wo(p * 8., 8.) * .6 + wo(p * 16., 16.) * .28 + wo(p * 32., 32.) * .12;
  gl_FragColor = vec4(clamp((a - (1. - w1) * .62) / (1. - (1. - w1) * .62) * 1.0 + .0, 0., 1.), w1, w2, a); }`;

const CLOUD = COMMON + /* glsl */`
varying vec2 vUv; uniform sampler2D tDepth, tPrev; uniform sampler3D uVol; uniform mat4 uInv, uPrevVP; uniform vec3 uMove; uniform float uNear, uFarP, uFrame, uDens, uRain, uKeep; uniform vec2 uRes;
const vec2 blue = vec2(.7548776, .5698402);
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float alt(vec3 p){ return p.y + uCamH + dot(p.xz, p.xz) / (2. * RE); }
float shape(vec3 p, float a, float c, bool fine){
  float h = (a - uCBase) / (uCTop - uCBase); if (h < 0. || h > 1.) return 0.; float tall = smoothstep(3500., 5500., uCTop - uCBase); vec3 q = vec3(p.x + uOrg.x - uCOff.x, a, p.z + uOrg.y - uCOff.y);
  if (tall > 0.) { vec2 m = textureLod(uVol, q / vec3(9500., 7000., 9500.), 0.).rg; float b = textureLod(uVol, q / 2900., 0.).r; c = clamp(c * 1.15 + tall * ((m.x - .5) * 1.1 + (b - .5) * .75 - .12 - .25 * h), 0., 1.); if (c <= 0.) return 0.; }
  float top = mix(mix(.38, .3, tall), 1., mix(c, smoothstep(.15, .7, c), tall)); float g = smoothstep(0., mix(.07, .02, tall), h) * (1. - smoothstep(top * mix(.55, .86, tall), top, h)); c = min(1., c * (1. + tall * 1.1 * smoothstep(.72, .9, h) * step(.5, c)));
  float sc = clamp((uCTop - uCBase) * 2.6, 2600., 9000.);
  float n = textureLod(uVol, q / sc, 0.).r; float cc = clamp(c * 1.25, 0., 1.); float d = clamp((n * .75 + .42) * g - (1. - cc) * .78, 0., 1.) / .5; if (d <= 0.) return 0.; d = min(d, 1.);
  if (fine) { float e = textureLod(uVol, q / (min(sc, 5200.) * .19) + vec3(0., -uTime * .004, 0.), 0.).b; d = clamp(d - (1. - d) * mix(1. - e, e, clamp(h * 4., 0., 1.) * .35) * .95, 0., 1.); }
  return d * mix(.55, 1.25, h);
}
float light(vec3 p, float a, float L){ float s = 0., st = L; float t = st * .5; for (int i = 0; i < 5; i++) { vec3 q = p + uSun * t; float c = coverAt(q.xz); if (c > 0.) s += shape(q, a + uSun.y * t, c, false) * st; st *= 1.7; t += st * .8; } return s; }
float hg(float m, float g){ return (1. - g * g) / (4. * PI * pow(1. + g * g - 2. * g * m, 1.5)); }
void main(){
  vec4 q = uInv * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize(q.xyz); float z = texture2D(tDepth, vUv).r;
  vec4 vq = uInv * vec4(vUv * 2. - 1., z * 2. - 1., 1.); float maxT = z >= 1. ? 1e9 : length(vq.xyz / vq.w);
  // intersecció amb les capes, amb la curvatura terrestre: y + y'·t + t²·(1−y'²)/2R
  float lo = uRain > .02 ? 0. : uCBase, hi = uCTop, k = max(1e-9, (1. - d.y * d.y) / (2. * RE)); float t0 = 0., t1 = min(maxT, 90000.);
  float a0 = uCamH, disL = d.y * d.y - 4. * k * (a0 - lo), disH = d.y * d.y - 4. * k * (a0 - hi);
  if (a0 > hi) { if (disH < 0. || d.y > 0.) { gl_FragColor = vec4(0.); return; } t0 = (-d.y - sqrt(disH)) / (2. * k); if (disL > 0.) t1 = min(t1, (-d.y - sqrt(disL)) / (2. * k)); else t1 = min(t1, (-d.y + sqrt(disH)) / (2. * k)); }
  else { t1 = min(t1, (-d.y + sqrt(max(disH, 0.))) / (2. * k)); if (a0 < lo) t0 = (-d.y + sqrt(max(disL, 0.))) / (2. * k); else if (d.y < 0. && disL > 0.) t1 = min(t1, (-d.y - sqrt(disL)) / (2. * k)); }
  if (t1 <= t0 && z < 1.) { gl_FragColor = vec4(0., 0., 0., -1.); return; } // tapat per una cosa propera: marca a = -1
  vec4 res = vec4(0.); float tm = min(t0 + 3000., 60000.);
  if (t1 > t0) {
    float jit = fract(ign(gl_FragCoord.xy) + uFrame * .61803399), T = 1., tw = 0., wt = 0.; vec3 C = vec3(0.); float mu = dot(d, uSun);
    float ph = mix(hg(mu, .72), hg(mu, -.22), .42) * 1.15 + .055; vec3 amb = uAmb * 1.05 + uFlash * vec3(1.6, 1.8, 2.6);
    float len = t1 - t0, base = clamp(len / 60., 45., 420.), t = t0 + base * jit; float ex = .032 * uDens;
    for (int i = 0; i < 84; i++) {
      if (t > t1 || T < .015) break; vec3 p = d * t; float a = alt(p), c = coverAt(p.xz), st = max(base, t * .011);
      if (c > .001) {
        if (a < uCBase) { if (uRain > .02) { float r = uRain * smoothstep(.1, .7, c) * .00042 * (.6 + .8 * texture2D(uNoise, (p.xz + uOrg.xy + a * .12) / 1900.).b); float al = 1. - exp(-r * st); C += T * al * (amb * .75 + uSunCol * .02); tw += T * al * t; wt += T * al; T *= 1. - al; } }
        else { float s = shape(p, a, c, t < 32000.); if (s > .004) { if (t < 9000.) st *= .55; float od = light(p, a, 65. + (uCTop - uCBase) * .02) * ex * .62, h = (a - uCBase) / (uCTop - uCBase);
          vec3 sun = uSunCol * PI * (exp(-od) * ph * 2.1 + exp(-od * .22) * .085 + exp(-od * .06) * .022); sun *= mix(1., 1. - exp(-s * 5.), .45 * (1. - max(mu, 0.)));
          vec3 L = sun + amb * mix(.42, 1.15, clamp(h * 1.3, 0., 1.)); float al = 1. - exp(-s * ex * st); C += T * al * L; tw += T * al * t; wt += T * al; T *= 1. - al; } else st *= 1.35; }
      } else st *= 1.7;
      t += st;
    }
    float A = 1. - T; if (wt > 0.) { tm = tw / wt; vec3 P = d * tm; vec3 cc = C / max(A, 1e-4); cc = haze(cc, P); float fade = 1. - smoothstep(52000., 88000., tm); res = vec4(cc * A * fade, A * fade); }
  }
  vec4 pc = uPrevVP * vec4(d * tm + uMove, 1.); vec2 pu = pc.xy / pc.w * .5 + .5;
  if (pc.w > 0. && all(greaterThan(pu, vec2(0.))) && all(lessThan(pu, vec2(1.)))) { vec4 h = texelFetch(tPrev, ivec2(pu * vec2(textureSize(tPrev, 0))), 0); if (h.a >= 0.) { vec4 g = texture2D(tPrev, pu); res = mix(res, g.a < h.a - .25 ? h : max(g, 0.), uKeep); } }
  gl_FragColor = res;
}`;

export function makeNoise2D(n = 256) {
  const h = new Float32Array(n * n), R = new Float32Array(n * n).map(() => Math.random());
  for (const [f, a] of [[6, 0.45], [13, 0.3], [29, 0.22], [61, 0.16], [127, 0.1]]) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n * f, y = j / n * f, X = x | 0, Y = y | 0; let u = x - X, v = y - Y; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const g = (p, q) => R[((q % f) * 131 + (p % f) * 7 + f * 977) % (n * n)]; h[j * n + i] += a * ((g(X, Y) * (1 - u) + g(X + 1, Y) * u) * (1 - v) + (g(X, Y + 1) * (1 - u) + g(X + 1, Y + 1) * u) * v); }
  let lo = 9, hi = -9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const d = new Uint8Array(n * n * 4), at = (i, j) => (h[((j + n) % n) * n + (i + n) % n] - lo) / (hi - lo);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = (j * n + i) * 4; d[o] = Math.max(0, Math.min(255, 127.5 - (at(i + 1, j) - at(i - 1, j)) * 900)); d[o + 1] = Math.max(0, Math.min(255, 127.5 - (at(i, j + 1) - at(i, j - 1)) * 900)); d[o + 2] = at(i, j) * 255; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export class Sky {
  constructor(renderer, scene, weather) {
    this.r = renderer; this.lut = hdr(192, 128); U.uSky.value = this.lut.texture; U.uNoise.value = makeNoise2D();
    this.lutPass = pass(ATM, { uCamH: U.uCamH, uSun: U.uSun, uMie: { value: 4e-6 }, uGray: { value: 0 }, uDim: { value: 1 } });
    const m = new THREE.DataTexture(weather.map, MAP_N, MAP_N); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.minFilter = m.magFilter = THREE.LinearFilter; m.needsUpdate = true; U.uCMap.value = m;
    const inv = this.inv = { value: new THREE.Matrix4() }; this.moon = { value: new THREE.Vector3(0, -1, 0) };
    this.dome = pass(DOME, { ...U, uInv: inv, uCirrus: { value: 0.3 }, uMoon: this.moon, uStar: { value: new THREE.Matrix3() } }, { depthTest: true, depthFunc: THREE.LessEqualDepth }); this.dome.q.renderOrder = 50; scene.add(this.dome.q);
    // volum de soroll 3D, calculat una vegada a la GPU
    const S = 96, vol = this.vol = new THREE.WebGL3DRenderTarget(S, S, S, { depthBuffer: false }); vol.texture.wrapS = vol.texture.wrapT = vol.texture.wrapR = THREE.RepeatWrapping; vol.texture.minFilter = vol.texture.magFilter = THREE.LinearFilter;
    const np = pass(NOISE3, { uZ: { value: 0 } }); for (let i = 0; i < S; i++) { np.u.uZ.value = (i + 0.5) / S; renderer.setRenderTarget(vol, i); renderer.render(np.s, cam0); }
    this.cloud = pass(CLOUD, { ...U, uInv: inv, tDepth: { value: null }, tPrev: { value: null }, uVol: { value: vol.texture }, uPrevVP: { value: new THREE.Matrix4() }, uMove: { value: new THREE.Vector3() }, uNear: { value: 1 }, uFarP: { value: 1 }, uFrame: { value: 0 }, uDens: { value: 1 }, uRain: { value: 0 }, uKeep: { value: 0.88 }, uRes: { value: new THREE.Vector2() } });
    this.a = hdr(2, 2); this.b = hdr(2, 2); this.vp = new THREE.Matrix4(); this.frame = 0; this.prev = [0, 0, 0];
    // reflexos: cel + terra a baixa resolució → PMREM
    this.pm = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); this.gnd = { value: new THREE.Color() };
    const em = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { ...U, uGnd: this.gnd }, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: COMMON + 'varying vec3 vD; uniform vec3 uGnd; void main(){ vec3 d = normalize(vD); vec3 s = skyCol(vec3(d.x, max(d.y, .01), d.z)); float n = texture2D(uCMap, d.xz * .3 + .5).r; s = mix(s, uAmb * 1.3 + uSunCol * .22, smoothstep(1.02 - uCov, 1.2 - uCov, n) * smoothstep(.0, .25, d.y) * .8); vec3 g = uGnd * (.7 + .6 * texture2D(uNoise, d.xz * 1.7).b); gl_FragColor = vec4(mix(s, mix(s, g, smoothstep(0., .35, -d.y) * .75 + .25), smoothstep(.0, -.03, d.y)), 1.); }' });
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), em)); this.envT = 0; this.sun = [0, 0, 0];
  }
  size(w, h) { this.a.setSize(w, h); this.b.setSize(w, h); this.reset = true; }
  // hora solar local (h), dia de l'any, posició → direcció del sol i colors
  update(hour, day, lonlat, camH, w, cover, target) {
    const D = Math.PI / 180, dec = -23.44 * D * Math.cos(2 * Math.PI * (day + 10) / 365.25), B = 2 * Math.PI * (day - 81) / 364, eot = (9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B)) / 60;
    const ha = (hour - 1 + lonlat[0] / 15 + eot - 12) * 15 * D, la = lonlat[1] * D, dst = 0;
    const dir = (h, dc, o) => o.set(-Math.cos(dc) * Math.sin(h), Math.sin(la) * Math.sin(dc) + Math.cos(la) * Math.cos(dc) * Math.cos(h), -(Math.cos(la) * Math.sin(dc) - Math.sin(la) * Math.cos(dc) * Math.cos(h))).normalize();
    dir(ha + dst, dec, U.uSun.value); dir(ha + 2.6, -dec * 0.8, this.moon.value); const sy = U.uSun.value.y; this.sunY = sy;
    const mie = 2.2e-6 + 1.1e-4 / w.vis, gray = Math.min(0.92, Math.max(0, w.cov - 0.45) * 1.7) * (camH > w.top ? 0.1 : 1); this.lutPass.u.uMie.value = mie; this.lutPass.u.uGray.value += (gray - this.lutPass.u.uGray.value) * 0.05;
    const tr = sunTrans(camH, sy, mie), night = THREE.MathUtils.smoothstep(-sy, 0.02, 0.2); U.uNight.value = night;
    const over = Math.max(0, w.cov - 0.55) / 0.45, below = 1 - THREE.MathUtils.smoothstep(camH, w.top * 0.8, w.top + 200), st = (w.storm || 0) * below, dim = camH < w.top ? 1 - 0.35 * over - 0.3 * st : 1; this.lutPass.u.uDim.value = 1 - 0.62 * st;
    U.uSunCol.value.setRGB(...tr.map((v, i) => v * [2.25, 2.2, 2.15][i] * (1 - 0.45 * st))); if (night > 0.6 && this.moon.value.y > 0) { }
    const el = Math.max(0, sy), am = THREE.MathUtils.smoothstep(sy, -0.12, 0.35);
    const a0 = [0.10 + 0.16 * el, 0.155 + 0.2 * el, 0.27 + 0.24 * el], g = (a0[0] + a0[1] + a0[2]) / 3 * (1.35 - 0.45 * over * (camH < w.top ? 1 : 0)), mixG = Math.min(1, w.cov * 1.1);
    U.uAmb.value.setRGB(...a0.map(c => (c + (g - c) * mixG) * am * dim + [0.004, 0.0062, 0.0115][a0.indexOf(c)] * night * (this.moon.value.y > 0 ? 1.7 : 1)));
    U.uCov.value = w.cov; U.uCBase.value = w.base; U.uCTop.value = Math.max(w.base + 150, w.top); U.uSnow.value = w.snow; U.uHaze.value = 3.0 / (w.vis * 1000) * 0.62; U.uCamH.value = camH;
    this.dome.m.uniforms.uCirrus.value = w.cirrus; this.cloud.u.uDens.value = w.dens; this.cloud.u.uRain.value = w.rain;
    this.dome.m.uniforms.uStar.value.setFromMatrix4(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0, Math.sin(la), -Math.cos(la)), ha));
    this.exposure = 0.92 / (0.16 + 0.95 * am * (1 - 0.35 * over * (camH < w.top ? 1 : 0.0)));
    if ((this.n = (this.n || 0) + 1) % 3 === 1) draw(this.r, this.lutPass, this.lut);
  }
  env(target, force, time) {
    if (!force && time - this.envT < 7) return; this.envT = time; const s = U.uSunCol.value, a = U.uAmb.value, y = Math.max(0, U.uSun.value.y); this.gnd.value.setRGB((s.r * y + a.r) * 0.13, (s.g * y + a.g) * 0.14, (s.b * y + a.b) * 0.1);
    this.envRT = this.pm.fromScene(this.envScene, 0.0, 0.1, 100, { size: 128, renderTarget: this.envRT }); target.environment = this.envRT.texture;
  }
  clouds(cam, depth, camPos) {
    const u = this.cloud.u; this.frame++; u.tDepth.value = depth; u.tPrev.value = this.b.texture; u.uPrevVP.value.copy(this.vp); u.uMove.value.set(camPos[0] - this.prev[0], camPos[1] - this.prev[1], camPos[2] - this.prev[2]); u.uFrame.value = this.frame % 64; u.uKeep.value = this.reset ? 0 : 0.86; this.reset = false;
    draw(this.r, this.cloud, this.a); this.prev = [...camPos]; this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);[this.a, this.b] = [this.b, this.a]; return this.b.texture;
  }
}
