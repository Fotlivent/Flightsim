import * as THREE from 'three';
import { pass, draw, hdr } from './sky.js';
const V = 'precision highp float; varying vec2 vUv;';
export class Post {
  constructor(r) {
    this.r = r; const rgb = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat }; this.world = hdr(2, 2, { ...rgb, samples: 2, depthBuffer: true }); this.world.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
    this.plane = hdr(2, 2, { samples: 2, depthBuffer: true }); this.comp = hdr(2, 2, rgb); this.mips = Array.from({ length: 6 }, () => hdr(2, 2, rgb)); this.ups = Array.from({ length: 5 }, () => hdr(2, 2, rgb));
    // núvols a baixa resolució: ampliació conscient de la profunditat
    this.cComp = pass(V + `uniform sampler2D tW, tC, tP, tD; uniform vec2 uC; uniform float uNear;
      void main(){ vec4 w = texture2D(tW, vUv), c = vec4(0.); vec2 q = vUv / uC - .5; ivec2 b = ivec2(floor(q + .5)), mx = ivec2(1. / uC + .5) - 1; float sw = 0., oc = 0.;
      for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) { ivec2 p = b + ivec2(i, j); vec4 v = texelFetch(tC, clamp(p, ivec2(0), mx), 0); vec2 d = vec2(p) - q; float k = exp(-dot(d, d) * 1.25); if (v.a < 0.) oc = 1.; else { c += v * k; sw += k; } }
      if (sw > 0.) c /= sw; if (oc > .5 && uNear / max(1. - texture2D(tD, vUv).r, 1e-9) < 2500.) c = vec4(0.);
      vec3 o = w.rgb * (1. - c.a) + c.rgb; vec4 p = texture2D(tP, vUv); gl_FragColor = vec4(min(o * (1. - p.a) + p.rgb, 300.), 1.); }`, { tW: { value: null }, tC: { value: null }, tP: { value: null }, tD: { value: null }, uNear: { value: 1 }, uC: { value: new THREE.Vector2() } });
    this.down = pass(V + `uniform sampler2D t; uniform vec2 e; uniform float k; void main(){ vec3 a = texture2D(t, vUv + e * vec2(-1.)).rgb + texture2D(t, vUv + e * vec2(1., -1.)).rgb + texture2D(t, vUv + e * vec2(-1., 1.)).rgb + texture2D(t, vUv + e).rgb; vec3 b = texture2D(t, vUv).rgb; vec3 c = a * .2 + b * .2; if (k > 0.) { float l = max(c.r, max(c.g, c.b)); c *= max(0., l - k) / max(l, 1e-4); c = min(c, 40.); } gl_FragColor = vec4(c, 1.); }`, { t: { value: null }, e: { value: new THREE.Vector2() }, k: { value: 0 } });
    this.up = pass(V + `uniform sampler2D t, u; uniform vec2 e; void main(){ vec3 a = vec3(0.); for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) a += texture2D(t, vUv + e * vec2(float(i), float(j))).rgb * (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.); gl_FragColor = vec4(texture2D(u, vUv).rgb + a / 16. * .9, 1.); }`, { t: { value: null }, u: { value: null }, e: { value: new THREE.Vector2() } });
    this.out = pass(V + `uniform sampler2D tC, tB, tN; uniform float uExp, uTime, uRain, uIn, uG, uAsp, uSpeed, uFl; uniform vec2 uR;
      vec3 agx(vec3 c){ mat3 m = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104);
        c = m * max(c, 1e-9); c = clamp((log2(c) + 12.47393) / 16.5, 0., 1.); vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
        float l = dot(c, vec3(.2126, .7152, .0722)); c = pow(max(c, 0.), vec3(1.22)); c = l + 1.32 * (c - pow(l, 1.22)) * .98 + (pow(l, 1.22) - l); mat3 o = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116); return clamp(o * c, 0., 1.); }
      // gotes a la cúpula
      vec3 drops(vec2 uv, float t){ vec3 r = vec3(0.); for (int k = 0; k < 2; k++) { float s = k == 0 ? 16. : 30.; vec2 p = uv * vec2(uAsp, 1.) * s; p += (uv - .5) * vec2(uAsp, 1.) * t * uSpeed * (k == 0 ? .5 : 1.4) * 0.; vec2 i = floor(p), f = fract(p) - .5; vec4 n = texture2D(tN, (i + .5) / 256.); float ph = fract(t * (.25 + n.b * .5) + n.r * 7.); vec2 c = (n.rg - .5) * .9 + (uv - vec2(.5, .3)) * ph * uSpeed * 1.6; float R = (.06 + .18 * n.b) * smoothstep(0., .08, ph) * (1. - ph); vec2 d = f - c; float l = length(d); if (n.b * 1. < uRain * .9) r += vec3(d * smoothstep(R, R * .2, l) * .5, smoothstep(R, R * .7, l)); } return r; }
      void main(){ vec2 uv = vUv; if (uIn > .5 && uRain > .02) { vec3 q = drops(uv, uTime); uv -= q.xy * .16; }
        vec2 d = uv - .5; vec3 c = texture2D(tC, uv).rgb; c += texture2D(tB, uv).rgb * .055; c *= uExp; float v = 1. - dot(d, d) * .38; c *= v; c = agx(c);
        float g = clamp(abs(uG) , 0., 1.); if (g > 0.) { float e = smoothstep(.75 - g * .75, 1.05 - g * .55, length(d) * 1.35); vec3 t = uG > 0. ? vec3(0.) : vec3(.45, .02, .01); float bw = dot(c, vec3(.3, .6, .1)); c = mix(mix(c, vec3(bw), g * .8), t, e * min(1., g * 1.4)); }
        c += uFl * .1; c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime) * 43758.5453) - .5) / 200.; gl_FragColor = vec4(c, 1.); }`,
      { tC: { value: null }, tB: { value: null }, tN: { value: null }, uExp: { value: 1 }, uTime: { value: 0 }, uRain: { value: 0 }, uIn: { value: 0 }, uG: { value: 0 }, uAsp: { value: 1.6 }, uSpeed: { value: 1 }, uFl: { value: 0 }, uR: { value: new THREE.Vector2() } });
  }
  size(w, h) {
    this.w = w; this.h = h; this.world.setSize(w, h); this.plane.setSize(w, h); this.comp.setSize(w, h); let a = w, b = h;
    this.mips.forEach((m, i) => { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); m.setSize(a, b); if (i < 5) this.ups[i].setSize(a, b); });
  }
  finish(cloudTex, cw, ch, near = 1) {
    const { r, cComp: c } = this; c.u.tW.value = this.world.texture; c.u.tC.value = cloudTex; c.u.tD.value = this.world.depthTexture; c.u.uNear.value = near; c.u.tP.value = this.plane.texture; c.u.uC.value.set(1 / cw, 1 / ch); draw(r, c, this.comp);
    let src = this.comp; this.mips.forEach((m, i) => { this.down.u.t.value = src.texture; this.down.u.e.value.set(1 / src.width, 1 / src.height); this.down.u.k.value = i ? 0 : 1.6; draw(r, this.down, m); src = m; });
    let low = this.mips[5]; for (let i = 4; i >= 0; i--) { this.up.u.t.value = low.texture; this.up.u.u.value = this.mips[i].texture; this.up.u.e.value.set(1 / low.width, 1 / low.height); draw(r, this.up, this.ups[i]); low = this.ups[i]; }
    this.out.u.tC.value = this.comp.texture; this.out.u.tB.value = low.texture; draw(r, this.out, null);
  }
}
