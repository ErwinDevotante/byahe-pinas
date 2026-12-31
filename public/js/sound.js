// Small synthesised sounds; nothing to download. Starts silent until the first click.
let ctx, out, on = true;
export function wake() { try { ctx ||= new AudioContext(); if (!out) { out = ctx.createGain(); out.gain.value = .5; out.connect(ctx.destination); } if (ctx.state === 'suspended') ctx.resume(); } catch { ctx = null; } }
export const setSound = v => { on = v; };
const tone = (f, to, sec, vol, type = 'sine', late = 0) => {
  if (!on || !out) return; const t = ctx.currentTime + late, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + sec); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + sec); o.connect(g).connect(out); o.start(t); o.stop(t + sec);
};
const knock = (vol, freq, sec = .05) => {
  if (!on || !out) return; const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol; s.connect(f).connect(g).connect(out); s.start();
};
export const sfx = {
  clack: v => { knock(.9 * v + .1, 1500 + Math.random() * 900); tone(210, 120, .07, .22 * v); },
  hop: k => { tone(300 + (k % 5) * 38, 220, .09, .16, 'triangle'); knock(.16, 700); },
  coin: () => [1320, 1760].forEach((f, k) => tone(f, f, .22, .12, 'triangle', k * .07)),
  pay: () => [520, 390].forEach((f, k) => tone(f, f * .97, .2, .13, 'triangle', k * .09)),
  build: () => { [0, .13, .26].forEach(t => tone(150, 80, .09, .4, 'square', t)); },
  set: () => [523, 659, 784, 1047].forEach((f, k) => tone(f, f, .42, .13, 'triangle', k * .1)),
  card: () => knock(.45, 3200, .13),
  bad: () => tone(230, 85, .6, .22, 'sawtooth'),
};
