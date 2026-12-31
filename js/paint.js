// Canvas textures: board spaces, title deeds, event cards.
import * as THREE from 'three';
let F = '"Gabarito", "Trebuchet MS", sans-serif';
export const setPaintTheme = pin => { F = pin ? '"Barlow Semi Condensed", "Arial Narrow", sans-serif' : '"Gabarito", "Trebuchet MS", sans-serif'; };
const brief = n => n >= 1e6 ? +(n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? +(n / 1e3).toFixed(1) + 'k' : n.toLocaleString('en');
const INK = '#12363f', SIGN = '#f7fbf8';
let aniso = 4;
export const setAnisotropy = n => { aniso = n; };

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  return t;
}
function rr(g, x, y, w, h, r, fill, stroke, lw = 6) {
  g.beginPath(); g.roundRect(x, y, w, h, r);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
/** Centred, wrapped text that shrinks until every line fits. */
function fit(g, text, x, y, w, h, size, weight = 700, color = INK) {
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
  let lines;
  for (; size > 12; size -= 2) {
    g.font = `${weight} ${size}px ${F}`;
    lines = [''];
    for (const word of text.split(' ')) {
      const t = lines.at(-1) ? lines.at(-1) + ' ' + word : word;
      if (g.measureText(t).width <= w || !lines.at(-1)) lines[lines.length - 1] = t; else lines.push(word);
    }
    if (lines.length * size * 1.1 <= h && lines.every(l => g.measureText(l).width <= w)) break;
  }
  lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * 1.1));
}

// Pictograms, drawn in a 100-unit box around the origin.
const ICON = {
  event_tide(g) { g.lineWidth = 11; for (const y of [-24, 4, 32]) { g.beginPath(); for (let x = -46; x <= 46; x += 2) g.lineTo(x, y + Math.sin(x / 7.5) * 9); g.stroke(); } },
  event_post(g) { g.rotate(.45); g.beginPath(); g.roundRect(-20, -18, 40, 66, 14); g.fill(); g.fillRect(-9, -40, 18, 28); g.fillStyle = '#e2a24a'; g.fillRect(-8, -52, 16, 13); g.fillStyle = SIGN; g.fillRect(-10, 0, 20, 30); },
  event_chance(g) { const C = ['#e8315b', '#f8b91c', '#22a7b8', '#8a3fc0', '#f0701f', '#23a84a', '#1c56b0', '#fff3d6']; C.forEach((c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 46, k * Math.PI / 4, (k + 1) * Math.PI / 4); g.fill(); }); g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 46, 0, 7); g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill(); g.beginPath(); g.moveTo(-9, -60); g.lineTo(9, -60); g.lineTo(0, -38); g.fill(); },
  event_chest(g) { g.beginPath(); g.moveTo(-46, -4); g.lineTo(0, -48); g.lineTo(46, -4); g.fill(); g.fillStyle = '#d9a94f'; g.fillRect(-30, -4, 60, 28); g.fillStyle = INK; g.fillRect(-7, 2, 14, 22); g.fillRect(-54, 24, 108, 7); for (const x of [-46, -22, 22, 46]) { g.beginPath(); g.arc(x, 38, 6, 0, 7); g.fill(); g.fillRect(x - 5, 42, 10, 14); } },
  event_postcard(g) { g.strokeStyle = INK; g.lineWidth = 6; g.fillStyle = SIGN; g.beginPath(); g.roundRect(-48, -32, 96, 64, 8); g.fill(); g.stroke(); g.fillStyle = '#e8472c'; g.fillRect(20, -22, 18, 20); g.fillStyle = INK; g.fillRect(-2, -24, 4, 48); for (const y of [-14, 0, 14]) g.fillRect(-38, y - 2, 28, 5); g.fillRect(12, 8, 26, 5); g.fillRect(12, 18, 20, 5); },
  event_luggage(g) { g.fillStyle = '#b86a3a'; g.beginPath(); g.roundRect(-44, -20, 88, 62, 10); g.fill(); g.fillStyle = INK; g.fillRect(-28, -20, 9, 62); g.fillRect(19, -20, 9, 62); g.lineWidth = 8; g.strokeStyle = INK; g.beginPath(); g.roundRect(-16, -40, 32, 22, 8); g.stroke(); g.fillStyle = '#f2c230'; g.beginPath(); g.arc(0, 12, 11, 0, 7); g.fill(); },
  event_signal(g) { g.lineWidth = 9; g.beginPath(); g.arc(-8, 6, 34, .2, 2.6); g.closePath(); g.fill(); g.fillRect(-14, 34, 12, 16); for (const r of [16, 30, 44]) { g.beginPath(); g.arc(4, -8, r, -1.5, -.1); g.stroke(); } },
  event_cargo(g) { g.fillStyle = '#e8762c'; g.beginPath(); g.roundRect(-40, -36, 80, 78, 10); g.fill(); g.fillStyle = INK; g.fillRect(-40, -22, 80, 9); g.fillRect(-40, 20, 80, 9); g.fillStyle = '#8fe6ff'; g.beginPath(); g.arc(0, 4, 13, 0, 7); g.fill(); },
  rocket(g) { g.beginPath(); g.moveTo(0, -52); g.bezierCurveTo(26, -30, 24, 8, 16, 26); g.lineTo(-16, 26); g.bezierCurveTo(-24, 8, -26, -30, 0, -52); g.fill(); g.beginPath(); g.moveTo(-18, 2); g.lineTo(-36, 34); g.lineTo(-14, 28); g.moveTo(18, 2); g.lineTo(36, 34); g.lineTo(14, 28); g.fill(); g.fillStyle = '#f0701f'; g.beginPath(); g.moveTo(-9, 32); g.lineTo(0, 54); g.lineTo(9, 32); g.fill(); g.fillStyle = '#8fe6ff'; g.beginPath(); g.arc(0, -14, 9, 0, 7); g.fill(); },
  bus(g) { g.beginPath(); g.roundRect(-46, -30, 92, 56, 10); g.fill(); g.fillStyle = SIGN; for (const x of [-38, -14, 10]) g.fillRect(x, -20, 20, 18); g.fillStyle = INK; for (const x of [-26, 26]) { g.beginPath(); g.arc(x, 30, 12, 0, 7); g.fill(); } },
  cart(g) { for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? SIGN : '#e8472c'; g.fillRect(-48 + k * 16, -46, 16, 18); } g.fillStyle = INK; g.fillRect(-40, -28, 5, 30); g.fillRect(35, -28, 5, 30); g.fillRect(-44, 0, 88, 28); for (const x of [-24, 24]) { g.beginPath(); g.arc(x, 36, 12, 0, 7); g.fill(); } },
  transit(g) { g.beginPath(); g.moveTo(-48, 12); g.lineTo(48, 12); g.lineTo(32, 40); g.lineTo(-34, 40); g.fill(); g.fillRect(-28, -10, 52, 18); g.fillRect(-14, -26, 28, 14); g.fillRect(4, -46, 10, 20); },
  train(g) { g.beginPath(); g.roundRect(-30, -46, 60, 74, 16); g.fill(); g.fillStyle = SIGN; g.fillRect(-20, -32, 40, 24); g.beginPath(); g.arc(-15, 12, 6, 0, 7); g.arc(15, 12, 6, 0, 7); g.fill(); g.lineWidth = 7; g.beginPath(); g.moveTo(-18, 30); g.lineTo(-32, 50); g.moveTo(18, 30); g.lineTo(32, 50); g.stroke(); },
  plane(g) { g.rotate(.6); g.beginPath(); g.roundRect(-7, -50, 14, 96, 7); g.fill(); g.beginPath(); g.moveTo(0, -14); g.lineTo(48, 18); g.lineTo(48, 28); g.lineTo(0, 12); g.lineTo(-48, 28); g.lineTo(-48, 18); g.fill(); g.beginPath(); g.moveTo(0, 28); g.lineTo(20, 44); g.lineTo(20, 50); g.lineTo(-20, 50); g.lineTo(-20, 44); g.fill(); },
  power(g) { g.beginPath(); g.moveTo(10, -50); g.lineTo(-28, 8); g.lineTo(-4, 8); g.lineTo(-12, 50); g.lineTo(28, -10); g.lineTo(4, -10); g.fill(); },
  tap(g) { g.beginPath(); g.moveTo(0, -50); g.bezierCurveTo(12, -22, 34, -4, 34, 16); g.arc(0, 16, 34, 0, Math.PI); g.bezierCurveTo(-34, -4, -12, -22, 0, -50); g.fill(); },
  gem(g) { g.beginPath(); g.moveTo(-28, -34); g.lineTo(28, -34); g.lineTo(48, -8); g.lineTo(0, 46); g.lineTo(-48, -8); g.fill(); g.strokeStyle = SIGN; g.lineWidth = 5; g.beginPath(); g.moveTo(-48, -8); g.lineTo(48, -8); g.moveTo(-16, -8); g.lineTo(0, 46); g.lineTo(16, -8); g.stroke(); },
  utility(g) { g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 30, 0, 7); g.stroke(); for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.fillRect(-7, -48, 14, 20); } g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); },
  tax(g) { g.beginPath(); g.moveTo(-46, -14); g.lineTo(0, -44); g.lineTo(46, -14); g.fill(); for (const x of [-34, -6, 22]) g.fillRect(x, -8, 13, 36); g.fillRect(-46, 32, 92, 12); },
};

/** Banig: the woven sleeping-mat pattern, for the plain spaces of the Philippine board. */
function banig(g, w, h) { const C = ['#ce1126', '#0038a8', '#1f8a4c', '#fcd116'], q = 24; for (const [y0, n] of [[0, 2], [h - q * 2, 2]]) for (let r = 0; r < n; r++) for (let x = 0; x < w / q; x++) { g.fillStyle = (x + r) % 2 ? '#fff8e6' : C[(x >> 1) % 4]; g.fillRect(x * q, y0 + r * q, q, q); } }
export function spaceTexture(s, group, cur, pin) {
  return canvas(288, 440, (g, w, h) => {
    const col = group?.color || (s.type === 'event' ? '#cfe6e4' : s.type === 'transit' ? '#dfe5e8' : s.type === 'utility' ? '#e8e2cf' : '#e6dcd6');
    g.fillStyle = col; g.fillRect(0, 0, w, h);
    if (s.type === 'property') {
      g.fillStyle = 'rgba(255,255,255,.14)';
      for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) g.fillRect(x * 74 + (y % 2) * 36 - 34, y * 90 + 3, 68, 84); // paving
      rr(g, 20, 96, w - 40, 168, 26, SIGN, INK, 7);
      fit(g, s.name, w / 2, 182, w - 72, 140, 58, 800);
      rr(g, 62, 318, w - 124, 78, 39, INK);
      fit(g, cur + brief(s.price), w / 2, 359, w - 140, 70, 50, 700, SIGN);
    } else {
      if (pin) { g.fillStyle = '#fff3d6'; g.fillRect(0, 0, w, h); banig(g, w, h); } else rr(g, 14, 14, w - 28, h - 28, 26, null, INK + '40', 5);
      g.save(); g.translate(w / 2, 128); g.scale(1.45, 1.45); g.fillStyle = g.strokeStyle = s.type === 'event' ? '#0f6f78' : INK; g.lineCap = 'round';
      (ICON[{ lrt: 'train', mrt: 'train', naia: 'plane', meralco: 'power', maynilad: 'tap', luxury: 'gem', train: 'train', busway: 'bus', foodtruck: 'bus', plane: 'plane', kariton: 'cart', sorbetes: 'cart', balutan: 'cart', souvenir: 'cart', shuttle: 'rocket', elevator: 'rocket', wormhole: 'rocket', starferry: 'rocket', dam: 'tap', oxygen: 'tap', solar: 'power', windfarm: 'power', lpg: 'power', ricecooker: 'power' }[s.model]] || ICON[`event_${s.deck}`] || ICON[s.type] || ICON.event_tide)(g); g.restore();
      fit(g, s.name, w / 2, s.type === 'event' ? (pin ? 300 : 306) : 280, w - 50, 116, 50, 800);
      if (s.price || s.amount) fit(g, s.price ? cur + brief(s.price) : 'Pay ' + cur + brief(s.amount), w / 2, pin ? 366 : 384, w - 60, 44, 40, 700);
    }
  });
}
export function cornerTexture(s, cur, pass, pin, brigName, theme) {
  const bg = theme === 'space' ? { start: '#f2a23c', brig: '#8f86d8', rest: '#5fc4c8', patrol: '#e8605a' }[s.type] : pin ? { start: '#fcd116', brig: '#8fb8d8', rest: '#7fc18f', patrol: '#ef6a5a' }[s.type] : { start: '#f2c230', brig: '#8fa3a8', rest: '#ef8f73', patrol: '#4c86c9' }[s.type];
  const sub = pin ? { start: `Sahod! Collect ${cur}${pass.toLocaleString('en')}`, brig: 'Dalaw lang (just visiting)', rest: 'Tambay muna', patrol: `Diretso sa ${brigName}` }[s.type] : { start: `Collect ${cur}${pass} each time you pass`, brig: 'Just visiting, unless you are not', rest: 'Take the day off', patrol: `Go straight to ${brigName}` }[s.type];
  return canvas(440, 440, (g, w) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, w);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 14;
    for (let r = 60; r < 640; r += 62) { g.beginPath(); g.arc(0, 0, r, 0, 2); g.stroke(); }
    rr(g, 34, 214, w - 68, 118, 26, SIGN, INK, 7); fit(g, s.name, w / 2, 274, w - 100, 96, 66, 800);
    fit(g, sub, w / 2, 380, w - 80, 72, 31, 600, INK);
  });
}
export function deedTexture(s, group, cur, note) {
  return canvas(640, 860, (g, w, h) => {
    rr(g, 6, 6, w - 12, h - 12, 44, SIGN, INK, 10);
    g.save(); g.beginPath(); g.roundRect(24, 24, w - 48, 200, 30); g.clip(); g.fillStyle = group?.color || '#2c6f86'; g.fillRect(0, 0, w, 230); g.restore();
    const hex = parseInt((group?.color || '#2c6f86').slice(1), 16), light = (hex >> 16) * .3 + (hex >> 8 & 255) * .59 + (hex & 255) * .11 > 165;
    fit(g, s.name, w / 2, 126, w - 110, 170, 82, 800, light ? INK : '#fff');
    const rows = s.type === 'property'
      ? [['Rent', s.rent[0]], ['With the full set', s.rent[0] * 2], ...[1, 2, 3, 4].map(n => [n === 1 ? '1 house' : n + ' houses', s.rent[n]]), ['Landmark', s.rent[5]]]
      : s.type === 'transit' ? s.rent.map((r, i) => [i ? `${i + 1} rides` : '1 ride', r])
        : s.multiplier.map((m, i) => [i ? 'Both utilities' : 'One utility', `${m.toLocaleString('en')} × dice`]);
    const step = Math.min(68, 440 / rows.length);
    rows.forEach(([a, v], i) => {
      const y = 280 + i * step; g.textBaseline = 'middle'; g.fillStyle = INK;
      if (i % 2 === 0) rr(g, 36, y - step / 2, w - 72, step, 14, '#e3f0ee');
      g.fillStyle = INK; g.font = `500 39px ${F}`; g.textAlign = 'left'; g.fillText(a, 58, y + 2);
      g.font = `800 42px ${F}`; g.textAlign = 'right'; g.fillText(typeof v === 'number' ? cur + v.toLocaleString('en') : v, w - 58, y + 2);
    });
    fit(g, note, w / 2, h - 66, w - 80, 80, 46, 800);
  });
}
export function cardTexture(title, text, deck) {
  const c = { post: '#e9b44c', chance: '#f0701f', chest: '#1f8a4c', postcard: '#5fb8d8', luggage: '#f2c98a', signal: '#a89af0', cargo: '#c9d0e4' }[deck] || '#2b93a0';
  return canvas(860, 560, (g, w, h) => {
    rr(g, 6, 6, w - 12, h - 12, 44, SIGN, INK, 10);
    g.save(); g.beginPath(); g.roundRect(24, 24, 230, h - 48, 30); g.clip(); g.fillStyle = c; g.fillRect(0, 0, 260, h);
    g.translate(139, h / 2); g.scale(1.9, 1.9); g.fillStyle = g.strokeStyle = INK; g.lineCap = 'round'; (ICON['event_' + deck] || ICON.event_tide)(g); g.restore();
    fit(g, title, 554, 84, 540, 70, 44, 700, '#33707b'); fit(g, text, 554, h / 2 + 34, 520, 340, 62, 800);
  });
}
export function deckTexture() {
  return canvas(1024, 1024, (g, w) => {
    g.fillStyle = '#b98352'; g.fillRect(0, 0, w, w);
    for (let y = 0; y < 16; y++) {
      g.fillStyle = `hsl(${27 + (y * 7) % 6} ${40 + (y * 5) % 9}% ${50 + (y * 11) % 9}%)`; g.fillRect(0, y * 64, w, 60);
      g.fillStyle = 'rgba(70,35,10,.13)'; for (let k = 0; k < 7; k++) g.fillRect((k * 191 + y * 83) % w, y * 64 + 9 + (k * 13) % 42, 130, 2);
      g.fillStyle = 'rgba(40,20,8,.55)'; const x = (y * 317) % w; g.fillRect(x, y * 64, 4, 60); for (const d of [-14, 16]) for (const q of [14, 44]) { g.beginPath(); g.arc(x + d, y * 64 + q, 3.5, 0, 7); g.fill(); }
    }
    g.translate(w / 2, w / 2); // painted compass
    g.strokeStyle = '#f7fbf8'; g.lineWidth = 12; g.globalAlpha = .88; for (const r of [300, 334]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    for (let k = 0; k < 16; k++) { g.save(); g.rotate(k * Math.PI / 8); const L = k % 4 === 0 ? 282 : k % 2 === 0 ? 200 : 116, q = k % 4 === 0 ? 46 : 28;
      for (const m of [1, -1]) { g.fillStyle = m > 0 ? '#f7fbf8' : k % 4 === 0 ? '#e8472c' : '#1b5a69'; g.beginPath(); g.moveTo(0, 0); g.lineTo(m * q, -q * 1.6); g.lineTo(0, -L); g.fill(); } g.restore(); }
  });
}
