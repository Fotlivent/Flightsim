import * as THREE from 'three';
// Instruments rodons per a les cabines noves: un sol atles dibuixat un cop i agulles que només giren.
const D = Math.PI / 180; export const lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => Math.min(b, Math.max(a, v));
export const scale = T => v => { if (v <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (v <= T[i][0]) return lerp(T[i - 1][1], T[i][1], (v - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T[T.length - 1][1]; };
export const lin = (a, b, p, q) => scale([[a, p], [b, q]]);
export function canvasTex(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; }
export function dialAtlas(cols, rows, faces, { ink = '#e9ecd8', font = '"Gill Sans", "Avenir Next", Arial', bg = ['#16181a', '#0a0b0c'] } = {}) {
  const N = 512; return canvasTex(cols * N, rows * N, x => {
    x.fillStyle = '#0a0a0b'; x.fillRect(0, 0, cols * N, rows * N);
    const t = { x, ink, tick(a, r0, r1, w, col = ink) { x.save(); x.rotate(a * D); x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(0, -r1); x.lineTo(0, -r0); x.stroke(); x.restore(); }, num(a, r, s, px, col = ink) { x.fillStyle = col; x.font = `600 ${px}px ${font}`; x.fillText(s, Math.sin(a * D) * r, -Math.cos(a * D) * r); }, txt(s, y, px, dx = 0, col = ink) { x.fillStyle = col; x.font = `600 ${px}px ${font}`; x.fillText(s, dx, y); }, arc(a, b, col, r = 238, w = 10) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, (a - 90) * D, (b - 90) * D); x.stroke(); },
      dial(f, a, b, M, m, o = {}) { const R = o.r || 232, n = Math.round((b - a) / m); for (let i = 0; i <= n; i++) { const v = a + i * m, big = Math.abs(v / M - Math.round(v / M)) < 1e-6; t.tick(f(v), R - (big ? 34 : 19), R, big ? 6.5 : 3.2); if (big && !o.nonum) t.num(f(v), R - (o.nr || 64), String(Math.round(v / (o.div || 1))), o.px || 44); } } };
    faces.forEach((f, i) => { x.save(); x.translate((i % cols + 0.5) * N, (Math.floor(i / cols) + 0.5) * N); const g = x.createRadialGradient(0, 0, 40, 0, 0, 250); g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 254, 0, 7); x.fill(); x.fillStyle = x.strokeStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; f(t); x.restore(); });
  });
}
export function mounts({ cols, rows, face, nm, bezel, steel, knob, glass }) {
  const hands = {}, movers = new Set();
  const needle = (len, w, tail, parent, z, m = nm, spade) => { const s = new THREE.Shape(); s.moveTo(-w * 0.55, -tail); s.lineTo(w * 0.55, -tail); if (spade) { s.lineTo(w * 0.5, len * 0.45); s.lineTo(w * 1.7, len * 0.62); s.lineTo(0, len); s.lineTo(-w * 1.7, len * 0.62); s.lineTo(-w * 0.5, len * 0.45); } else { s.lineTo(w, len * 0.6); s.lineTo(0, len); s.lineTo(-w, len * 0.6); } s.closePath(); const n = new THREE.Mesh(new THREE.ShapeGeometry(s), m); n.position.z = z; parent.add(n); movers.add(n); return n; };
  const inst = (parent, id, x, y, r, name, { len = 0.8, square = false } = {}) => {
    const q = new THREE.Group(); q.position.set(x, y, 0.001); parent.add(q); const g = new THREE.CircleGeometry(r, 48), u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, (id % cols + u.getX(k)) / cols, 1 - (Math.floor(id / cols) + 1 - u.getY(k)) / rows); const f = new THREE.Mesh(g, face); f.position.z = 0.0012; f.receiveShadow = true; q.add(f);
    // vora: caixa quadrada o anell amb quatre cargols, com el muntatge posterior britànic
    if (square) { const s = new THREE.Shape(), w = r * 1.16; s.moveTo(-w, -w); s.lineTo(w, -w); s.lineTo(w, w); s.lineTo(-w, w); s.closePath(); const h = new THREE.Path(); h.absarc(0, 0, r * 0.97, 0, Math.PI * 2); s.holes.push(h); const b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: 40 }), bezel); b.castShadow = true; q.add(b); }
    else { const b = new THREE.Mesh(new THREE.TorusGeometry(r * 1.03, r * 0.075, 10, 48), bezel); b.position.z = 0.003; b.castShadow = true; q.add(b); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const k = square ? 1.0 : 0.84, s = new THREE.Mesh(new THREE.CylinderGeometry(0.0031, 0.0031, 0.0014, 12).rotateX(Math.PI / 2), steel); s.position.set(a * r * k, b * r * k, square ? 0.0056 : 0.0008); q.add(s); }
    if (name) { hands[name] = needle(r * len, r * 0.042, r * 0.2, q, 0.0036); const c = new THREE.Mesh(new THREE.CircleGeometry(r * 0.085, 16), knob); c.position.z = 0.0054; q.add(c); } if (glass) { const gl = new THREE.Mesh(new THREE.CircleGeometry(r, 32), glass); gl.position.z = 0.0066; gl.renderOrder = 5; q.add(gl); } return q;
  };
  return { hands, movers, needle, inst };
}
// disc amb shader propi, il·luminat per la llum de cabina
export const litShader = (L, E, uniforms, body, t) => new THREE.ShaderMaterial({ uniforms: { L, E, t: { value: t || null }, ...uniforms }, vertexShader: 'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 q; uniform sampler2D t; uniform vec3 L; uniform float E; ${body}` });
