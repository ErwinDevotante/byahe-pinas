import test from 'node:test';
import assert from 'node:assert/strict';
import { align, solveDepth, closeFace, loops, pack, unpack, faceProblem, turnOf } from '../public/js/facemath.js';
let s = 5; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const shape = [...Array(300)].map(() => { const x = (r() - .5) * 200, y = (r() - .5) * 260; return [x, y, 90 - (x * x) / 160 - (y * y) / 400 + 45 * Math.exp(-(x * x + y * y) / 700)]; });
const turn = (P, d, k = 1) => { const a = d * Math.PI / 180; return P.map(([x, y, z]) => [k * (Math.cos(a) * x + Math.sin(a) * z) + 12, k * y - 7, k * (-Math.sin(a) * x + Math.cos(a) * z)]); };
const rms = (A, B) => { const t = align(A, B); return Math.sqrt(A.reduce((e, p, i) => e + [0, 1, 2].reduce((q, k) => q + (t.s * t.R[k].reduce((v, x, j) => v + x * p[j], 0) + t.t[k] - B[i][k]) ** 2, 0), 0) / A.length); };
test('align recovers a turn and a scale', () => { const t = align(shape, turn(shape, 25, 1.3)); assert.ok(Math.abs(t.s - 1.3) < 1e-6); assert.ok(Math.abs(t.R[0][2] - Math.sin(25 * Math.PI / 180)) < 1e-5); });
test('turnOf reads the turn', () => { const P = turn([[-50, 0, 0], [50, 0, 0]], 20); assert.ok(Math.abs(turnOf(P, 0, 1) - 20) < 1e-6); });
test('turned views correct a tracker that guesses depth too flat', () => {
  const flat = P => P.map(([x, y, z]) => [x + (r() - .5), y + (r() - .5), z * .62 + (r() - .5) * 6]); // what one camera view tends to report
  const views = [flat(turn(shape, 0)), flat(turn(shape, 28)), flat(turn(shape, -28))], one = rms(views[0], turn(shape, 0)), three = rms(solveDepth(views), turn(shape, 0));
  console.log('rms error in pixels: one view', one.toFixed(2), 'three views', three.toFixed(2)); assert.ok(three < one * .8);
});
test('holes close, the rim is found, packing survives and bad faces are refused', () => {
  const n = 14, P = [], tri = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) P.push([x, y, 0]);
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) if (!(x > 4 && x < 8 && y > 4 && y < 7)) { const a = y * n + x; tri.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  assert.equal(loops(tri).length, 2); const c = closeFace(P, tri); assert.equal(loops(c.tri).length, 1); assert.equal(c.rim.length, 4 * (n - 1));
  const f = pack(P, P.map(p => [p[0] / n, p[1] / n]), c.tri, 'data:image/jpeg;base64,AAAA', { hair: 'short', hairColor: '#221a16', skin: '#b98060', wear: 'jersey' });
  assert.equal(faceProblem(f), ''); assert.equal(unpack(f).i.length, c.tri.length); for (const bad of [null, {}, { ...f, tex: 'javascript:1' }, { ...f, p: 'AAAA' }, { ...f, look: { hair: '<b>' } }]) assert.ok(faceProblem(bad));
});
