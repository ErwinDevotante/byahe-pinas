// Dice: a real physics throw is simulated ahead of time, then replayed. The faces are
// renumbered before the throw so that it lands on the numbers the rules engine rolled.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mesh, group, mat } from './kit.js';

export const DECK_Y = .22, DECK_R = 4.3;
const S = 1.0, DT = 1 / 60;
const FACE = { 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1], 3: [1, 0, 0], 4: [-1, 0, 0] };
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
const Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0);

export function makeDie(color, pip) {
  const inner = group(mesh(new RoundedBoxGeometry(S, S, S, 5, .15), mat(color, { roughness: .28 })));
  const dot = new THREE.CircleGeometry(.098, 22);
  for (const [n, d] of Object.entries(FACE)) {
    const f = new THREE.Group(); f.quaternion.setFromUnitVectors(Z, new THREE.Vector3(...d));
    for (const [x, y] of PIPS[n]) { const m = mesh(dot, mat(pip, { roughness: .5 }), [x * .25, y * .25, S / 2 + .003], [0, 0, 0], n === '1' ? 1.7 : 1); m.castShadow = false; f.add(m); }
    inner.add(f);
  }
  const die = group(inner); die.userData.inner = inner;
  return die;
}

const topAxis = q => { // which local axis points up
  const u = UP.clone().applyQuaternion(q.clone().invert()), a = u.toArray(), k = a.map(Math.abs).indexOf(Math.max(...a.map(Math.abs)));
  const v = [0, 0, 0]; v[k] = Math.sign(a[k]);
  return { v: new THREE.Vector3(...v), flat: Math.abs(a[k]) };
};

function simulate(ang) {
  const w = new CANNON.World({ gravity: new CANNON.Vec3(0, -26, 0) });
  const m = new CANNON.Material(); w.addContactMaterial(new CANNON.ContactMaterial(m, m, { friction: .22, restitution: .38 }));
  const floor = new CANNON.Body({ mass: 0, material: m, shape: new CANNON.Plane() }); floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0); floor.position.y = DECK_Y; w.addBody(floor);
  for (let k = 0; k < 12; k++) { // ring of walls inside the rope rail
    const a = k * Math.PI / 6, b = new CANNON.Body({ mass: 0, material: m, shape: new CANNON.Plane() });
    b.position.set(Math.sin(a) * (DECK_R - .55), 0, Math.cos(a) * (DECK_R - .55)); b.quaternion.setFromEuler(0, a + Math.PI, 0); w.addBody(b);
  }
  const R = (a, b) => a + Math.random() * (b - a), h = S / 2;
  const dice = [-1, 1].map(s => {
    const b = new CANNON.Body({ mass: 1, material: m, shape: new CANNON.Box(new CANNON.Vec3(h, h, h)), linearDamping: .12, angularDamping: .16 });
    const p = new THREE.Vector3(s * .8, 3.1 + R(0, .5), 2.6).applyAxisAngle(UP, ang), v = new THREE.Vector3(R(-1.5, 1.5), R(-1, 2), R(-10, -7.5)).applyAxisAngle(UP, ang);
    b.position.set(p.x, p.y, p.z); b.velocity.set(v.x, v.y, v.z); b.angularVelocity.set(R(-14, 14), R(-9, 9), R(-14, 14)); b.quaternion.setFromEuler(R(0, 6), R(0, 6), R(0, 6));
    w.addBody(b); return b;
  });
  const frames = [], hits = []; let calm = 0, lastV = [0, 0];
  for (let f = 0; f < 330 && calm < 14; f++) {
    w.step(DT);
    frames.push(dice.map(b => [b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]));
    dice.forEach((b, k) => { if (b.velocity.y - lastV[k] > 1.6) hits.push([f, Math.min(1, (b.velocity.y - lastV[k]) / 9)]); lastV[k] = b.velocity.y; });
    calm = dice.every(b => b.velocity.length() < .12 && b.angularVelocity.length() < .2) ? calm + 1 : 0;
  }
  const ok = calm >= 14 && dice.every(b => topAxis(new THREE.Quaternion().copy(b.quaternion)).flat > .995 && Math.abs(b.position.y - DECK_Y - h) < .06);
  return ok ? { frames, hits } : null;
}

/** Plan a throw from the given board side that shows `values`. */
export function planThrow(side, dice, values) {
  let sim = null; for (let n = 0; n < 24 && !sim; n++) sim = simulate(side * Math.PI / 2);
  const flat = [-1, 1].map(s => [s * .9, DECK_Y + S / 2, 0, 0, 0, 0, 1]);
  sim ||= { frames: Array(40).fill(flat), hits: [[0, .5]] };
  const end = sim.frames.at(-1);
  dice.forEach((d, k) => d.userData.inner.quaternion.setFromUnitVectors(new THREE.Vector3(...FACE[values[k]]), topAxis(new THREE.Quaternion(...end[k].slice(3))).v));
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  return {
    sec: sim.frames.length * DT, hits: sim.hits.map(([f, v]) => [f * DT, v]),
    rest: new THREE.Vector3((end[0][0] + end[1][0]) / 2, DECK_Y + .4, (end[0][2] + end[1][2]) / 2),
    seek(sec) {
      const x = Math.min(sim.frames.length - 1.001, Math.max(0, sec / DT)), i = Math.floor(x), t = x - i;
      dice.forEach((d, k) => {
        const a = sim.frames[i][k], b = sim.frames[Math.min(i + 1, sim.frames.length - 1)][k];
        d.position.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
        d.quaternion.copy(qa.set(a[3], a[4], a[5], a[6])).slerp(qb.set(b[3], b[4], b[5], b[6]), t);
      });
    },
  };
}
/** The number showing on a die at rest; used by the self-check. */
export function readDie(d) {
  const q = d.quaternion.clone().multiply(d.userData.inner.quaternion);
  return +Object.entries(FACE).map(([n, v]) => [n, new THREE.Vector3(...v).applyQuaternion(q).y]).sort((a, b) => b[1] - a[1])[0][0];
}
