import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, newGame, worth } from '../public/js/engine.js';
import { botNext, takesDeal } from '../public/js/bots.js';
import { CAST, castFace } from '../public/js/cast.js';
import { faceProblem } from '../public/js/facemath.js';
const load = n => JSON.parse(readFileSync(new URL(`../public/boards/${n}.json`, import.meta.url)));
const seeded = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const opts = { auction: true, extras: true, debts: true, mini: true, pot: true };

test('computer players finish whole games on both boards', () => {
  for (const name of ['harbour-city', 'biyahe-pinas']) for (let g = 0; g < 60; g++) {
    const b = load(name), rnd = seeded(g * 977 + 5), all = [0, 1, 2, 3]; let s = newGame(b, all.map(i => ({ name: 'P' + i })), rnd, { ...opts, rounds: 20 }), n = 0;
    while (s.phase !== 'over') {
      assert.ok(++n < 9000, `${name} game ${g} never ends (${s.phase})`);
      const a = s.mini && !s.debts.length ? { type: 'miniEnd', p: 0, scores: all.map(() => Math.floor(rnd() * 50)) } : botNext(s, b, all, rnd); assert.ok(a, `${name} ${g}: nobody to move in ${s.phase}`);
      s = act(s, b, a, rnd).state; for (const p of s.players) assert.ok(p.cash >= 0 && Number.isInteger(p.cash));
    }
  }
});
test('computer players wait for people', () => {
  const b = load('biyahe-pinas'); let s = newGame(b, [{ name: 'A' }, { name: 'B' }], seeded(3), opts);
  assert.equal(botNext(s, b, [1]), null); assert.equal(botNext(s, b, [0]).p, 0);
  s.auction = { i: 1, bid: 0, by: null, in: [0, 1] }; s.phase = 'auction'; assert.equal(botNext(s, b, [1]).p, 1);
});
test('computer players take fair deals and refuse bad ones', () => {
  const b = load('biyahe-pinas'), s = newGame(b, [{ name: 'A' }, { name: 'B' }], seeded(3), opts), side = (deeds = [], cash = 0) => ({ deeds, cash, passes: 0 }), i = b.spaces.findIndex(x => x.type === 'property'), pr = b.spaces[i].price; s.deeds[i] = { owner: 1, level: 0, mortgaged: false };
  assert.equal(takesDeal(s, b, { from: 0, to: 1, give: side([], Math.round(pr * 1.3)), get: side([i]) }), true);
  assert.equal(takesDeal(s, b, { from: 0, to: 1, give: side([], Math.round(pr * .7)), get: side([i]) }), false);
  assert.equal(takesDeal(s, b, { from: 0, to: 1, give: side(), get: side([], s.players[1].cash) }), false); assert.ok(worth(s, b, 1) > 0);
});
test('ready-made characters pass the same check as scans', async () => {
  const f0 = globalThis.fetch; globalThis.fetch = async u => ({ json: async () => JSON.parse(readFileSync(u)) });
  for (const c of CAST) assert.equal(faceProblem(await castFace(c)), ''); globalThis.fetch = f0;
});
