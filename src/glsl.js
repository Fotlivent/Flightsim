import * as THREE from 'three';
// Uniformes compartits per tot el món + GLSL comú: atmosfera, boirina, ombra de núvols.
export const U = {
  uSun: { value: new THREE.Vector3(0.5, 0.6, 0.3) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.2, 0.3, 0.5) },
  uSky: { value: null }, uCamH: { value: 1000 }, uHaze: { value: 6e-5 }, uTime: { value: 0 }, uOrg: { value: new THREE.Vector4() }, uWind: { value: new THREE.Vector3(5, 0, 5) },
  uCMap: { value: null }, uCOff: { value: new THREE.Vector2() }, uCov: { value: 0.3 }, uCBase: { value: 1500 }, uCTop: { value: 2500 }, uSnow: { value: 2900 }, uWet: { value: 0 }, uNight: { value: 0 }, uFlash: { value: 0 },
  uShTex: { value: null }, uShMat: { value: new THREE.Matrix4() }, uShOn: { value: 0 }, uNoise: { value: null },
  uWS: { value: null }, uWM: { value: Array.from({ length: 4 }, () => new THREE.Matrix4()) }, uWOn: { value: 0 },
  uHP: { value: new THREE.Vector3() }, uHD: { value: new THREE.Vector3(0, 0, -1) }, uHL: { value: 0 }, // fars del cotxe
};
// ombres del món (shadow.js): quatre mapes en un atles de 2×2, del més fi al més ample
export const WSH = /* glsl */`
uniform highp sampler2DShadow uWS; uniform mat4 uWM[4]; uniform float uWOn;
float wsTap(vec2 q, float z, vec2 o){ return textureLod(uWS, vec3((clamp(q, .0008, .9992) + o) * .5, z), 0.); } // Lod explícit: permet saltar-se de debò les branques
bool wsIn(vec3 s, float m){ return s.x > m && s.y > m && s.x < 1. - m && s.y < 1. - m && s.z < 1.; }
float wsPcf(vec3 s, vec2 o, float e){ // quatre mostres girades; el maquinari en filtra quatre més a cadascuna
  vec2 a = vec2(.38, .92) * e, b = vec2(.92, -.38) * e; return (wsTap(s.xy + a, s.z, o) + wsTap(s.xy - a, s.z, o) + wsTap(s.xy + b, s.z, o) + wsTap(s.xy - b, s.z, o)) * .25;
}
float worldShadow(vec3 P, vec3 n){
  if (uWOn <= 0.) return 1.; float nl = clamp(dot(n, uSun), 0., 1.), k = 1.1 + 2.2 * (1. - nl), e = 2.5 / float(textureSize(uWS, 0).x), r = 1.; vec3 s;
  s = (uWM[0] * vec4(P + n * k * .028, 1.)).xyz; if (wsIn(s, .01)) r = wsPcf(s, vec2(0.), e);
  else { s = (uWM[1] * vec4(P + n * k * .16, 1.)).xyz; if (wsIn(s, .01)) r = wsPcf(s, vec2(1., 0.), e);
  else { s = (uWM[2] * vec4(P + n * k * 1.3, 1.)).xyz; if (wsIn(s, .01)) r = wsPcf(s, vec2(0., 1.), e); } }
  if (r <= .01) return 1. - uWOn; s = (uWM[3] * vec4(P + n * k * 16. + uSun * 6., 1.)).xyz; if (wsIn(s, .01)) r = min(r, wsTap(s.xy, s.z, vec2(1.))); return mix(1., r, uWOn);
}
// versió d'una sola mostra, per a fulles i herba
float worldShadow1(vec3 P){
  if (uWOn <= 0.) return 1.; float r = 1.; vec3 s = (uWM[0] * vec4(P + uSun * .10, 1.)).xyz; if (wsIn(s, .01)) r = wsTap(s.xy, s.z, vec2(0.)); else { s = (uWM[1] * vec4(P + uSun * .45, 1.)).xyz; if (wsIn(s, .01)) r = wsTap(s.xy, s.z, vec2(1., 0.)); else { s = (uWM[2] * vec4(P + uSun * 3., 1.)).xyz; if (wsIn(s, .01)) r = wsTap(s.xy, s.z, vec2(0., 1.)); } }
  return mix(1., r, uWOn);
}
`;
export const COMMON = /* glsl */`
precision highp float; precision highp sampler3D;
uniform vec3 uSun, uSunCol, uAmb, uWind; uniform vec4 uOrg; uniform vec2 uCOff;
uniform sampler2D uSky, uCMap, uShTex, uNoise; uniform mat4 uShMat;
uniform float uCamH, uHaze, uTime, uCov, uCBase, uCTop, uSnow, uWet, uNight, uFlash, uShOn;
const float PI = 3.14159265, RE = 6371000.0;
uniform vec3 uHP, uHD; uniform float uHL;
${WSH}
vec3 headLight(vec3 P, vec3 n){
  if (uHL < .01) return vec3(0.); vec3 l = P - uHP; float d = length(l); l /= d; float c = dot(l, uHD); if (c < .6) return vec3(0.); vec3 r = normalize(vec3(-uHD.z, 0., uHD.x)); vec2 a = vec2(dot(l, r), l.y - uHD.y);
  float k = exp(-a.x * a.x * 9. - a.y * a.y * 46.) + 1.6 * exp(-a.x * a.x * 60. - a.y * a.y * 190.); return vec3(1., .90, .72) * uHL * k * (.35 + .65 * max(dot(-l, n), 0.)) / (1. + d * d * .0011) * smoothstep(.0, 3., d);
}
vec2 skyUV(vec3 d){
  float el = asin(clamp(d.y, -1., 1.)), v = 0.5 + 0.5 * sign(el) * sqrt(abs(el) / (PI * .5));
  vec2 a = normalize(d.xz + 1e-6), s = normalize(uSun.xz + 1e-6);
  return vec2(acos(clamp(dot(a, s), -1., 1.)) / PI, v);
}
vec3 skyCol(vec3 d){ return texture2D(uSky, skyUV(d)).rgb; }
// Cobertura local dels cúmuls; o = desplaçament (m) respecte a l'origen flotant.
float coverAt(vec2 p){ float n = texture2D(uCMap, (p + uOrg.xy - uCOff) / 72000.).r; return clamp((n - (1. - uCov)) / max(.12, .55 * uCov), 0., 1.); }
float cloudShadow(vec3 p){
  float t = (mix(uCBase, uCTop, .3) - (p.y + uCamH)) / max(uSun.y, .12); if (t < 0.) return 1.;
  float c = coverAt(p.xz + uSun.xz * t); return 1. - .82 * smoothstep(.04, .4, c) * smoothstep(.02, .12, uSun.y);
}
// Boirina exponencial amb l'altura; retorna color final.
vec3 haze(vec3 col, vec3 P){
  float d = length(P); vec3 v = P / d; float h0 = uCamH, h1 = max(0., uCamH + P.y + dot(P.xz, P.xz) / (2. * RE)), H = 1700.;
  float dh = h1 - h0, a = abs(dh) < 1. ? exp(-h0 / H) : H * (exp(-h0 / H) - exp(-h1 / H)) / dh;
  float od = d * (uHaze * a + 3.2e-6 * exp(-min(h0, h1) / 8000.));
  vec3 T = exp(-od * vec3(.82, 1., 1.28));
  vec3 s = skyCol(normalize(vec3(v.x, max(v.y, .012), v.z)));
  return col * T + s * (1. - T);
}
float acShadow(vec3 P){
  if (uShOn < .5) return 1.; vec4 s = uShMat * vec4(P, 1.); if (abs(s.x) > 1. || abs(s.y) > 1.) return 1.;
  vec2 t = s.xy * .5 + .5; float e = 1.5 / 512. + clamp(-s.z, 0., 1.) * .02, m = 0.; for (int i = 0; i < 9; i++) m += texture2D(uShTex, t + vec2(float(i % 3 - 1), float(i / 3 - 1)) * e).r;
  return 1. - .8 * m / 9.;
}
// quant sol directe arriba a un punt: núvols, vehicle i entorn
float sunVis(vec3 P, vec3 n){ return cloudShadow(P) * acShadow(P) * worldShadow(P, n); }
`;
export const ghash = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;
