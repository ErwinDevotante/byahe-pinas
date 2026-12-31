// The dice live on the phone until you throw them. Shake the phone (or swirl them with a finger) and they fly off the top to the big screen.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const el = (c, ...k) => { const n = document.createElement('div'); n.className = c; n.append(...k); return n; };
const cube = cls => el('die ' + cls, ...[1, 6, 2, 5, 3, 4].map((v, i) => el('f f' + i, ...[...Array(9)].map((_, k) => el(PIPS[v].includes(k) ? 'pip' : ''))))) ;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = p => { if (navigator.userActivation?.hasBeenActive ?? true) navigator.vibrate?.(p); };
let sense = 'off', listening = false, onMove = null, audio;
export const motion = { get live() { return sense === 'live'; }, get blocked() { return sense === 'blocked'; } };
/** iPhones only show the motion question after a tap, so call this from one. */
export async function askMotion() {
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* no sound */ }
  if (!window.DeviceMotionEvent || !isSecureContext || sense === 'live') return;
  if (!listening) listen();
  try { const ok = await DeviceMotionEvent.requestPermission?.(); if (sense !== 'live') sense = ok === 'denied' ? 'blocked' : 'off'; } catch { /* asked without a tap */ }
}
function listen() {
  listening = true; const g = [0, 0, 0]; let first = true, at = 0;
  addEventListener('devicemotion', e => {
    const a = e.accelerationIncludingGravity; if (a?.x == null) return; const v = [a.x, a.y, a.z], now = performance.now(), dt = Math.min(.05, (now - at) / 1000); at = now; if (first) { first = false; g.splice(0, 3, ...v); }
    if (sense !== 'live') { sense = 'live'; dispatchEvent(new Event('shakeready')); } for (let k = 0; k < 3; k++) g[k] += (v[k] - g[k]) * .12; onMove?.(v[0] - g[0], -(v[1] - g[1]), v[2] - g[2], dt); // what is left after gravity is the shake
  });
}
function tock(v) { // one die against the other
  if (!audio || audio.state !== 'running') return; const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(900 + Math.random() * 700, t); o.frequency.exponentialRampToValueAtTime(240, t + .04); g.gain.setValueAtTime(Math.min(.22, v), t); g.gain.exponentialRampToValueAtTime(.001, t + .06); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .07);
}
/** One tray for the whole game: { node, reset, stop }. `onThrow` runs once per throw. */
export function makeTray(onThrow) {
  const dice = [cube('a'), cube('b')], ring = el('ring'), node = el('tray', ring, ...dice); node.setAttribute('role', 'img'); node.setAttribute('aria-label', 'Two dice, ready to shake');
  const S = [-1, 1].map(s => ({ home: s * 52, x: s * 52, y: s * 7, vx: 0, vy: 0, r: [-24 + s * 6, 28 * s, s * 8], w: [0, 0, 0] })); let power = 0, still = 0, state = 'idle', raf = 0, last = 0, held = null, since = 0;
  const paint = () => { dice.forEach((d, i) => { const s = S[i]; d.style.transform = `translate3d(${s.x}px,${s.y}px,0) rotateX(${s.r[0]}deg) rotateY(${s.r[1]}deg) rotateZ(${s.r[2]}deg)`; }); node.style.setProperty('--e', Math.min(1, power).toFixed(3)); };
  function kick(ax, ay, az, dt) {
    if (state !== 'idle') return; const m = Math.hypot(ax, ay, az); if (m > 5) { power += (Math.min(m, 32) - 5) * dt * .12; still = 0; since ||= performance.now(); }
    if (!calm) S.forEach((s, i) => { s.vx += ax * dt * (300 + i * 60); s.vy += ay * dt * (300 - i * 50); s.w[0] -= ay * dt * 260; s.w[1] += ax * dt * 260; s.w[2] += (ax - ay) * dt * 90; });
  }
  function hurl() {
    state = 'thrown'; buzz([30, 30, 70]); for (let k = 0; k < 4; k++) setTimeout(() => tock(.2), k * 45); node.classList.add('fling'); const t0 = performance.now(), from = S.map(s => [s.x, s.y]);
    const fly = now => { const t = Math.min(1, (now - t0) / (calm ? 1 : 430)); S.forEach((s, i) => { s.x = from[i][0] * (1 - t * .6); s.y = from[i][1] - (innerHeight * 1.05) * t * t; s.r[0] += 26; s.r[1] += 17; }); paint(); if (t < 1) requestAnimationFrame(fly); else { node.classList.add('gone'); onThrow(); } }; requestAnimationFrame(fly);
  }
  function tick(now) {
    raf = requestAnimationFrame(tick); const dt = Math.min(.04, (now - last) / 1000 || .016); last = now; if (state !== 'idle' || !node.isConnected) return;
    still += dt; if (still > .25) power = Math.max(0, power - dt * .55); if (power === 0) since = 0;
    const W = node.clientWidth / 2 - 48, H = node.clientHeight / 2 - 48;
    S.forEach(s => {
      s.vx += (s.home - s.x) * 70 * dt; s.vy += -s.y * 70 * dt; const q = Math.exp(-4.2 * dt); s.vx *= q; s.vy *= q; s.x += s.vx * dt; s.y += s.vy * dt;
      for (const [k, v, lim] of [['x', 'vx', W], ['y', 'vy', H]]) if (Math.abs(s[k]) > lim) { s[k] = Math.sign(s[k]) * lim; if (Math.abs(s[v]) > 160) { tock(Math.abs(s[v]) / 5000); buzz(8); } s[v] *= -.55; }
      for (let k = 0; k < 3; k++) { s.w[k] *= Math.exp(-2.4 * dt); s.r[k] += s.w[k] * dt * 3; }
    });
    const [a, b] = S, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; if (d < 84) { const p = (84 - d) / 2; a.x -= dx / d * p; a.y -= dy / d * p; b.x += dx / d * p; b.y += dy / d * p; const v = Math.abs((b.vx - a.vx) * dx + (b.vy - a.vy) * dy) / d; if (v > 140) { tock(v / 4500); buzz(8); } [a.vx, b.vx] = [b.vx * .8, a.vx * .8]; [a.vy, b.vy] = [b.vy * .8, a.vy * .8]; }
    paint(); if (power >= 1 && (still > .11 || now - since > 1900)) hurl(); // let go when the shaking stops
  }
  // no motion sensor, or a sore wrist: swirl the dice with a finger
  node.onpointerdown = e => { held = [e.clientX, e.clientY, performance.now()]; node.setPointerCapture(e.pointerId); askMotion(); };
  node.onpointermove = e => { if (!held) return; const now = performance.now(), dt = Math.max(.004, (now - held[2]) / 1000), vx = (e.clientX - held[0]) / dt, vy = (e.clientY - held[1]) / dt; held = [e.clientX, e.clientY, now]; const f = v => Math.max(-30, Math.min(30, v / 45)); kick(f(vx), f(vy), 0, Math.min(.03, dt)); };
  node.onpointerup = node.onpointercancel = () => { held = null; };
  const reset = () => { state = 'idle'; power = since = 0; node.classList.remove('fling', 'gone'); S.forEach((s, i) => Object.assign(s, { x: s.home, y: -260, vx: 0, vy: 0, r: [-24 + i * 12, i ? 28 : -28, i ? 8 : -8], w: [0, 0, 0] })); if (calm) S.forEach(s => { s.y = 0; }); paint(); };
  return { node, get thrown() { return state !== 'idle'; }, start() { if (state !== 'idle') reset(); onMove = kick; if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }, stop() { onMove = null; cancelAnimationFrame(raf); raf = 0; if (state !== 'idle') reset(); }, throwNow: () => { if (state === 'idle') hurl(); } };
}
