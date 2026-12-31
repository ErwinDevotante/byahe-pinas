import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { act, checkBoard, newGame } from '../public/js/engine.js';
import { botNext } from '../public/js/bots.js';
import { newsList } from '../public/js/extras.js';
import { modelFor } from '../public/js/land.js';
const pub = p => new URL('../public/' + p, import.meta.url), read = p => JSON.parse(readFileSync(pub(p)));
const LEVELS = read('boards/index.json'), seeded = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
test('every level is valid, has a thumbnail, and every place has a model', () => {
  assert.equal(LEVELS.length, 10);
  for (const l of LEVELS) { const b = read(`boards/${l.id}.json`); assert.deepEqual(checkBoard(b), [], l.id); assert.ok(existsSync(pub(`img/levels/${l.id}.jpg`)), l.id); if (b.theme) for (const s of b.spaces) if (s.model) assert.ok(modelFor(s.model), `${l.id}: ${s.model}`); }
});
test('computer players finish 40 full games on every level, with news and cards', () => {
  for (const l of LEVELS) { const b = read(`boards/${l.id}.json`), seen = new Set(); let out = 0, turns = 0;
    for (let g = 0; g < 40; g++) { const rnd = seeded(g * 31 + 7), all = [0, 1, 2, 3]; let s = newGame(b, all.map(i => ({ name: 'P' + i })), rnd, { auction: true, extras: true, debts: true, mini: true, rounds: 20 }), n = 0;
      while (s.phase !== 'over') { assert.ok(++n < 9000, `${l.id} never ends`); s = act(s, b, s.mini && !s.debts.length ? { type: 'miniEnd', p: s.players.find(p => !p.out).id, scores: all.map(() => Math.floor(rnd() * 50)) } : botNext(s, b, all, rnd), rnd).state; if (s.news != null) seen.add(s.news); for (const p of s.players) assert.ok(p.cash >= 0 && Number.isInteger(p.cash), l.id); }
      out += s.players.filter(p => p.out).length; turns += s.round; }
    assert.ok(seen.size >= newsList(b).length - 1, `${l.id} news`); console.log(`${l.id}: ${(turns / 40).toFixed(1)} rounds, ${(out / 40).toFixed(2)} bankrupt`); }
});
test('bad news and looks in a board file are refused', () => {
  const b = read('boards/metro-manila.json'); b.news[0].effect.rent = 'x'; b.look = 'asia'; const e = checkBoard(b); assert.ok(e.some(x => x.startsWith('news[0]'))); assert.ok(e.some(x => x.startsWith('look')));
});
