// Face scan on the phone. Video frames are read here and never sent; only the finished 3D face leaves, if the player says so.
import { closeFace, pack, solveDepth, turnOf, align, HAIRS, WEARS } from '../js/facemath.js';
const LEFT = 234, RIGHT = 454, TOP = 10, CHIN = 152, N = 468;
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => no(new Error('The face tracker did not load')); document.head.append(s); });
const base = new URL('vendor/', import.meta.url).href;
let mesh, got;
async function tracker() {
  if (!mesh) { if (!window.FaceMesh) await script(base + 'face_mesh.js'); mesh = new window.FaceMesh({ locateFile: f => base + f }); mesh.setOptions({ maxNumFaces: 1, refineLandmarks: false, minDetectionConfidence: .5, minTrackingConfidence: .5 }); mesh.onResults(r => { got = r.multiFaceLandmarks?.[0] || null; }); await mesh.initialize(); }
  return async v => { got = null; await mesh.send({ image: v }); return got; };
}
const triangles = () => { const E = window.FACEMESH_TESSELATION, t = []; for (let k = 0; k + 2 < E.length; k += 3) { const a = E[k][0], b = E[k + 1][0], c = E[k + 2][0]; if (a !== b && b !== c && a !== c) t.push(a, b, c); } return t; };
const points = (L, w, h) => L.slice(0, N).map(p => [p.x * w, -p.y * h, -p.z * w]);

/** Opens the selfie camera and collects a front view and a view from each side. step(text, 0..1) reports progress. */
export async function scan(video, step, stop) {
  step('Starting the camera…', 0);
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot open the camera. Use Safari or Chrome');
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 960 } }, audio: false }); } catch { throw new Error('Camera access was not allowed'); }
  try {
    video.srcObject = stream; await video.play(); step('Loading the face tracker (about 10 MB the first time)…', 0);
    const look = await tracker(), views = {}, runs = { front: [], a: [], b: [] }, need = { front: 5, a: 3, b: 3 }; let t0 = Date.now(), misses = 0;
    const done = () => Object.keys(views).length;
    while (!stop.now && done() < 3) {
      if (video.readyState < 2) { await new Promise(r => setTimeout(r, 60)); continue; }
      const w = video.videoWidth, h = video.videoHeight, L = await look(video); await new Promise(r => setTimeout(r));
      if (stop.skip && views.front) break;
      if (!L) { if (++misses > 4) step('Fit your face in the oval', done() / 3); continue; } misses = 0;
      const pts = points(L, w, h), tall = Math.hypot(...pts[TOP].map((v, k) => v - pts[CHIN][k])) / Math.min(w, h), turn = turnOf(pts, LEFT, RIGHT);
      if (tall < .3) { step('Come a little closer', done() / 3); continue; } if (tall > .95) { step('Move back a little', done() / 3); continue; }
      const at = Math.abs(turn) < 7 ? 'front' : turn > 18 && turn < 42 ? 'a' : turn < -18 && turn > -42 ? 'b' : null;
      if (!views.front) step('Look straight at the screen and hold still', .05); else if (views.a && views.b) break; else step(views.a || views.b ? 'Now slowly turn to the other side' : 'Slowly turn your head to one side', done() / 3, turn);
      if (!at || views[at] || (at !== 'front' && !views.front)) continue;
      const run = runs[at], prev = run.at(-1); if (prev && Math.hypot(prev[1][0] - pts[1][0], prev[1][1] - pts[1][1]) > w * .02) run.length = 0; run.push(pts);
      if (run.length >= need[at]) { // average a steady moment, keep its frame
        const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(video, 0, 0);
        views[at] = { pts, avg: pts.map((_, i) => [0, 1, 2].map(k => run.reduce((s, r) => s + r[i][k], 0) / run.length)), c }; navigator.vibrate?.(30); t0 = Date.now();
      }
      if (views.front && Date.now() - t0 > 20000) break; // a front view alone still works
    }
    if (stop.now) return null; step('Building your head…', 1); await new Promise(r => setTimeout(r, 30));
    return build([views.front, views.a, views.b].filter(Boolean));
  } finally { stream.getTracks().forEach(t => t.stop()); video.srcObject = null; }
}

/** views: { avg, pts, c } with the front view first. */
export function build(views) {
  const X = solveDepth(views.map(v => v.avg)), { tri, rim } = closeFace(X, triangles()), S = 384;
  const lo = Math.min(...X.map(p => p[1])), hi = Math.max(...X.map(p => p[1])), xs = X.map(p => p[0]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, wide = Math.max(...xs) - Math.min(...xs), zc = Math.min(...X.map(p => p[2])) - wide * .28;
  const uv = X.map(p => [.5 + Math.atan2(p[0] - cx, p[2] - zc) / 2.7, .03 + .94 * (hi - p[1]) / (hi - lo)]), cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true });
  // One texture per view. The texture runs round the head by angle, so the views can be blended smoothly by angle too.
  const layer = v => { const c = document.createElement('canvas'); c.width = c.height = S; const q = c.getContext('2d', { willReadFrequently: true }); for (let k = 0; k < tri.length; k += 3) warp(q, v.c, [0, 1, 2].map(j => { const p = v.pts[tri[k + j]]; return [p[0], -p[1]]; }), [0, 1, 2].map(j => uv[tri[k + j]].map(x => x * S))); return q.getImageData(0, 0, S, S); };
  const front = layer(views[0]), out = front.data, edge = t => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
  for (const v of views.slice(1)) { // a turned head shows one side of the face well: the side whose edge comes towards the camera
    const R = align(X, v.avg).R, right = R[2][0] > 0, L = layer(v).data, sum = [0, 0, 0], ref = [0, 0, 0], at = (x, y) => (y * S + x) * 4, off = x => (x / S - .5) * (right ? 1 : -1);
    for (let y = S * .25 | 0; y < S * .75; y += 3) for (let x = 0; x < S; x += 2) { const o = off(x), k = at(x, y); if (o > .1 && o < .22 && L[k + 3] > 250 && out[k + 3] > 250) for (let c = 0; c < 3; c++) { sum[c] += L[k + c]; ref[c] += out[k + c]; } }
    const gain = sum.map((q, c) => Math.min(1.6, Math.max(.62, q ? ref[c] / q : 1))); // match the light between the photos
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const w = edge((off(x) - .13) / .16), k = at(x, y); if (w > 0 && L[k + 3] > 200) for (let c = 0; c < 3; c++) out[k + c] = out[k + c] * (1 - w) + Math.min(255, L[k + c] * gain[c]) * w; }
  }
  const fc = document.createElement('canvas'); fc.width = fc.height = S; fc.getContext('2d').putImageData(front, 0, 0); g.fillStyle = '#b98060'; g.fillRect(0, 0, S, S); g.drawImage(fc, 0, 0);
  const d = g.getImageData(0, 0, S, S).data, mix = [0, 0, 0], spots = [50, 280, 117, 346, 151, 199, 205, 425]; for (const i of spots) { const o = ((uv[i][1] * S | 0) * S + (uv[i][0] * S | 0)) * 4; for (let k = 0; k < 3; k++) mix[k] += d[o + k] / spots.length; }
  const skin = '#' + mix.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  g.filter = 'blur(5px)'; g.strokeStyle = skin; g.lineWidth = 17; g.lineJoin = 'round'; g.beginPath(); rim.forEach(i => g.lineTo(uv[i][0] * S, uv[i][1] * S)); g.closePath(); g.stroke(); g.filter = 'none'; // melt the edge into plain skin
  let q = .86, tex; do { tex = cv.toDataURL('image/jpeg', q); q -= .1; } while (tex.length > 88000 && q > .3);
  return pack(X, uv, tri, tex, { hair: 'short', hairColor: '#1d1614', skin, wear: 'jersey' });
}
function warp(g, img, s, d) { // draw one triangle of a photo into the texture, grown by a pixel to hide seams
  const c = [0, 1].map(k => (d[0][k] + d[1][k] + d[2][k]) / 3), D = d.map(p => { const l = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1; return p.map((v, k) => v + (v - c[k]) / l * 2.4); });
  const [[x0, y0], [x1, y1], [x2, y2]] = s, [[u0, v0], [u1, v1], [u2, v2]] = d, det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(det) < .5) return;
  const a = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / det, b = ((v1 - v0) * (y2 - y0) - (v2 - v0) * (y1 - y0)) / det, e = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / det, f = ((v2 - v0) * (x1 - x0) - (v1 - v0) * (x2 - x0)) / det;
  g.save(); g.beginPath(); D.forEach(p => g.lineTo(...p)); g.closePath(); g.clip(); g.transform(a, b, e, f, u0 - a * x0 - e * y0, v0 - b * x0 - f * y0); g.drawImage(img, 0, 0); g.restore();
}

// The optional iPhone app (see ios/) answers with the TrueDepth mesh instead of a camera scan.
export const hasTrueDepth = () => !!window.webkit?.messageHandlers?.deedFace;
export const scanTrueDepth = () => new Promise((ok, no) => {
  window.deedFaceResult = r => { try { if (r.error) return no(new Error(r.error)); const { tri } = closeFace(r.p, r.i); ok(pack(r.p, r.uv, tri, r.tex, { hair: 'short', hairColor: '#1d1614', skin: r.skin, wear: 'jersey' })); } catch (e) { no(e); } };
  window.webkit.messageHandlers.deedFace.postMessage('scan');
});

/** Turntable preview; three.js loads only when it is needed. */
export async function preview(canvas, color) {
  const THREE = await import('three'), { makeRider } = await import('../js/head.js'), r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }), s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .1, 20), sun = new THREE.DirectionalLight('#fff6e6', 2.1); r.toneMapping = THREE.NeutralToneMapping; r.setPixelRatio(Math.min(2, devicePixelRatio)); r.setSize(canvas.clientWidth, canvas.clientWidth, false); sun.position.set(-1.5, 3, 4); s.add(sun, new THREE.HemisphereLight('#ffffff', '#c9b9a5', 2)); cam.position.set(0, 1.35, 6.3); cam.lookAt(0, 1.2, 0);
  let rider, live = true, spin = null, t = 0, x0; canvas.onpointerdown = e => { x0 = e.clientX - (spin ?? 0) * 100; spin ??= rider?.rotation.y || 0; canvas.setPointerCapture(e.pointerId); }; canvas.onpointermove = e => { if (e.buttons) spin = (e.clientX - x0) / 100; };
  (function loop() { if (!live) return; requestAnimationFrame(loop); t += .016; if (rider) rider.rotation.y = spin ?? Math.sin(t * .9) * .85; r.render(s, cam); })();
  return { set(face) { if (rider) s.remove(rider); rider = makeRider(face, color, 'stand'); s.add(rider); }, shot() { if (!rider) return null; const y = rider.rotation.y; rider.rotation.y = .2; cam.position.set(0, 2.2, 2.2); cam.lookAt(0, 2.05, 0); r.render(s, cam); const c = document.createElement('canvas'); c.width = c.height = 144; c.getContext('2d').drawImage(canvas, 0, 0, 144, 144); rider.rotation.y = y; cam.position.set(0, 1.35, 6.3); cam.lookAt(0, 1.2, 0); return c.toDataURL('image/png'); }, close() { live = false; r.dispose(); r.forceContextLoss(); } };
}
export { HAIRS, WEARS };
