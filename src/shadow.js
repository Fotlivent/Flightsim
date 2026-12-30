import * as THREE from 'three';
import { U, COMMON } from './glsl.js';
// Ombres del món: arbres, públic, talussos, edificis, portaavions i muntanyes. Quatre mapes en un atles, de ±26 m
// a ±15 km. Cada un es torna a dibuixar només quan la càmera s'ha mogut prou: entremig es
// desplaça la matriu, perquè el món és relatiu a la càmera.
export const CASC = [[26, 700], [150, 1500], [1300, 5000], [15000, 40000]], DF = 'void main(){ gl_FragColor = vec4(1.); }';
const V3 = THREE.Vector3, S = new THREE.Sphere(), P = new V3(), M = new THREE.Matrix4(), T = new THREE.Matrix4(), HALF = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
export const depthMat = (vertexShader, uniforms, o = {}, f = DF) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: f, uniforms, side: THREE.DoubleSide, ...o });
const ground = depthMat(COMMON + 'void main(){ vec4 w = modelMatrix * vec4(position, 1.); w.y -= dot(w.xz, w.xz) / (2. * RE); gl_Position = projectionMatrix * viewMatrix * w; }', U);
export class WorldShadow {
  constructor(r, world, terrain) {
    this.r = r; this.world = world; this.terrain = terrain; this.casters = []; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.cam.layers.set(1); this.cam.up.set(0, 0, 1); this.fr = new THREE.Frustum(); this.c = CASC.map(() => ({ at: null, m: new THREE.Matrix4(), sun: new V3(), t: 0 })); this.size(2048); this.n = 0;
  }
  size(s) {
    if (s === this.s) return; this.s = s; this.rt?.dispose(); this.rt?.depthTexture.dispose(); this.c.forEach(c => { c.at = null; }); if (!s) { this.rt = null; U.uWS.value = null; U.uWOn.value = 0; return; }
    const d = new THREE.DepthTexture(s * 2, s * 2, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; this.rt = new THREE.WebGLRenderTarget(s * 2, s * 2, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d }); U.uWS.value = d;
  }
  // q: malla; m: material de profunditat; de quin mapa a quin mapa surt
  add(q, m, a = 0, b = 2) { q.sh = m; q.ca = a; q.cb = b; this.casters.push(q); }
  drop(q) { const i = this.casters.indexOf(q); if (i >= 0) this.casters.splice(i, 1); }
  // quins mapes calen, segons el vehicle i l'altura sobre el terreny
  update(cam, fwd, agl, car, inside, focus) {
    const sun = U.uSun.value, on = this.s && sun.y > 0.012; U.uWOn.value = on ? Math.min(1, (sun.y - 0.012) / 0.05) : 0; if (!on) return; const use = [car || agl < 40, car || agl < 260, agl < 3200, true]; this.n++; let budget = 1;
    for (let i = 0; i < 4; i++) {
      const c = this.c[i], [R] = CASC[i], k = U.uWM.value[i]; if (!use[i]) { k.makeScale(0, 0, 0); k.elements[12] = k.elements[13] = -9; c.at = null; continue; }
      const lead = i === 3 ? 0.35 : i === 0 ? 0.55 : 0.7, C = i === 0 && !inside && focus ? focus : cam, L = Math.hypot(fwd.x, fwd.z) || 1, w = [C[0] + fwd.x / L * R * lead, cam[1] - Math.min(i === 0 ? 1e9 : agl, agl), C[2] + fwd.z / L * R * lead], mv = c.at ? Math.hypot(w[0] - c.at[0], w[1] - c.at[1], w[2] - c.at[2]) : 1e9, old = this.n - c.t;
      const due = !c.at || i === 0 && (old > 2 || mv > 2.5) || i && mv > R * 0.12 && old > (i === 1 ? 2 : 8) || c.sun.angleTo(sun) > (i === 3 ? 0.01 : 0.004) || i > 1 && this.dirty && old > 40;
      if (due && (i === 0 || !c.at || budget-- > 0)) { this.draw(i, w, cam); c.t = this.n; if (i === 3) this.dirty = false; }
      k.multiplyMatrices(c.m, T.makeTranslation(cam[0] - c.o[0], cam[1] - c.o[1], cam[2] - c.o[2]));
    }
  }
  draw(i, w, cam) {
    const { r, cam: q, world, terrain } = this, c = this.c[i], [R, D] = CASC[i], sun = U.uSun.value, s = this.s; c.at = w; c.o = [...cam]; c.sun.copy(sun);
    q.left = q.bottom = -R; q.right = q.top = R; q.near = 0; q.far = 2 * D; P.set(w[0] - cam[0], w[1] - cam[1], w[2] - cam[2]); q.position.copy(P).addScaledVector(sun, D); q.lookAt(P); q.updateMatrixWorld();
    // encaixa al gra del mapa: sense formigueig quan la càmera avança
    { const t = 2 * R / s, X = P.setFromMatrixColumn(q.matrixWorld, 0), ax = X.x * w[0] + X.y * w[1] + X.z * w[2], fx = ax / t - Math.floor(ax / t); q.position.addScaledVector(X, -fx * t); const Y = P.setFromMatrixColumn(q.matrixWorld, 1), ay = Y.x * w[0] + Y.y * w[1] + Y.z * w[2], fy = ay / t - Math.floor(ay / t); q.position.addScaledVector(Y, -fy * t); }
    q.updateProjectionMatrix(); q.updateMatrixWorld(true); c.m.multiplyMatrices(HALF, M.multiplyMatrices(q.projectionMatrix, q.matrixWorldInverse)); this.fr.setFromProjectionMatrix(M);
    const sw = [], put = (o, m) => { sw.push(o, o.material, o.visible, o.layers.mask); o.material = m; o.layers.enable(1); }, group = [];
    for (const t of terrain.tiles.values()) if (t.mesh) { group.push(t.mesh, t.mesh.visible); t.mesh.visible = false; }
    for (const t of terrain.leaf) { const m = t.mesh, dx = t.cx - cam[0], dz = t.cz - cam[2]; S.center.set(dx, (t.lo + t.hi) / 2 - cam[1] - (dx * dx + dz * dz) / 12742000, dz); S.radius = Math.hypot(t.rad, (t.hi - t.lo) / 2) + 20; if (!this.fr.intersectsSphere(S)) continue; m.position.set(dx, -cam[1], dz); m.visible = true; put(m, ground); if (t.extra && i < 3) for (const e of t.extra) if (e.sh) put(e, e.sh); }
    for (const o of this.casters) { if (i < o.ca || i > o.cb || !o.visible) continue; const b = o.frustumCulled && o.geometry.boundingSphere; if (b) { S.center.copy(b.center).add(o.position); S.radius = b.radius; if (!this.fr.intersectsSphere(S)) continue; } put(o, o.sh); }
    this.rt.viewport.set((i & 1) * s, (i >> 1) * s, s, s); this.rt.scissor.copy(this.rt.viewport); this.rt.scissorTest = true; r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); r.render(world, q);
    for (let k = 0; k < sw.length; k += 4) { sw[k].material = sw[k + 1]; sw[k].visible = sw[k + 2]; sw[k].layers.mask = sw[k + 3]; } for (let k = 0; k < group.length; k += 2) group[k].visible = group[k + 1];
  }
}
