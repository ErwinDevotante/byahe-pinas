// Geometry behind the face scan. Plain arrays, no camera and no 3D library, so it can be tested on its own.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const mean = P => { const c = [0, 0, 0]; for (const p of P) for (let k = 0; k < 3; k++) c[k] += p[k] / P.length; return c; };

/** Best rotation, scale and shift taking points A onto B (Horn's quaternion method, power iteration). */
export function align(A, B) {
  const a = mean(A), b = mean(B), S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let va = 0;
  for (let i = 0; i < A.length; i++) { const p = A[i].map((v, k) => v - a[k]), q = B[i].map((v, k) => v - b[k]); va += dot(p, p); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r][c] += p[r] * q[c]; }
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S;
  const N = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, yy - xx - zz, yz + zy], [xy - yx, zx + xz, yz + zy, zz - xx - yy]];
  const lift = Math.max(...N.map(r => r.reduce((t, v) => t + Math.abs(v), 0))); let q = [1, .01, .01, .01];
  for (let n = 0; n < 400; n++) { const v = N.map((r, i) => r.reduce((t, x, k) => t + x * q[k], 0) + lift * q[i]), L = Math.hypot(...v); q = v.map(x => x / L); }
  const [w, x, y, z] = q, R = [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
  let num = 0; for (let i = 0; i < A.length; i++) { const p = A[i].map((v, k) => v - a[k]), t = B[i].map((v, k) => v - b[k]); num += R.reduce((s, r, k) => s + dot(r, p) * t[k], 0); }
  const s = num / va; return { R, s, t: b.map((v, k) => v - s * dot(R[k], a)) };
}
function solve3(M, v) { // Cramer's rule
  const d = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]), D = d(M);
  return [0, 1, 2].map(k => d(M.map((r, i) => r.map((x, j) => (j === k ? v[i] : x)))) / D);
}
/**
 * Depth from turning. views[0] is the front view; each view is a list of [x, y, z] in pixels, where x and y are
 * measured and z is only the tracker's guess. The turned views show depth as sideways movement, so the shape is
 * solved again from the measured x and y of every view, leaning lightly on the guess.
 */
export function solveDepth(views, lean = .06) {
  let X = views[0].map(p => p.slice()); if (views.length < 2) return X; const guess = X.map(p => p.slice());
  for (let n = 0; n < 6; n++) {
    const T = views.map((V, k) => (k ? align(X, V) : { R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], s: 1, t: [0, 0, 0] }));
    X = X.map((_, i) => {
      const M = [[1e-9, 0, 0], [0, 1e-9, 0], [0, 0, lean]], v = [0, 0, lean * guess[i][2]];
      views.forEach((V, k) => { const { R, s, t } = T[k], w = k ? .8 : 1.6; for (const a of [0, 1]) { const r = R[a].map(q => q * s), y = V[i][a] - t[a]; for (let p = 0; p < 3; p++) { v[p] += w * r[p] * y; for (let c = 0; c < 3; c++) M[p][c] += w * r[p] * r[c]; } } });
      return solve3(M, v);
    });
  }
  return X;
}
/** Left-right turn in degrees from the two edges of the face; positive when it points to the image's right. */
export const turnOf = (P, left, right) => { const d = P[right].map((v, k) => v - P[left][k]); return Math.atan2(-d[2], d[0]) * 180 / Math.PI; };

/** Boundary loops of a triangle list, longest first. */
export function loops(tri) {
  const next = new Map(), has = new Set(); for (let k = 0; k < tri.length; k += 3) for (const [a, b] of [[tri[k], tri[k + 1]], [tri[k + 1], tri[k + 2]], [tri[k + 2], tri[k]]]) has.add(a + ',' + b);
  for (const e of has) { const [a, b] = e.split(','); if (!has.has(b + ',' + a)) next.set(+a, +b); }
  const out = []; while (next.size) { const s = next.keys().next().value, L = []; let v = s; while (next.has(v)) { L.push(v); const w = next.get(v); next.delete(v); v = w; } if (L.length > 2) out.push(L); }
  return out.sort((a, b) => b.length - a.length);
}
/** Turn every triangle to face +z, then close the eye and mouth holes. Returns { tri, rim }. */
export function closeFace(P, tri) {
  const t = Array.from(tri); let up = 0;
  for (let k = 0; k < t.length; k += 3) { const [a, b, c] = [P[t[k]], P[t[k + 1]], P[t[k + 2]]]; up += (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
  if (up < 0) for (let k = 0; k < t.length; k += 3) [t[k + 1], t[k + 2]] = [t[k + 2], t[k + 1]];
  const [rim, ...holes] = loops(t); for (const h of holes) if (h.length < 60) { let l = 0, r = h.length - 1, flip = false; while (r - l > 1) { if (flip) { t.push(h[l], h[r], h[r - 1]); r--; } else { t.push(h[l], h[r], h[l + 1]); l++; } flip = !flip; } }
  return { tri: t, rim };
}
const b64 = a => { const u = new Uint8Array(a.buffer); let s = ''; for (let k = 0; k < u.length; k += 4096) s += String.fromCharCode(...u.subarray(k, k + 4096)); return btoa(s); };
const raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
/** Points are centred and scaled so that the face is one unit tall. */
export function pack(P, uv, tri, tex, look) {
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of P) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  const h = hi[1] - lo[1], c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]];
  return { v: 1, p: b64(Int16Array.from(P.flatMap(p => p.map((x, k) => Math.round((x - c[k]) / h * 20000))))), uv: b64(Uint16Array.from(uv.flat().map(x => Math.round(Math.min(1, Math.max(0, x)) * 65535)))), i: b64(Uint16Array.from(tri)), tex, look };
}
export const unpack = f => ({ p: new Int16Array(raw(f.p)), uv: new Uint16Array(raw(f.uv)), i: new Uint16Array(raw(f.i)) });
export const repack = p => b64(p);
export const HAIRS = ['short', 'fringe', 'curly', 'buzz', 'long', 'pony', 'bun', 'cap', 'salakot', 'hijab', 'none'], WEARS = ['jersey', 'barong', 'terno', 'hoodie', 'tee'], EXTRAS = ['none', 'glasses', 'shades'];
/** The room and the big screen accept a face only if this returns ''. */
export function faceProblem(f) {
  try {
    if (!f || f.v !== 1 || [f.p, f.uv, f.i, f.tex].some(x => typeof x !== 'string') || f.tex.length > 90000 || f.p.length > 14000 || f.uv.length > 9000 || f.i.length > 24000) return 'That face is too large';
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.tex)) return 'That face has no picture';
    const { p, uv, i } = unpack(f), n = p.length / 3; if (!Number.isInteger(n) || n < 100 || n > 1500 || uv.length !== n * 2 || i.length % 3 || i.length < 300 || i.some(x => x >= n)) return 'That face is damaged';
    const l = f.look || {}, hex = /^#[0-9a-f]{6}$/i; if (!HAIRS.includes(l.hair) || !WEARS.includes(l.wear) || !EXTRAS.includes(l.extra ?? 'none') || !hex.test(l.hairColor) || !hex.test(l.skin)) return 'That look is not known';
    return '';
  } catch { return 'That face is damaged'; }
}
