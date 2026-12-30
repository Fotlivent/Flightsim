import * as THREE from 'three';
import { U, COMMON, ghash } from './glsl.js';
import { depthMat } from './shadow.js';
// Ciutats: volum real de cada edifici (Cadastre), teulada amb la pròpia ortofoto i façana
// procedimental amb finestres, balcons, botigues i mitgeres. Penja de les rajoles del terreny.
const VERT = COMMON + /* glsl */`
attribute vec4 aA; attribute vec4 aB; uniform float uU, uFar; uniform vec4 uM; varying vec3 vP, vL; varying vec2 vUv, vW; varying vec4 vB;
void main(){
  vec3 p = aA.xyz * uU; vL = p; vUv = vec2(dot(p.xz, uM.xy), dot(p.xz, uM.zw)) + .5; vB = aB; vW = vec2(aA.w * .04, position.x); vec4 w = modelMatrix * vec4(p, 1.);
  float d = length(w.xz), k = 1. - smoothstep(uFar * .8, uFar, d); w.y -= (1. - k) * max(position.x, 0.) + dot(w.xz, w.xz) / (2. * RE); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = COMMON + ghash + /* glsl */`
uniform sampler2D uMap; varying vec3 vP, vL; varying vec2 vUv, vW; varying vec4 vB;
vec3 tone(float s, float fl){
  float a = fract(s * .137), b = fract(s * .371); vec3 c = mix(vec3(.55, .47, .35), vec3(.70, .66, .58), a);
  if (b < .13) c = vec3(.50, .33, .22); else if (b < .36) c = mix(vec3(.50, .49, .46), vec3(.76, .75, .71), a); else if (b < .43) c = vec3(.60, .47, .38); else if (b < .50) c = vec3(.50, .50, .40); else if (b > .93) c = vec3(.40, .25, .18);
  return fl > 13. && b > .35 ? mix(vec3(.38, .42, .45), vec3(.62, .62, .60), a) : c;
}
void main(){
  float d = length(vP), seed = floor(vB.x + .5), fl = vB.y, kind = floor(vB.z + .5); vec3 V = vP / d, alb, n, glow = vec3(0.); float gl = 0., occ = 1.;
  if (kind < .5) { // teulada
    n = vec3(0., 1., 0.); alb = texture2D(uMap, clamp(vUv, .002, .998)).rgb * 1.5; float r = texture2D(uNoise, vL.xz / 5.).b; alb *= 1. + (r - .5) * .5 / (1. + d / 300.);
  } else {
    n = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(n, V) > 0.) n = -n; n = normalize(vec3(n.x, 0., n.z)); float y = vW.y, H = 4.2 + (fl - 1.) * 3.05; vec3 base = tone(seed, fl);
    float gr = texture2D(uNoise, vec2(vW.x, y) / 9.).b; occ = mix(.55, 1., smoothstep(-1., 13., y));
    if (kind > 1.5) alb = mix(vec3(.47, .36, .27), base * .85, .45) * (.8 + .4 * gr); // mitgera
#ifdef FAR
    else { float r = h21(vec2(floor(vW.x / 2.75) + seed, floor(y / 3.05))); alb = mix(base, vec3(.05, .055, .06), fl > 13. && fract(seed * .371) > .55 ? .72 : .27); glow = vec3(1., .74, .45) * step(.8, r) * .3 * uNight * .22; }
#else
    else {
      float L = vB.w > 254.5 ? 1e3 : vB.w * .25, cn = max(1., floor(L / 2.75)), cw = vB.w > 254.5 ? 2.75 : L / cn, st = y < 4.2 ? 0. : 1. + floor((y - 4.2) / 3.05), fy = y < 4.2 ? y / 4.2 : fract((y - 4.2) / 3.05), cx = vW.x / cw, fx = fract(cx), id = floor(cx), glassy = step(13., fl) * step(.55, fract(seed * .371));
      vec2 aa = vec2(fwidth(cx), fwidth(y / 3.05)); float fade = smoothstep(.55, .16, max(aa.x, aa.y)); vec2 hw = mix(vec2(.21 + .05 * fract(seed * .61), .36), vec2(.46, .42), glassy); if (st < .5) hw = vec2(.40, .36);
      vec2 q = abs(vec2(fx, fy) - vec2(.5, st < .5 ? .42 : .47)); vec2 e = smoothstep(hw + aa * .6, hw - aa * .6, q); float win = e.x * e.y * step(1.6, L), r = h21(vec2(id + seed * 3., st + seed)); 
      float area = 4. * hw.x * hw.y * step(1.6, L); win = mix(area, win, fade); vec3 frame = base * (.86 + .28 * gr);
      float bal = step(.35, fract(seed * .53)) * (1. - glassy) * step(.5, st) * step(1.6, L), sl = smoothstep(.10 + aa.y, .06, fy) * step(q.x, .38), rail = step(fy, .36) * step(q.x, .36) * bal; frame = mix(frame, frame * 1.18 + .03, sl * bal * fade); // llosa del balcó
      vec3 gls = mix(vec3(.030, .038, .045), vec3(.16, .13, .10), step(.62, r) * (1. - glassy)); if (st < .5) gls = mix(gls, vec3(.10, .09, .085), .5); // persianes abaixades
      alb = mix(frame, gls, win); alb = mix(alb, vec3(.05), rail * fade * .55 * (.5 + .5 * step(.5, fract(fx * cw * 7.)))); gl = win * (1. - rail * .5) * step(r, .62 + glassy); alb *= 1. - .35 * smoothstep(.5, 0., H - y) * fade * .6;
      if (uNight > .02) { float on = step(.70, fract(r * 7.3 + seed * .017)) + step(st, .5) * .7; glow = mix(vec3(1., .66, .34), vec3(.95, .9, .8), step(.7, fract(r * 23.))) * win * mix(.32, min(on, 1.), fade) * uNight * .32; }
    }
#endif
  }
  float s = sunVis(vP, n), nl = max(dot(n, uSun), 0.); vec3 c = alb * (uSunCol * nl * s * mix(1., occ, .35) + uAmb * (.62 + .38 * n.y) * occ + uSunCol * max(uSun.y, 0.) * .10 * s * occ + uFlash * .5);
  if (gl > 0.) { vec3 R = reflect(V, normalize(n + (vec3(h21(vec2(floor(vW.x / 2.75), seed)), h21(vec2(floor(vW.y / 3.05), seed + 9.)), h21(vec2(floor(vW.x / 2.75) + 5., floor(vW.y / 3.05)))) - .5) * .05)); float spec = pow(max(dot(R, uSun), 0.), 900.); R.y = abs(R.y) + .02; c += gl * skyCol(R) * (.06 + .7 * pow(1. - max(-dot(V, n), 0.), 4.)) * occ; c += gl * uSunCol * spec * .8 * s; }
  if (kind < .5 && uNight > .02) c += alb * vec3(1., .66, .36) * uNight * .007; if (kind > .5) c += uNight * alb * vec3(1., .62, .30) * .13 * exp(-max(vW.y, 0.) / 7.);
  gl_FragColor = vec4(haze(c + glow, vP), 1.);
}`;
export function cityMesh(t, b, tex, M, far) {
  const g = new THREE.BufferGeometry(), keep = a => a.onUpload(function () { this.array = null; });
  g.setAttribute('position', keep(new THREE.BufferAttribute(b.h, 1))); g.setAttribute('aA', keep(new THREE.BufferAttribute(b.a, 4))); g.setAttribute('aB', keep(new THREE.BufferAttribute(b.b, 4))); g.setIndex(keep(new THREE.BufferAttribute(b.i, 1))); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), t.rad + 400);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.FrontSide, defines: t.z < 15 ? { FAR: 1 } : {}, uniforms: { ...U, uMap: { value: tex }, uU: { value: b.u }, uM: { value: M }, uFar: { value: far } } })); m.frustumCulled = false; m.city = true; m.sh = depthMat(VERT, m.material.uniforms, { side: THREE.FrontSide }); return m;
}
