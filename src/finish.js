import * as THREE from 'three';
import { U, WSH } from './glsl.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
// Acabats: gra, ratllades i brutícia projectats sobre qualsevol peça (sense coordenades de
// textura) i oclusió ambiental calculada en l'espai de l'avió, perquè els racons siguin foscos.
const N = 512;
function lattice(f, seed) { let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, a = Float32Array.from({ length: f * f }, r); return (u, v) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j, sx = p * p * (3 - 2 * p), sy = q * q * (3 - 2 * q), g = (m, n) => a[((n % f + f) % f) * f + (m % f + f) % f]; return (g(i, j) * (1 - sx) + g(i + 1, j) * sx) * (1 - sy) + (g(i, j + 1) * (1 - sx) + g(i + 1, j + 1) * sx) * sy; }; }
function cells(f, seed) { let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, P = Array.from({ length: f * f }, () => [r(), r()]); return (u, v) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let n = -1; n < 2; n++) for (let m = -1; m < 2; m++) { const p = P[((j + n + f) % f) * f + (i + m + f) % f], d = Math.hypot(i + m + p[0] - x, j + n + p[1] - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.min(1, (b - a) * 2.2); }; }
function detail(height, seed) { // RG = pendent del gra, B = taques, A = ratllades
  const H = new Float32Array(N * N), D = new Uint8Array(N * N * 4), l1 = lattice(4, seed), l2 = lattice(9, seed + 5), l3 = lattice(23, seed + 9), l4 = lattice(61, seed + 13);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = height(i / N, j / N);
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); let s = seed + 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; x.fillStyle = '#000'; x.fillRect(0, 0, N, N); x.lineCap = 'round';
  for (let k = 0; k < 190; k++) { const a = r() * N, b = r() * N, t = r() * 6.28, L = 8 + r() * r() * 170; x.strokeStyle = `rgba(255,255,255,${0.12 + r() * 0.6})`; x.lineWidth = 0.6 + r() * 0.8; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { x.beginPath(); x.moveTo(a + ox, b + oy); x.lineTo(a + ox + Math.cos(t) * L, b + oy + Math.sin(t) * L); x.stroke(); } }
  const S = x.getImageData(0, 0, N, N).data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i, u = i / N, v = j / N; D[o * 4] = 128 + (H[j * N + (i + 1) % N] - H[j * N + (i + N - 1) % N]) * 127; D[o * 4 + 1] = 128 + (H[(j + 1) % N * N + i] - H[(j + N - 1) % N * N + i]) * 127; D[o * 4 + 2] = 255 * (l1(u, v) * 0.4 + l2(u, v) * 0.28 + l3(u, v) * 0.2 + l4(u, v) * 0.12); D[o * 4 + 3] = S[o * 4]; }
  const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
let T; const tex = () => T ||= (() => { const a = lattice(128, 11), b = lattice(200, 23), c = cells(46, 31), d = lattice(150, 41); return { paint: detail((u, v) => a(u, v) * 0.6 + b(u, v) * 0.4, 3), leather: detail((u, v) => c(u, v) * 0.85 + d(u, v) * 0.15, 17), cloth: detail((u, v) => 0.5 + 0.25 * Math.sin(u * 6.2832 * 90) * Math.sign(Math.sin(v * 6.2832 * 45)) + 0.25 * Math.sin(v * 6.2832 * 90), 29) }; })();
// mostra, escala (repeticions per metre), relleu, variació de to, de rugositat i ratllades
const KIND = { paint: ['paint', 5, 0.16, 0.34, 0.3, 0.35], crackle: ['paint', 9, 0.42, 0.22, 0.22, 0.12], metal: ['paint', 6, 0.05, 0.2, 0.34, 0.5], leather: ['leather', 7, 0.5, 0.45, 0.3, 0.15], cloth: ['cloth', 5, 0.4, 0.4, 0.1, 0], rubber: ['paint', 6, 0.2, 0.3, 0.2, 0.1], skin: ['paint', 1.1, 0.012, 0.07, 0.07, 0.14] };
export function finish(m, kind, ao) {
  const [t, sc, nk, tk, rk, sk] = KIND[kind]; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uDet: { value: tex()[t] }, uDK: { value: new THREE.Vector4(nk, tk, rk, sk) }, uDS: { value: sc }, uInv: ao.inv, uWS: U.uWS, uWM: U.uWM, uWOn: U.uWOn, uSun: U.uSun });
    s.vertexShader = 'uniform mat4 uInv; varying vec3 vDp, vDn, vAo, vWw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDp = position; vDn = normal; vWw = (modelMatrix * vec4(position, 1.)).xyz; vAo = (uInv * vec4(vWw, 1.)).xyz;');
    s.fragmentShader = 'uniform sampler2D uDet; uniform vec4 uDK; uniform float uDS; uniform mat3 normalMatrix; varying vec3 vDp, vDn, vAo, vWw; uniform vec3 uSun;\n' + WSH + `float aoAt(vec3 p){ ${ao.glsl} }\n` + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  vec3 dw = pow(abs(normalize(vDn)), vec3(5.)); dw /= dw.x + dw.y + dw.z; vec4 dx = texture2D(uDet, vDp.zy * uDS), dy = texture2D(uDet, vDp.xz * uDS), dz = texture2D(uDet, vDp.xy * uDS), dt = dx * dw.x + dy * dw.y + dz * dw.z;
  diffuseColor.rgb *= 1. + (dt.b - .5) * 2. * uDK.y; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.6 + .035, dt.a * uDK.w);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (dt.b - .5) * 1.6 * uDK.z + dt.a * uDK.w * .15, .04, 1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec2 a = dx.xy - .5, b = dy.xy - .5, c = dz.xy - .5; vec3 g = vec3(0., a.y, a.x) * dw.x + vec3(b.x, 0., b.y) * dw.y + vec3(c.xy, 0.) * dw.z; normal = normalize(normal - normalMatrix * g * uDK.x * 6.); }')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
 { float ws = worldShadow(vWw + uSun * .12, vec3(0.)); reflectedLight.directDiffuse *= ws; reflectedLight.directSpecular *= ws;
#ifdef USE_CLEARCOAT
 clearcoatSpecularDirect *= ws;
#endif
 }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float ao = aoAt(vAo); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao; }');
  }; m.customProgramCacheKey = () => t + ao.key; return m;
}
export const occluder = (key, glsl) => ({ key, glsl, inv: { value: new THREE.Matrix4() } });
// caixa amb arestes arrodonides: les vores recullen llum com en una peça de debò
export const rbox = (w, h, d) => { const k = Math.min(w, h, d); return k < 0.0035 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, Math.min(0.006, k * 0.24)); };
export const tube = (pts, r, seg = 0) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.3), seg || pts.length * 5, r, 7);
// placa amb text gravat: línies curtes, com les de taller
export function placard(lines, w, h, { bg = '#101214', fg = '#d9dccb', line = true, font = '"DIN Condensed", "Avenir Next Condensed", "Arial Narrow", Arial' } = {}) {
  const c = document.createElement('canvas'), W = c.width = 512, H = c.height = Math.round(512 * h / w), x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, W, H); if (line) { x.strokeStyle = fg; x.lineWidth = 5; x.strokeRect(9, 9, W - 18, H - 18); }
  const n = lines.length, s = Math.min((H - 40) / n * 0.86, 92); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; lines.forEach((t, i) => { x.font = `600 ${i ? s * 0.82 : s}px ${font}`; x.fillText(t, W / 2, H / 2 + (i - (n - 1) / 2) * (H - 36) / n, W - 40); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
}
