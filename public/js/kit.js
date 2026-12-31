// Shared helpers: tweening on a game clock, board geometry, mesh shorthands.
import * as THREE from 'three';

export const ease = {
  io: t => (t < .5 ? 4 * t ** 3 : 1 - ((-2 * t + 2) ** 3) / 2),
  out: t => 1 - (1 - t) ** 3,
  back: t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
  lin: t => t,
};
const live = new Set();
export const clock = { pace: 1, t: 0 };
export function tween(sec, fn, e = ease.io) {
  return new Promise(done => live.add({ sec, fn, e, t: 0, done }));
}
export const wait = sec => tween(sec, () => {});
export function tick(dt) {
  clock.t += dt;
  for (const w of [...live]) {
    w.t = Math.min(1, w.t + dt * clock.pace / w.sec);
    w.fn(w.e(w.t), w.t);
    if (w.t >= 1) { live.delete(w); w.done(); }
  }
}

// Board: 24 x 24 units, centred on the origin. Space 0 is front left; travel runs
// along the front to the right, then anticlockwise seen from above.
export const HALF = 12;
export const sideOf = i => Math.floor(i / 10);
export const yaw = i => sideOf(i) * Math.PI / 2;
export const alongOf = i => (i % 10 === 0 ? -10.5 : -10 + 2 * (i % 10));
/** Side-local point (a along travel, y up, o outward) to world. */
export const at = (side, a, y, o) => new THREE.Vector3(a, y, o).applyAxisAngle(THREE.Object3D.DEFAULT_UP, side * Math.PI / 2);

const mats = new Map();
export function mat(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: .62, ...o }));
  return mats.get(k);
}
export function mesh(geo, material, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const m = new THREE.Mesh(geo, typeof material === 'string' ? mat(material) : material);
  m.position.set(...p); m.rotation.set(...r);
  Array.isArray(s) ? m.scale.set(...s) : m.scale.setScalar(s);
  m.castShadow = m.receiveShadow = true;
  return m;
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);
export const ball = (r, n = 20) => new THREE.SphereGeometry(r, n, Math.ceil(n * .7));
export const group = (...kids) => { const g = new THREE.Group(); g.add(...kids); return g; };
export const lathe = (pts, n = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
/** Triangular prism: ridge along z. */
export function prism(w, h, d) {
  const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [0, h]].map(p => new THREE.Vector2(...p)));
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}
export function seeded(s) { return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
export function dispose(o) { o.removeFromParent(); o.traverse(c => { if (c.geometry && !c.geometry.userData.keep) c.geometry.dispose(); }); }

/** Joins a static model into one mesh per material, so detailed models stay cheap to draw. */
export function bake(root) {
  const by = new Map(); root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
  root.traverse(o => {
    if (!o.isMesh) return; const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(inv.clone().multiply(o.matrixWorld)); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g);
  });
  const out = new THREE.Group(); out.position.copy(root.position); out.quaternion.copy(root.quaternion); out.scale.copy(root.scale);
  for (const [m, list] of by) {
    const n = list.reduce((t, g) => t + g.attributes.position.count, 0), geo = new THREE.BufferGeometry();
    for (const k of ['position', 'normal']) { const a = new Float32Array(n * 3); let at = 0; for (const g of list) { a.set(g.attributes[k].array, at); at += g.attributes[k].array.length; } geo.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
    list.forEach(g => g.dispose()); const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = !m.transparent; out.add(q);
  }
  return out;
}
