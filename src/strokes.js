import * as THREE from 'three';
// Simbologia de traç vectorial, com els tubs reals: segments instanciats amb vora suau.
// Pla: les unitats són metres sobre la pantalla. Col·limat: mil·liradiants des dels ulls,
// projectats sobre el vidre del HUD i retallats a la seva mida.
// lletres sobre una graella de 4×6: cada traç és una llista de punts «xy»
const G = {
  '0': ['10 30 41 45 36 16 05 01 10'], '1': ['15 26 20', '10 30'], '2': ['05 16 36 45 44 00 40'], '3': ['06 46 23 33 42 41 30 10 01'], '4': ['30 36 02 42'], '5': ['46 06 03 33 42 41 30 00'], '6': ['36 16 05 01 10 30 41 42 33 03'], '7': ['06 46 10'], '8': ['13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33'], '9': ['10 30 41 45 36 16 05 04 13 43'],
  A: ['00 04 26 44 40', '02 42'], B: ['00 06 36 45 44 33 03', '33 42 41 30 00'], C: ['45 36 16 05 01 10 30 41'], D: ['00 06 26 44 42 20 00'], E: ['46 06 00 40', '03 33'], F: ['46 06 00', '03 33'], G: ['45 36 16 05 01 10 30 41 43 23'], H: ['00 06', '40 46', '03 43'], I: ['20 26', '10 30', '16 36'], J: ['46 41 30 10 01'], K: ['00 06', '46 03 40'], L: ['06 00 40'], M: ['00 06 23 46 40'], N: ['00 06 40 46'], O: ['10 30 41 45 36 16 05 01 10'], P: ['00 06 36 45 44 33 03'], Q: ['10 30 41 45 36 16 05 01 10', '22 40'], R: ['00 06 36 45 44 33 03', '23 40'], S: ['45 36 16 05 04 13 33 42 41 30 10 01'], T: ['06 46', '26 20'], U: ['06 01 10 30 41 46'], V: ['06 20 46'], W: ['06 10 23 30 46'], X: ['00 46', '06 40'], Y: ['06 23 46', '23 20'], Z: ['06 46 00 40'],
  '-': ['03 43'], '+': ['03 43', '21 25'], '.': ['20 21'], '/': ['00 46'], ':': ['21 22', '24 25'], '°': ['14 34 36 16 14'], '>': ['05 43 01'], '<': ['45 03 41'], '%': ['00 46', '05 16', '30 41'],
};
const GL = {}; for (const [k, l] of Object.entries(G)) { const s = GL[k] = []; for (const t of l) { const p = t.split(' ').map(q => [+q[0] / 4, +q[1] / 6]); for (let i = 1; i < p.length; i++) s.push([...p[i - 1], ...p[i]]); } }
export class Strokes {
  constructor(max, color, { w = 0.0006, collimated = null, order = 6 } = {}) {
    this.n = 0; this.max = max; const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new Float32Array(max * 4); this.attr = new THREE.InstancedBufferAttribute(this.a, 4); this.attr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('s', this.attr);
    const col = !!collimated; this.u = { w: { value: w }, c: { value: new THREE.Color(color) }, b: { value: 1 }, eye: { value: new THREE.Vector3() }, box: { value: new THREE.Vector4(...(collimated?.box || [0, 0, 0, 0])) }, z: { value: collimated?.z || 0 }, px: { value: 0.0005 } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: this.u,
      vertexShader: `attribute vec4 s; varying vec2 e; varying vec2 L; varying vec2 q; uniform float w, z, px; uniform vec3 eye; void main(){ vec2 d = s.zw - s.xy; float l = length(d) + 1e-9; d /= l; float W = max(w, px); vec2 p = mix(s.xy - d * W, s.zw + d * W, position.x) + vec2(-d.y, d.x) * position.y * W; e = vec2(mix(-W, l + W, position.x), position.y * W) / W; L = vec2(l / W, w / W);
      ${col ? 'float t = eye.z - z; vec3 P = vec3(eye.xy + p * .001 * t, z);' : 'vec3 P = vec3(p, 0.);'} q = P.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.); }`,
      fragmentShader: `varying vec2 e, L, q; uniform vec3 c; uniform float b; uniform vec4 box; void main(){ float x = max(max(-e.x, e.x - L.x), 0.), r = length(vec2(x, e.y)); float a = exp(-r * r * 2.6) * min(1., L.y + .25); ${col ? 'vec2 k = abs((q - box.xy) / box.zw); if (max(k.x, k.y) > 1. || length(max(k - .8, 0.)) > .2) discard;' : ''} gl_FragColor = vec4(c * a * b, 0.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; g.instanceCount = 0;
  }
  begin() { this.n = 0; this.R = null; }
  line(x0, y0, x1, y1) { if (this.n >= this.max) return; if (this.R) { const [c, s, ox, oy] = this.R, a = x0 * c - y0 * s + ox, b = x0 * s + y0 * c + oy, d = x1 * c - y1 * s + ox; y1 = x1 * s + y1 * c + oy; x0 = a; y0 = b; x1 = d; } const i = this.n++ * 4; this.a[i] = x0; this.a[i + 1] = y0; this.a[i + 2] = x1; this.a[i + 3] = y1; }
  // gira i desplaça tot el que es dibuixi a continuació
  at(ang, ox = 0, oy = 0) { this.R = [Math.cos(ang), Math.sin(ang), ox, oy]; }
  off() { this.R = null; }
  poly(...p) { for (let i = 2; i < p.length; i += 2) this.line(p[i - 2], p[i - 1], p[i], p[i + 1]); }
  circle(x, y, r, n = 20, a0 = 0, a1 = Math.PI * 2) { for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n; this.line(x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(b) * r, y + Math.sin(b) * r); } }
  box(x, y, w, h) { this.poly(x, y, x + w, y, x + w, y + h, x, y + h, x, y); }
  // h = alçada; al: 0 esquerra, 0,5 centre, 1 dreta; y = línia de base
  text(t, x, y, h, al = 0) { t = String(t).toUpperCase(); const w = h * 0.56, p = h * 0.82, W = t.length * p - (p - w); x -= W * al; for (const ch of t) { const g = GL[ch]; if (g) for (const s of g) this.line(x + s[0] * w, y + s[1] * h, x + s[2] * w, y + s[3] * h); x += p; } }
  end() { this.g.instanceCount = this.n; this.attr.clearUpdateRanges(); this.attr.addUpdateRange(0, this.n * 4); this.attr.needsUpdate = true; }
}
