// Builds a player's 3D head and body from a scanned or made-up face. Used by the big screen and the phone preview.
import * as THREE from 'three';
import { surface as textured } from './surface.js';
import { loops, unpack } from './facemath.js';
const P = Math.PI, V = (...a) => new THREE.Vector3(...a), std = (color, o = {}) => textured(new THREE.MeshStandardMaterial({ color, roughness: .74, ...o }), o.transparent || o.metalness || o.bumpMap ? '' : (o.roughness ?? .74) >= .7 ? 'cloth' : Math.abs(o.roughness - .61) < .02 ? 'skin' : 'toy');
const add = (g, geo, m, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => { const x = new THREE.Mesh(geo, m); x.position.set(...p); x.rotation.set(...r); Array.isArray(s) ? x.scale.set(...s) : x.scale.setScalar(s); x.castShadow = x.receiveShadow = true; g.add(x); return x; };
const paint = (w, h, f, wrap) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
/** Surface from rows of points; every row has the same length. */
function sheet(rows, mat, closed) {
  const n = rows[0].length, pos = [], uv = [], idx = [], m = closed ? n : n - 1;
  rows.forEach((r, j) => r.forEach((p, i) => { pos.push(...p); uv.push(i / n, j / (rows.length - 1)); }));
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < m; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
  if (closed) { // make every wrapped surface face outwards
    const R = rows[rows.length >> 1], c = R.reduce((q, p) => q.map((v, k) => v + p[k] / n), [0, 0, 0]), a = (rows.length >> 1) * n; let out = 0; for (let i = 0; i < n; i++) { const o = V(...R[i]), u = V(...pos.slice((a - n + i) * 3, (a - n + i) * 3 + 3)).sub(o), v = V(...R[(i + 1) % n]).sub(o); out += v.cross(u).dot(o.clone().sub(V(...c))); } if (out < 0) for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  mat.side = THREE.DoubleSide; const x = new THREE.Mesh(g, mat); x.castShadow = x.receiveShadow = true; return x;
}
/** A tapering limb along a curve, with rounded ends. */
function limb(pts, radii, mat, sides = 14) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), N = 18, f = c.computeFrenetFrames(N), rows = [], R = t => { const k = t * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(k)); return radii[i] + (radii[i + 1] - radii[i]) * (k - i); };
  for (let j = 0; j <= N; j++) { const p = c.getPointAt(j / N), r = R(j / N); rows.push([...Array(sides)].map((_, i) => { const a = i * 2 * P / sides; return p.clone().addScaledVector(f.normals[j], Math.cos(a) * r).addScaledVector(f.binormals[j], Math.sin(a) * r).toArray(); })); }
  const g = new THREE.Group(); g.add(sheet(rows, mat, true)); add(g, new THREE.SphereGeometry(radii[0], 14, 10), mat, pts[0]); add(g, new THREE.SphereGeometry(radii.at(-1), 14, 10), mat, pts.at(-1)); return g;
}

// ---------- hair: strands are painted, locks are modelled
const HAIR = new Map();
function hairMat(color) {
  if (HAIR.has(color)) return HAIR.get(color);
  const map = paint(512, 64, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); for (let k = 0; k < 420; k++) { g.strokeStyle = k % 3 ? mix(color, '#000000', .55) : mix(color, '#ffe9cf', .22); g.globalAlpha = .16 + (k * 7 % 10) / 28; g.lineWidth = .7 + k % 3 * .6; const x = (k * 197) % w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 3, h * .3, x - 3, h * .7, x + 1, h); g.stroke(); } }, true); map.repeat.set(2, 1);
  const m = std('#ffffff', { map, bumpMap: map, bumpScale: 1.4, roughness: .6, envMapIntensity: .4, side: THREE.DoubleSide }); HAIR.set(color, m); return m;
}
const CY = .05, noise = (a, j) => Math.sin(a * 13 + j * .35) * .55 + Math.sin(a * 29 - j * .22) * .45;
/** Rows sweeping from the rim of the face round the back of the head. grow(angle) pushes a column outwards. */
function sweep(rim, { rows = 18, back = .6, grow = () => 1, lock = 0, from = 0 } = {}) {
  const out = []; for (let j = from; j <= rows; j++) { const f = j / rows * P / 2, s = Math.sin(f), d = Math.sin(2 * f); out.push(rim.map(p => { const a = Math.atan2(p.x, p.y - CY), g = grow(Math.abs(a)) * (1 + lock * noise(a, j) * Math.min(1, j / 4) * (1 - (j / rows) ** 6)), low = p.y < CY, c = Math.cos(f) + (low ? -.07 : .18) * d; return [p.x * (Math.cos(f) + .17 * d) * g, CY + (p.y - CY) * c * g + (low ? 0 : .2 * d * Math.min(1, (p.y - CY) / .42)), p.z * (1 - s) - back * s * Math.max(1, g)]; })); } return out;
}

/** Head only: the face is one unit tall, looks along +z and sits around the origin. */
export function makeHead(face) {
  const { p, uv, i } = unpack(face), { hair, hairColor, skin, extra } = face.look, g = new THREE.Group(), n = p.length / 3, idx = [...i];
  const pos = Float32Array.from(p, v => v / 20000), tex = Float32Array.from(uv, (v, k) => (k % 2 ? 1 - v / 65535 : v / 65535)), at = k => V(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(tex, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  let ok; g.userData.ready = new Promise(r => { ok = r; }); const map = new THREE.TextureLoader().load(face.tex, ok, undefined, ok); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  add(g, geo, textured(new THREE.MeshStandardMaterial({ map, roughness: .58 }), 'skin'));
  const ids = loops(idx)[0], rim = ids.map(at), w = Math.max(...rim.map(q => Math.abs(q.x))), S = std(skin, { roughness: .6 }), H = hairMat(hairColor);
  const surface = (x, y) => { let best = 9, z = 0; for (let k = 0; k < n; k++) { const d = (pos[k * 3] - x) ** 2 + (pos[k * 3 + 1] - y) ** 2; if (d < best) { best = d; z = pos[k * 3 + 2]; } } return z; };
  // skull, joined to the face with shared shading so that no seam shows
  const skull = sheet(sweep(rim, { back: .58 }), S, true); g.add(skull);
  { const a = geo.attributes.normal, b = skull.geometry.attributes.normal, flip = V(b.getX(0), b.getY(0), b.getZ(0)).dot(rim[0].clone().setZ(0)) < 0 ? -1 : 1, all = b.array; if (flip < 0) { for (let k = 0; k < all.length; k++) all[k] *= -1; const x = skull.geometry.index.array; for (let k = 0; k < x.length; k += 3) [x[k + 1], x[k + 2]] = [x[k + 2], x[k + 1]]; } ids.forEach((v, k) => { const q = V(a.getX(v), a.getY(v), a.getZ(v)).add(V(b.getX(k), b.getY(k), b.getZ(k))).normalize(); a.setXYZ(v, q.x, q.y, q.z); b.setXYZ(k, q.x, q.y, q.z); }); }
  // neck, leaning back into the shoulders
  g.add(sheet([[.0, w * .5, -.12], [-.3, w * .5, -.13], [-.48, w * .49, -.17], [-.62, w * .5, -.17], [-.74, w * .46, -.14]].map(([y, r, z]) => [...Array(24)].map((_, k) => { const a = k * P / 12; return [Math.sin(a) * r, y, z + Math.cos(a) * r * .92]; })), S, true));
  if (hair !== 'hijab') for (const s of [-1, 1]) { // ears: rim, bowl and lobe
    const e = new THREE.Group(), D = std(mix(skin, '#5a2413', .3)); add(e, new THREE.SphereGeometry(.12, 18, 14), S, [0, 0, 0], [0, 0, 0], [.32, 1, .66]); add(e, new THREE.TorusGeometry(.082, .021, 8, 22, P * 1.35), S, [s * .028, .024, 0], [0, P / 2, -.5], [1, 1.22, 1]); add(e, new THREE.SphereGeometry(.05, 12, 10), D, [s * .026, .0, .008], [0, 0, 0], [.35, 1.15, .8]); add(e, new THREE.SphereGeometry(.034, 10, 8), S, [s * .012, -.098, .014], [0, 0, 0], [.7, 1, 1]);
    e.position.set(s * w * 1.0, .0, -.13); e.rotation.set(-.12, s * .42, 0); g.add(e);
  }
  const cut = (lim, size, soft = .3) => a => (a < lim ? size : a > lim + soft ? .88 : size + (.88 - size) * (a - lim) / soft);
  /** Hair cap: the hairline rests on the forehead, rolls up into thickness, then sweeps back. */
  const cap = (mat, { lim = 1.75, size = 1.1, low = .87, back = .66, lock = .014, wave = 0, part = 0 } = {}) => {
    const grow = cut(lim, size), line = a => { const q = Math.abs(a); return q < 1.05 ? low + (1 - low) * (q / 1.05) ** 3 + wave * Math.sin(a * 11 + 1) + part * Math.sin(a * 1.4) : 1; }, front = (dk, lift) => rim.map(q => { const a = Math.atan2(q.x, q.y - CY), hid = grow(Math.abs(a)) < 1; if (hid) return [q.x * .84, CY + (q.y - CY) * .84, q.z - .16]; const k = Math.min(1, line(a) + dk), x = q.x * k, y = CY + (q.y - CY) * k; return [x, y, surface(x, y) + lift]; });
    return sheet([front(0, -.004), front(.02, .03 * (size - .9) * 4), front(.1, .04 * (size - .9) * 4), ...sweep(rim, { grow, back, lock })], mat, true);
  };
  if (hair === 'short') g.add(cap(H, { lock: .02, wave: .012, part: .035, size: 1.12 }));
  if (hair === 'buzz') g.add(cap(hairMat(mix(hairColor, skin, .28)), { size: 1.03, low: .93, back: .605, lock: 0 }));
  if (hair === 'fringe') g.add(cap(H, { low: .57, wave: .03, lock: .02, size: 1.12 }));
  if (hair === 'curly') { g.add(cap(H, { size: 1.08 })); const C = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.085, 2), H, 230), o = new THREE.Object3D(); let k = 0; for (const [j, row] of sweep(rim, { grow: cut(1.7, 1.13, .1), back: .68, rows: 11 }).entries()) row.forEach((q, c) => { const a = Math.abs(Math.atan2(rim[c].x, rim[c].y - CY)); if (a > 1.75 || (c + j) % 2 || k >= 230) return; o.position.set(q[0], q[1] + (j < 2 ? .02 : 0), q[2] + (j === 0 ? .03 : 0)); o.scale.setScalar(.8 + ((c * 7 + j * 5) % 6) * .08); o.rotation.set(c, j, c + j); o.updateMatrix(); C.setMatrixAt(k++, o.matrix); }); C.count = k; C.castShadow = true; g.add(C); }
  if (['long', 'pony', 'bun'].includes(hair)) {
    g.add(cap(H, { lim: hair === 'long' ? 2.1 : 1.85, low: .885, size: hair === 'long' ? 1.13 : 1.075, part: hair === 'long' ? .03 : 0, lock: hair === 'long' ? .016 : .006 }));
    if (hair === 'long') g.add(sheet([...Array(18)].map((_, j) => { const v = j / 17, e = v * v; return [...Array(56)].map((_, k) => { const th = (k / 55 - .5) * 3.95, r = 1 + .035 * Math.sin(th * 9 + v * 3) + .02 * Math.sin(th * 23), side = Math.abs(Math.sin(th)); return [Math.sin(th) * w * (1.0 + .13 * Math.min(1, v * 4) + .05 * Math.sin(v * P)) * r, .32 - v * 1.32 + e * (.1 * side + .03 * Math.sin(th * 14)), -.2 - Math.cos(th) * (.44 + .06 * Math.min(1, v * 4) - .1 * e) * r]; }); }), H));
    if (hair === 'pony') { add(g, new THREE.TorusGeometry(.085, .032, 8, 20), std('#ce1126'), [0, .33, -.7], [.5, 0, 0]); g.add(limb([[0, .33, -.68], [0, .34, -.86], [0, .08, -.98], [.03, -.32, -.93], [0, -.6, -.86]], [.07, .125, .14, .1, .015], H)); }
    if (hair === 'bun') { add(g, new THREE.SphereGeometry(.2, 22, 16), H, [0, .7, -.47], [.6, 0, 0], [1, .86, 1]); add(g, new THREE.TorusGeometry(.13, .06, 10, 26), H, [0, .74, -.49], [.95, 0, 0]); add(g, new THREE.TorusGeometry(.17, .022, 8, 26), std('#ce1126'), [0, .62, -.4], [P / 2 + .55, 0, 0]); }
  }
  if (hair === 'cap') {
    const C = std('#ce1126', { roughness: .85 }), N = std('#0038a8', { roughness: .85 }); g.add(cap(H, { size: 1.045, low: .97, lock: 0 })); g.add(cap(C, { lim: 1.32, size: 1.14, low: .84, back: .69, lock: 0 }));
    g.add(sheet([...Array(7)].map((_, j) => { const t = j / 6; return [...Array(21)].map((_, k) => { const a = (k / 20 - .5) * P, x = Math.sin(a) * w * .8, z0 = surface(x * .9, .4) - .03; return [x, .46 - .1 * t - .07 * Math.sin(a) ** 2, z0 + t * .42 * Math.cos(a) ** .6 + .02]; }); }), N));  add(g, new THREE.CylinderGeometry(.075, .075, .02, 24), std('#fcd116'), [0, .585, surface(0, .45) + .0], [P / 2 - .75, 0, 0]);
  }
  if (hair === 'salakot') {
    g.add(cap(H, { size: 1.05, low: .9 })); const woven = paint(256, 128, (c, W, h) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) { c.fillStyle = (x + y) % 2 ? '#d8b260' : '#c49a48'; c.fillRect(x * 8, y * 8, 8, 8); c.fillStyle = 'rgba(80,45,12,.25)'; c.fillRect(x * 8, y * 8 + ((x + y) % 2 ? 7 : 0), 8, 1); } }, true); woven.repeat.set(3, 1);
    const prof = [[1.02, 0], [1.03, .035], [.82, .17], [.52, .38], [.24, .57], [.1, .68], [0, .7]].map(q => new THREE.Vector2(...q)), h = new THREE.Group(); add(h, new THREE.LatheGeometry(prof, 40), std('#ffffff', { map: woven, side: THREE.DoubleSide, roughness: .85 })); add(h, new THREE.TorusGeometry(1.02, .022, 8, 48), std('#8a4b1e'), [0, .018, 0], [P / 2, 0, 0]); add(h, new THREE.ConeGeometry(.055, .16, 12), std('#fcd116', { metalness: .4, roughness: .35 }), [0, .76, 0]); h.position.set(0, .45, -.17); h.rotation.x = -.07; h.scale.setScalar(.9); g.add(h);
    for (const s of [-1, 1]) g.add(limb([[s * w * 1.04, .34, -.08], [s * w * .92, -.2, .02], [0, -.55, .16]], [.012, .012, .012], std('#8a4b1e'), 6));
  }
  if (hair === 'hijab') {
    const F = std(hairColor, { roughness: .92 }); g.add(cap(F, { lim: 4, size: 1.12, low: .84, back: .69, lock: .006 })); g.add(sheet([...Array(16)].map((_, j) => { const v = j / 15; return [...Array(48)].map((_, k) => { const a = k * P / 24, r = w * (.86 + v * .78) * (1 + .028 * Math.sin(a * 9 + v * 5) * v), fr = Math.cos(a) > 0 ? 1 : .94; return [Math.sin(a) * r * 1.02, -.32 - v * .58 - .12 * v * Math.max(0, Math.cos(a)), -.14 + Math.cos(a) * r * .84 * fr]; }); }), F, true)); g.add(limb([[-w * .7, -.4, .18], [0, -.56, .3], [w * .8, -.36, .06]], [.05, .075, .03], F)); add(g, new THREE.SphereGeometry(.024, 10, 8), std('#fcd116', { metalness: .5, roughness: .3 }), [w * .55, -.42, .24]);
  }
  if (extra && extra !== 'none') { // glasses sit on the eyes the scan found
    const mid = (...k) => k.reduce((q, x) => q.add(at(x)), V()).multiplyScalar(1 / k.length), E = n === 468 ? [mid(33, 133, 159, 145), mid(263, 362, 386, 374)] : [V(-w * .42, .14, surface(-w * .42, .14)), V(w * .42, .14, surface(w * .42, .14))], z = Math.max(E[0].z, E[1].z, surface(0, E[0].y) - .015) + .05, M = std(extra === 'shades' ? '#17191c' : '#2b2118', { roughness: .3 }), L = extra === 'shades' ? std('#1d2a33', { roughness: .08, metalness: .3 }) : std('#e4f2f7', { transparent: true, opacity: .2, roughness: .05, depthWrite: false });
    E.forEach((e, k) => { const s = k ? 1 : -1; add(g, new THREE.TorusGeometry(.118, .0125, 8, 30), M, [e.x, e.y - .005, z], [0, s * .14, 0], [1.12, .92, 1]); const l = add(g, new THREE.CircleGeometry(.112, 26), L, [e.x, e.y - .005, z], [0, s * .14, 0], [1.12, .92, 1]); l.castShadow = false; g.add(limb([[e.x + s * .13, e.y + .02, z - .01], [s * w * 1.02, e.y + .02, z * .5], [s * w * 1.05, .06, -.12]], [.012, .011, .009], M, 6)); }); g.add(limb([[E[0].x + .125, E[0].y + .015, z], [0, E[0].y + .035, z + .014], [E[1].x - .125, E[1].y + .015, z]], [.011, .011, .011], M, 6));
  }
  return g;
}

// ---------- clothes, painted flat and wrapped round the torso; the middle of the picture is the front
const FONT = '"Alfa Slab One", Impact, sans-serif';
const CLOTH = {
  jersey: c => (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); for (const x of [w * .25, w * .75]) { g.fillStyle = '#fff8e6'; g.fillRect(x - 24, 0, 48, h); g.fillStyle = '#fcd116'; g.fillRect(x - 24, 0, 8, h); g.fillRect(x + 16, 0, 8, h); } g.textAlign = 'center'; for (const x of [w * .5, 0, w]) { g.fillStyle = '#fff8e6'; g.strokeStyle = '#2b2118'; g.lineWidth = 7; g.lineJoin = 'round'; g.font = '800 37px Barlow, sans-serif'; g.fillText('BIYAHE', x, h * .4); g.font = `100px ${FONT}`; g.strokeText('63', x, h * .78); g.fillText('63', x, h * .78); } },
  barong: () => (g, w, h) => { g.fillStyle = '#f6ecd2'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(160,130,70,.13)'; g.lineWidth = 1; for (let x = 0; x < w; x += 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.fillStyle = 'rgba(255,250,235,.9)'; g.fillRect(w * .5 - 15, 0, 30, h); g.strokeStyle = '#c3a15a'; g.fillStyle = '#c3a15a'; for (const x of [-46, 46]) for (let y = 34; y < h; y += 34) { const X = w * .5 + x; g.lineWidth = 2.4; g.beginPath(); g.moveTo(X, y - 14); g.lineTo(X + 12, y); g.lineTo(X, y + 14); g.lineTo(X - 12, y); g.closePath(); g.stroke(); g.beginPath(); g.arc(X, y, 3.4, 0, 7); g.fill(); g.lineWidth = 1.6; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(X + s * 18, y, 5, 10, s * .6, 0, 7); g.stroke(); } } g.fillStyle = '#a98645'; for (let y = 24; y < h; y += 42) { g.beginPath(); g.arc(w * .5, y, 4.4, 0, 7); g.fill(); } },
  hoodie: c => (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.1)'; for (let x = 0; x < w; x += 6) g.fillRect(x, 0, 1.5, h); g.fillStyle = mix(c, '#000000', .25); g.fillRect(0, h - 26, w, 26); g.beginPath(); g.moveTo(w * .5 - 66, h - 34); g.lineTo(w * .5 - 48, h - 92); g.lineTo(w * .5 + 48, h - 92); g.lineTo(w * .5 + 66, h - 34); g.fill(); g.fillStyle = '#fcd116'; g.beginPath(); for (let k = 0; k < 16; k++) { const a = k * P / 8, r = k % 2 ? 14 : 30; g.lineTo(w * .5 + Math.sin(a) * r, h * .42 - Math.cos(a) * r); } g.fill(); },
  terno: c => (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); for (let k = 0; k < 46; k++) { const x = (k * 83) % w, y = (k * 57) % h, r = 7 + k % 3 * 3; g.fillStyle = k % 2 ? '#fff3d6' : mix(c, '#ffffff', .45); for (let j = 0; j < 5; j++) { const a = j * P * .4 + k; g.beginPath(); g.ellipse(x + Math.cos(a) * r * .7, y + Math.sin(a) * r * .7, r * .55, r * .38, a, 0, 7); g.fill(); } g.fillStyle = '#fcd116'; g.beginPath(); g.arc(x, y, r * .28, 0, 7); g.fill(); } },
  tee: c => (g, w, h) => { g.fillStyle = '#fff8e6'; g.fillRect(0, 0, w, h); g.fillStyle = c; for (let y = 10; y < h; y += 44) g.fillRect(0, y, w, 22); },
};
const TORSO = [[.255, 0], [.262, .08], [.245, .24], [.262, .4], [.3, .54], [.312, .63], [.285, .71], [.2, .775], [.135, .815]];
function hand(K, s, open) { const g = new THREE.Group(); add(g, new THREE.SphereGeometry(.062, 14, 10), K, [0, -.03, 0], [0, 0, 0], [.62, 1.05, .95]); [-.038, -.013, .012, .036].forEach((z, k) => add(g, new THREE.CapsuleGeometry(.0145, .05 + (k === 1 || k === 2 ? .012 : 0), 4, 8), K, [s * (open ? 0 : -.012), -.112, z * (open ? 1.35 : 1)], [open ? z * -5 : 0, 0, s * (open ? 0 : -.35)])); add(g, new THREE.CapsuleGeometry(.0165, .04, 4, 8), K, [s * -.02, -.045, .068], [-.75, 0, 0]); return g; }
/**
 * Whole person facing +z. pose 'sit' is cross-legged with the seat at y = 0; 'stand' and 'cheer' have their shoes at y = 0.
 */
/** Merge plain-coloured parts that share a look, so six riders stay cheap to draw. */
function fuse(g) {
  const by = new Map(); g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert();
  g.traverse(o => { if (!o.isMesh || o.material.map || o.material.transparent) return; const m = o.material, k = [m.color.getHexString(), m.roughness, m.metalness].join(); if (!by.has(k)) by.set(k, []); by.get(k).push(o); });
  for (const list of by.values()) {
    if (list.length < 2) continue; const P3 = [], N3 = [], I = [], mat = list[0].material; let n = 0;
    for (const o of list) { const q = o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)), c = q.attributes.position.count, flip = o.matrixWorld.determinant() < 0, ix = q.index ? q.index.array : [...Array(c).keys()]; P3.push(...q.attributes.position.array); N3.push(...q.attributes.normal.array); for (let k = 0; k < ix.length; k += 3) I.push(ix[k] + n, ix[k + (flip ? 2 : 1)] + n, ix[k + (flip ? 1 : 2)] + n); n += c; if (o.material.side === THREE.DoubleSide) mat.side = THREE.DoubleSide; o.removeFromParent(); o.geometry.dispose(); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(N3, 3)); q.setIndex(I); const m = new THREE.Mesh(q, mat); m.castShadow = m.receiveShadow = true; g.add(m);
  }
}
export function makeRider(face, color, pose = 'sit') {
  const root = new THREE.Group(), g = new THREE.Group(), { wear, skin } = face.look, sit = pose === 'sit', K = std(skin, { roughness: .62 }), cloth = paint(512, 256, (CLOTH[wear] || CLOTH.tee)(color)), T = std('#ffffff', { map: cloth, roughness: .86 }), trim = std('#fcd116', { roughness: .5 }), sleeve = std({ barong: '#f6ecd2', tee: '#fff8e6' }[wear] || color, { roughness: .86 }), pants = std({ barong: '#23262c', terno: color, hoodie: '#5d6b85', jersey: color, tee: '#3f5474' }[wear], { roughness: .88 });
  root.add(g); if (!sit) g.position.y = .78;
  const prof = new THREE.SplineCurve(TORSO.map(q => new THREE.Vector2(...q))).getPoints(34), body = add(g, new THREE.LatheGeometry(prof, 40), T, [0, 0, 0], [0, P, 0], [1, 1, .7]); body.material.side = THREE.DoubleSide;
  add(g, new THREE.SphereGeometry(.256, 26, 12), pants, [0, .005, 0], [0, 0, 0], [1, .36, .7]);
  // arms: shoulder, elbow, wrist
  const A = { sit: s => [[s * .255, .672, 0], [s * .405, .44, -.03], [s * .36, .23, .2]], stand: s => [[s * .255, .672, 0], [s * .385, .42, -.025], [s * .375, .16, .05]], cheer: s => [[s * .255, .68, 0], [s * .47, .8, .04], [s * .5, 1.1, .1]] }[pose];
  for (const s of [-1, 1]) {
    const a = A(s), bare = wear === 'jersey' || wear === 'terno', half = wear === 'tee'; g.add(limb(a, bare || half ? [.082, .07, .062, .048] : [.084, .086, .078, .07], bare || half ? K : sleeve));
    if (half) { const m = V(...a[0]).lerp(V(...a[1]), .6).toArray(); g.add(limb([a[0], m], [.088, .1], sleeve)); }
    const h = hand(K, s, pose === 'cheer'), d = V(...a[2]).sub(V(...a[1])).normalize(); h.position.set(...a[2]).addScaledVector(d, .025); h.quaternion.setFromUnitVectors(V(0, -1, 0), d); h.scale.setScalar(1.12); g.add(h);
    if (!bare && !half) add(g, new THREE.TorusGeometry(.066, .013, 8, 20), wear === 'barong' ? std('#c3a15a') : std(mix(color, '#000000', .3)), a[2], [0, 0, 0]).quaternion.setFromUnitVectors(V(0, 0, 1), d);
    // legs
    const shoe = std(wear === 'barong' ? '#1c1a1a' : wear === 'terno' ? '#fcd116' : '#f6f7f3', { roughness: .5 }), skirt = wear === 'terno', shorts = wear === 'jersey';
    if (!skirt) {
      const L = sit ? [[s * .13, .02, .02], [s * .4, .04, .2], [s * -.06, .035 + (s > 0 ? .055 : 0), .36]] : [[s * .125, -.02, 0], [s * .135, -.36, .02], [s * .135, -.69, -.01]];
      g.add(limb(L, shorts ? [.1, .078, .066, .05] : [.112, .096, .084, .07], shorts ? K : pants)); if (shorts) g.add(limb([L[0], V(...L[0]).lerp(V(...L[1]), .72).toArray()], [.12, .118], pants));
      const f = L[2], b = new THREE.Group(); add(b, new THREE.SphereGeometry(.072, 16, 12), shoe, [0, 0, .045], [0, 0, 0], [.82, .68, 1.55]); add(b, new THREE.CapsuleGeometry(.056, .11, 4, 12), std('#2b2118'), [0, -.042, .045], [P / 2, 0, 0], [1.05, 1, .3]); if (!skirt && wear !== 'barong') add(b, new THREE.TorusGeometry(.052, .01, 6, 14), std(color), [0, .038, .06], [P / 2 - .5, 0, 0]); b.position.set(f[0], f[1] - (sit ? 0 : .035), f[2]); if (sit) b.rotation.y = s * -1.25; g.add(b);
    }
  }
  if (wear === 'terno') { // butterfly sleeves and a flared skirt
    for (const s of [-1, 1]) { const rows = [...Array(9)].map((_, j) => { const t = j / 8; return [...Array(41)].map((_, k) => { const a = k / 40 * P * 1.12 - .19; return [s * (.215 + .15 * Math.sin(t * P * .62) + .013 * Math.cos(k * P / 2) * t), .64 + Math.sin(a) * t * .29, Math.cos(a) * t * .235]; }); }); g.add(sheet(rows, std(mix(color, '#ffffff', .2), { roughness: .7 }))); g.add(limb(rows.at(-1).filter((_, k) => k % 4 === 0), [.011, .011], trim, 6)); }
    const skirtT = T.clone(); g.add(sheet((sit ? [[.05, .25], [.03, .36], [-.02, .47], [-.08, .5]] : [[.05, .25], [-.2, .29], [-.48, .37], [-.76, .5]]).map(([y, r], j) => [...Array(49)].map((_, k) => { const a = k / 48 * 2 * P + P, q = r * (1 + .035 * j / 3 * Math.sin(a * 12)); return [Math.sin(a) * q, y, Math.cos(a) * q * (sit ? .92 : .8) + (sit ? .1 * j / 3 : 0)]; })), skirtT)); add(g, new THREE.TorusGeometry(.25, .022, 8, 36), trim, [0, .06, 0], [P / 2, 0, 0], [1, .7, 1]);
  }
  if (wear === 'jersey') { add(g, new THREE.TorusGeometry(.142, .019, 8, 30), trim, [0, .81, .0], [P / 2 + .1, 0, 0], [1, .8, 1]); for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(.1, .016, 8, 24), trim, [s * .262, .675, 0], [0, P / 2, s * .4], [.92, 1.1, 1]); }
  if (wear === 'barong') { for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(.13, .05, .014), std('#fbf3dd'), [s * .062, .808, .118], [-.35, s * .5, s * -.42]); add(g, new THREE.TorusGeometry(.135, .026, 8, 28), std('#fbf3dd'), [0, .825, -.005], [P / 2, 0, 0], [1, .76, 1]); }
  if (wear === 'hoodie') { g.add(limb([[-.17, .79, .1], [-.225, .84, -.1], [0, .84, -.24], [.225, .84, -.1], [.17, .79, .1]], [.05, .085, .105, .085, .05], sleeve)); for (const s of [-1, 1]) g.add(limb([[s * .06, .79, .135], [s * .068, .7, .205], [s * .062, .58, .225]], [.009, .009, .012], std('#ffffff'), 6)); }
  if (wear === 'tee') add(g, new THREE.TorusGeometry(.14, .017, 8, 28), std(color), [0, .812, 0], [P / 2, 0, 0], [1, .78, 1]);
  fuse(g);
  const head = makeHead(face); head.scale.setScalar(.74); head.position.set(0, 1.27, .075); g.add(head); root.userData.head = head; root.userData.ready = head.userData.ready; return root;
}
