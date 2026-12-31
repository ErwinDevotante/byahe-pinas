// The six playing pieces. Every model faces +x and stands on y = 0.
import * as THREE from 'three';
import { withKind } from './surface.js';
import { mesh, box, cyl, ball, group, lathe, mat } from './kit.js';
import { PINAS_GAIT, PINAS_PIECES } from './pinas.js';
import { MODERN_GAIT, MODERN_PIECES } from './modern.js';
import { LOOK_GAIT, SPACE_PIECES, WORLD_PIECES } from './looks.js';
import { Box3 } from 'three';
const P = Math.PI;

const build = {
  tugboat() {
    const s = new THREE.Shape(); s.moveTo(-.5, -.24); s.lineTo(.18, -.26); s.quadraticCurveTo(.5, -.2, .66, 0); s.quadraticCurveTo(.5, .2, .18, .26); s.lineTo(-.5, .24); s.quadraticCurveTo(-.6, 0, -.5, -.24);
    const hull = (h, y, k, c) => mesh(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2 }), c, [0, y, 0], [-P / 2, 0, 0], [k, k, 1]);
    const funnel = group(mesh(cyl(.09, .11, .36), '#f4b723'), mesh(cyl(.105, .105, .09), '#143c46', [0, .13, 0])); funnel.position.set(-.2, .82, 0); funnel.rotation.z = .12;
    return group(hull(.14, .05, .9, '#b9301c'), hull(.14, .2, 1, '#1d5566'), mesh(box(.98, .03, .4), '#d9a066', [-.02, .385, 0]),
      mesh(box(.42, .3, .32), '#f7fbf8', [.04, .55, 0]), mesh(box(.5, .05, .4), '#e8472c', [.04, .725, 0]),
      ...[-.09, .06, .19].map(x => mesh(box(.09, .11, .335), mat('#8fd7e6', { roughness: .2 }), [x, .59, 0])), mesh(box(.43, .11, .2), mat('#8fd7e6', { roughness: .2 }), [.045, .59, 0]),
      funnel, ...[-.36, -.1, .16].flatMap(x => [1, -1].map(z => mesh(new THREE.TorusGeometry(.075, .033, 8, 16), '#222f33', [x, .24, z * .275]))));
  },
  lantern() {
    const glow = mat('#ffd873', { emissive: '#ffab2e', emissiveIntensity: 1.6 });
    return group(mesh(lathe([[0, 0], [.34, 0], [.36, .07], [.24, .15], [.24, .2], [0, .2]]), '#a83a22'),
      mesh(lathe([[0, .2], [.18, .2], [.25, .34], [.25, .5], [.17, .68], [0, .68]]), mat('#ffe7a8', { transparent: true, opacity: .42, roughness: .1, depthWrite: false })),
      mesh(lathe([[0, .24], [.07, .27], [.1, .38], [.05, .5], [0, .6]]), glow),
      ...[0, 1, 2, 3].map(k => mesh(cyl(.02, .02, .52, 8), '#7f2917', [Math.cos(k * P / 2 + P / 4) * .27, .44, Math.sin(k * P / 2 + P / 4) * .27])),
      mesh(new THREE.TorusGeometry(.275, .02, 8, 28), '#7f2917', [0, .44, 0], [P / 2, 0, 0]),
      mesh(lathe([[0, .98], [.07, .97], [.08, .88], [.17, .82], [.29, .72], [.29, .67], [0, .67]]), '#a83a22'),
      mesh(new THREE.TorusGeometry(.2, .024, 8, 24, P), '#d9a441', [0, .92, 0]));
  },
  fox() {
    const o = '#e5732b', w = '#fdf1e2', d = '#3a2420';
    const tail = group(mesh(ball(.17), o, [-.1, .06, 0], [0, 0, -.7], [1.7, .9, .9]), mesh(ball(.12), w, [-.31, .24, 0], [0, 0, -.7], [1.35, .85, .85])); tail.position.set(-.34, .42, 0);
    const head = group(mesh(ball(.25), o, [0, 0, 0], [0, 0, 0], [1, .88, 1.05]), mesh(new THREE.ConeGeometry(.145, .32, 16), w, [.25, -.07, 0], [0, 0, -P / 2]), mesh(ball(.045), d, [.41, -.065, 0]),
      ...[1, -1].flatMap(z => [mesh(new THREE.ConeGeometry(.11, .27, 4), o, [-.04, .27, z * .16], [z * .2, P / 4, 0]), mesh(new THREE.ConeGeometry(.06, .15, 4), d, [.0, .3, z * .165], [z * .2, P / 4, 0]), mesh(ball(.034), d, [.2, .06, z * .125]), mesh(ball(.11), w, [.11, -.1, z * .13], [0, 0, 0], [1, .75, .8])]));
    head.position.set(.3, .73, 0);
    return group(mesh(ball(.27), o, [-.04, .42, 0], [0, 0, .12], [1.45, .9, .88]), mesh(ball(.18), w, [.24, .43, 0], [0, 0, 0], [.75, 1.05, .85]), head, tail,
      ...[[.2, 1], [.2, -1], [-.24, 1], [-.24, -1]].flatMap(([x, z]) => [mesh(cyl(.065, .055, .3, 12), o, [x, .2, z * .14]), mesh(cyl(.062, .068, .1, 12), d, [x, .05, z * .14])]));
  },
  teapot() {
    const b = '#3a8fb0', g = '#f7fbf8';
    const spout = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[.28, .3], [.46, .36], [.52, .55], [.64, .66]].map(p => new THREE.Vector3(p[0], p[1], 0))), 20, .062, 12);
    return group(mesh(lathe([[0, 0], [.2, 0], [.21, .05], [.33, .16], [.38, .32], [.33, .5], [.2, .6], [0, .6]]), b), mesh(lathe([[.383, .27], [.387, .32], [.383, .37], [.36, .37], [.36, .27]]), g),
      mesh(lathe([[0, .75], [.03, .74], [.13, .68], [.22, .6], [.22, .57], [0, .57]]), g), mesh(ball(.06), '#e8472c', [0, .78, 0]),
      mesh(spout, b), mesh(new THREE.TorusGeometry(.19, .042, 10, 26, P * 1.15), b, [-.34, .34, 0], [0, 0, P * .43]),
      ...[0, 1, 2, 3, 4, 5].map(k => mesh(ball(.035, 10), '#f4b723', [Math.cos(k * P / 3 + .3) * .345, .47, Math.sin(k * P / 3 + .3) * .345])));
  },
  kite() {
    const tri = (a, b, c, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); g.computeVertexNormals(); return mesh(g, mat(col, { side: THREE.DoubleSide, roughness: .75 })); };
    const T = [.12, .62, 0], B = [-.1, -.6, 0], L = [0, .14, .42], R = [0, .14, -.42], C = [.12, .14, 0];
    const sail = group(tri(T, L, C, '#ee4f7c'), tri(T, C, R, '#f8c630'), tri(B, C, L, '#f8c630'), tri(B, R, C, '#2f8fd0'),
      ...[[0, -.72], [-.1, -.86], [-.04, -1.0]].flatMap(([x, y], k) => [1, -1].map(z => mesh(new THREE.ConeGeometry(.055, .13, 8), ['#2f8fd0', '#ee4f7c', '#f8c630'][k], [x - .1, y + .02, z * .06], [z * P / 2, 0, 0]))));
    sail.position.set(0, 1.12, 0); sail.rotation.set(0, .5, -.22); sail.userData.sway = 1;
    return group(mesh(cyl(.2, .25, .12), '#d9a066', [0, .06, 0]), mesh(cyl(.02, .02, .95, 8), '#f7fbf8', [.02, .58, 0], [0, 0, -.04]), mesh(cyl(.09, .09, .16, 14), '#e8472c', [0, .19, 0]), sail);
  },
  cactus() {
    const c = '#3f9a5a', d = '#2f7d49';
    const arm = z => { const a = group(mesh(new THREE.CapsuleGeometry(.085, .15, 6, 14), c, [0, 0, z * .12], [P / 2, 0, 0]), mesh(new THREE.CapsuleGeometry(.085, .2, 6, 14), c, [0, .13, z * .24])); a.position.set(0, z > 0 ? .62 : .54, z * .14); return a; };
    return group(mesh(lathe([[0, 0], [.2, 0], [.27, .24], [.3, .24], [.3, .31], [.24, .31], [.24, .28], [0, .28]]), '#d8653c'), mesh(cyl(.235, .235, .02), '#5a3a28', [0, .285, 0]),
      mesh(new THREE.CapsuleGeometry(.19, .46, 8, 20), c, [0, .66, 0]), ...[0, 1, 2, 3, 4, 5, 6, 7].map(k => mesh(new THREE.CapsuleGeometry(.018, .44, 4, 6), d, [Math.cos(k * P / 4) * .185, .66, Math.sin(k * P / 4) * .185])), arm(1), arm(-1),
      ...[0, 1, 2, 3, 4].map(k => mesh(ball(.06, 10), '#ff7fa6', [Math.cos(k * P * .4) * .075, 1.1, Math.sin(k * P * .4) * .075])), mesh(ball(.05, 10), '#f8c630', [0, 1.13, 0]),
      ...[1, -1].map(z => mesh(ball(.03, 10), '#143c46', [.185, .8, z * .07])), mesh(new THREE.TorusGeometry(.045, .012, 6, 12, P), '#143c46', [.19, .73, 0], [P, P / 2, 0]));
  },
};
export const PIECES = Object.keys(build), PIECES_PINAS = Object.keys({ ...PINAS_PIECES, ...MODERN_PIECES });
export const SETS = { '': PIECES, pinas: PIECES_PINAS, world: [...Object.keys(WORLD_PIECES), ...PIECES], space: Object.keys(SPACE_PIECES) };
Object.assign(build, PINAS_PIECES, MODERN_PIECES, WORLD_PIECES, SPACE_PIECES);

/** How each piece travels one space; t runs 0..1. */
export const GAIT = {
  tugboat: t => ({ y: .08 * Math.sin(t * P), rz: .13 * Math.sin(t * P * 2), rx: .07 * Math.sin(t * P * 2) }),
  lantern: t => ({ y: .5 * Math.sin(t * P), rz: .34 * Math.sin(t * P * 2) }),
  fox: t => ({ y: .75 * Math.sin(t * P), rz: .55 * Math.cos(t * P) * Math.sin(t * P) ** .5, sy: 1 + .1 * Math.sin(t * P) }),
  teapot: t => ({ y: .26 * Math.abs(Math.sin(t * P * 2)), rx: .28 * Math.sin(t * P * 2) }),
  kite: t => ({ y: .95 * Math.sin(t * P), rx: .3 * Math.sin(t * P * 2), rz: -.2 * Math.sin(t * P) }),
  ...PINAS_GAIT, ...MODERN_GAIT, ...LOOK_GAIT,
  cactus: t => ({ y: .55 * Math.max(0, Math.sin((t * 1.3 - .15) * P)), sy: 1 + (t < .12 || t > .88 ? -.24 : .13 * Math.sin(t * P)) }),
};

export function makePiece(kind, color) {
  const body = withKind(['kalabaw', 'tarsier', 'agila', 'fox', 'cactus'].includes(kind) ? 'plush' : ['mango', 'halohalo'].includes(kind) ? 'food' : 'toy', build[kind]);
  const root = group(mesh(cyl(.5, .54, .1, 36), mat(color, { roughness: .4 }), [0, .05, 0]), body);
  body.position.y = .1; root.scale.setScalar(1.12);
  root.userData = { body, kind };
  return root;
}
// Where a rider sits, as [forward, up, sideways]; other pieces use the top of the model.
const SEAT = { airplane: [-.05, .64, 0], balloon: [0, 1.32, 0], suitcase: [0, .74, 0], camera: [0, .7, 0], globe: [0, 1.06, 0], taxicab: [-.05, .66, 0], rocketship: [-.06, .1, .42], ufo: [0, .76, 0], rover: [-.06, .5, 0], satellite: [0, .72, 0], robot: [0, .97, 0], comet: [.15, .86, 0], jeepney: [-.2, .9, 0], tricycle: [-.1, 1.0, 0], bangka: [-.3, .2, 0], salakot: [0, .72, 0], mango: [0, .82, 0], parol: [0, .12, .3], ejeep: [-.1, .84, 0], habal: [-.18, .46, 0], kalabaw: [-.05, .84, 0], tarsier: [-.02, .98, 0], halohalo: [0, .82, 0], agila: [-.12, .84, 0], tugboat: [-.02, .74, 0], lantern: [0, .9, 0], fox: [-.08, .6, 0], teapot: [0, .7, 0], kite: [-.32, .1, 0], cactus: [0, 1.0, 0] };
export function mount(piece, rider) {
  const u = piece.userData; if (u.rider) u.body.remove(u.rider); u.rider = null; if (!rider) return;
  const s = SEAT[u.kind] || [0, new Box3().setFromObject(u.body).max.y, 0]; rider.scale.setScalar(.6); rider.position.set(s[0], s[1], s[2]); u.body.add(rider); u.rider = rider;
}
export function pose(piece, t) {
  const g = GAIT[piece.userData.kind](t), b = piece.userData.body, s = g.sy ?? 1;
  b.rotation.set(g.rx || 0, 0, g.rz || 0); b.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
  return g.y || 0;
}
