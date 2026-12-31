import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CARD_IDS, viewFor } from '../public/js/extras.js';
import { act, newGame, checkBoard, botAction, rentFor, deedMoves, bidStep, tradeProblem } from '../public/js/engine.js';

const board0 = JSON.parse(readFileSync(new URL('../public/boards/harbour-city.json', import.meta.url)));
const board = board0;
const pinas = JSON.parse(readFileSync(new URL('../public/boards/biyahe-pinas.json', import.meta.url)));
const seeded = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const dice = (...n) => () => (n.shift() - 0.5) / 6;
const start = (n = 3) => newGame(board, [...'ABCDEF'].slice(0, n).map(name => ({ name })), seeded(1));

test('default board is valid', () => assert.deepEqual(checkBoard(board), []));
test('importer names the broken field', () => {
  const b = structuredClone(board); b.spaces[1].price = 'x'; b.decks.tide[0].effect.type = 'eval';
  const e = checkBoard(b);
  assert.ok(e.some(x => x.startsWith('spaces[1].price'))); assert.ok(e.some(x => x.startsWith('decks.tide[0].effect.type')));
  assert.ok(checkBoard(null).length && checkBoard({}).length && checkBoard([]).length);
});
test('buying, then rent', () => {
  let s = act(start(), board, { type: 'roll' }, dice(1, 2)).state;
  assert.equal(s.phase, 'buy');
  s = act(s, board, { type: 'buy' }).state;
  assert.equal(s.players[0].cash, 1800 - board.spaces[3].price);
  s = act(s, board, { type: 'end' }).state;
  s = act(s, board, { type: 'roll' }, dice(1, 2)).state;
  assert.equal(s.players[1].cash, 1800 - board.spaces[3].rent[0]);
});
test('doubles roll again; third double goes to the brig', () => {
  let s = start();
  for (const d of [[1, 1], [2, 2]]) { s = act(s, board, { type: 'roll' }, dice(...d)).state; if (s.phase === 'buy') s = act(s, board, { type: 'pass' }).state; assert.equal(s.phase, 'roll'); assert.equal(s.turn, 0); }
  s = act(s, board, { type: 'roll' }, dice(3, 3)).state;
  assert.equal(s.players[0].pos, 10); assert.equal(s.players[0].brig, 1); assert.equal(s.phase, 'manage');
});
test('passing the lighthouse pays; brig releases on the third try with a fine', () => {
  let s = start(); s.players[0].pos = 38;
  s = act(s, board, { type: 'roll' }, dice(1, 2)).state; assert.equal(s.players[0].cash, 1800 + 220);
  s = start(); s.players[0].pos = 10; s.players[0].brig = 3;
  s = act(s, board, { type: 'roll' }, dice(1, 2)).state; assert.equal(s.players[0].cash, 1740); assert.equal(s.players[0].pos, 13);
});
test('sets double rent and build evenly', () => {
  const s = start(); s.deeds[1] = { owner: 0, level: 0, mortgaged: false }; s.deeds[3] = { owner: 0, level: 0, mortgaged: false };
  assert.equal(rentFor(s, board, 1), board.spaces[1].rent[0] * 2);
  const t = act(s, board, { type: 'build', i: 1 }).state;
  assert.ok(!deedMoves(t, board, 1).includes('build')); assert.ok(deedMoves(t, board, 3).includes('build'));
  assert.throws(() => act(t, board, { type: 'build', i: 1 }));
});
for (const [label, board, options] of [['Harbour City', board0, {}], ['Biyahe Pinas with house rules and auctions', pinas, { pot: true, doubleStart: true, auction: true }], ['Biyahe Pinas with everything on', pinas, { pot: true, auction: true, extras: true, debts: true, mini: true }], ['a 12-round game', pinas, { extras: true, rounds: 12, debts: true }]]) test(`120 full games on ${label}: money balances, no illegal states`, () => {
  let finished = 0;
  for (let g = 0; g < 120; g++) {
    const r = seeded(g + 7); let s = newGame(board, [...'ABCD'].map(name => ({ name })), r, options);
    for (let k = 0; k < 2500 && s.phase !== 'over'; k++) {
      const before = s.players.reduce((t, p) => t + p.cash, 0);
      let a = botAction(s, board);
      if (s.phase === 'auction') { const p = s.auction.in.find(x => x !== s.auction.by), n = s.auction.bid + bidStep(board); a = r() < .7 && s.players[p].cash >= n ? { type: 'bid', p, amount: n } : { type: 'drop', p }; }
      if (s.phase === 'mini') a = { type: 'miniEnd', scores: s.players.map(() => Math.floor(r() * 50)) };
      if (s.debts.length) { const p = s.debts[0].p, q = r(); a = q < .3 && !s.players[p].loan && options.extras ? { type: 'borrow', p } : q < .9 ? { type: 'settle', p, auto: true } : { type: 'bankrupt', p }; }
      else if (options.extras && r() < .3 && ['roll', 'manage'].includes(s.phase) && s.players[s.turn].hand.length) { const c = { type: 'play', card: s.players[s.turn].hand[0], n: 1 + Math.floor(r() * 6), t: Math.floor(r() * 4), i: Math.floor(r() * 40) }; try { act(s, board, c, () => .5); a = c; } catch { /* illegal pick */ } }
      if (r() < .05 && !['auction', 'mini'].includes(s.phase) && !s.debts.length) { const o = { from: 0, to: 1 + Math.floor(r() * 3), give: { deeds: Object.keys(s.deeds).map(Number).filter(i => s.deeds[i].owner === 0).slice(0, 1), cash: 0, passes: 0 }, get: { deeds: [], cash: 10, passes: 0 } }; if (!tradeProblem(s, board, o)) a = { type: 'trade', offer: o }; }
      const { state, events } = act(s, board, a, r);
      const bank = events.reduce((t, e) => t + (e.type === 'pay' ? (e.from === null ? e.amount : 0) - (e.to === null ? e.amount : 0)
        : e.type === 'build' || e.type === 'lift' ? -e.amount : e.type === 'mortgage' || e.type === 'loan' ? e.amount : e.type === 'repay' ? -e.amount : e.type === 'bankrupt' && e.to === null ? -e.amount : 0), 0);
      assert.equal(state.players.reduce((t, p) => t + p.cash, 0), before + bank);
      for (const p of state.players) assert.ok(p.cash >= 0 && Number.isInteger(p.cash));
      for (const d of Object.values(state.deeds)) assert.ok(d.level >= 0 && d.level <= 5 && !state.players[d.owner].out);
      s = state;
    }
    if (s.phase === 'over') finished++;
    if (options.rounds) { assert.equal(s.phase, 'over'); assert.ok(s.hist.length <= 12); }
  }
  // Without trading, many four-player games never complete a set and go on for ever.
  assert.ok(finished > 10, String(finished));
});

test('Biyahe Pinas: valid, double fare, top utility rate, pot', () => {
  assert.deepEqual(checkBoard(pinas), []);
  const s = newGame(pinas, [{ name: 'A' }, { name: 'B' }], seeded(3), { pot: true });
  const n = pinas.decks.chance.findIndex(c => c.effect.rentX === 2); s.decks.chance = [n]; s.players[0].pos = 4; s.deeds[15] = { owner: 1, level: 0, mortgaged: false };
  assert.equal(act(s, pinas, { type: 'roll' }, dice(1, 2)).state.players[1].cash, 1500000 + 50000);
  const u = pinas.decks.chance.findIndex(c => c.effect.topRate); s.decks.chance = [u]; s.deeds[12] = { owner: 1, level: 0, mortgaged: false };
  assert.equal(act(s, pinas, { type: 'roll' }, dice(1, 2)).state.players[1].cash, 1500000 + 30000);
  s.players[0].pos = 1; let t = act(s, pinas, { type: 'roll' }, dice(1, 2)).state; assert.equal(t.pot, 200000);
  t.turn = 1; t.phase = 'roll'; t.players[1].pos = 17; t = act(t, pinas, { type: 'roll' }, dice(1, 2)).state; assert.equal(t.players[1].cash, 1700000); assert.equal(t.pot, 0);
});
test('auction and trade guard rails', () => {
  let s = newGame(pinas, [{ name: 'A' }, { name: 'B' }], seeded(3), { auction: true });
  s = act(s, pinas, { type: 'roll' }, dice(1, 2)).state; s = act(s, pinas, { type: 'pass' }).state; assert.equal(s.phase, 'auction');
  assert.throws(() => act(s, pinas, { type: 'bid', p: 1, amount: 5 })); assert.throws(() => act(s, pinas, { type: 'roll', p: 1 }));
  s = act(s, pinas, { type: 'bid', p: 1, amount: 20000 }).state; s = act(s, pinas, { type: 'drop', p: 0 }).state;
  assert.equal(s.deeds[3].owner, 1); assert.equal(s.players[1].cash, 1480000); assert.equal(s.phase, 'manage');
  const o = { from: 1, to: 0, give: { deeds: [3], cash: 0, passes: 0 }, get: { deeds: [], cash: 90000, passes: 0 } };
  const t = act(s, pinas, { type: 'trade', offer: o }).state; assert.equal(t.deeds[3].owner, 0); assert.equal(t.players[1].cash, 1570000);
  assert.ok(tradeProblem(t, pinas, o)); assert.ok(tradeProblem(s, pinas, { ...o, get: { deeds: [], cash: -5, passes: 0 } })); assert.ok(tradeProblem(s, pinas, { ...o, give: { deeds: [3, 3], cash: 0, passes: 0 } }));
});

test('debts wait for the player, loans follow 5-6, hands stay secret', () => {
  let s = newGame(pinas, [{ name: 'A' }, { name: 'B' }], seeded(3), { debts: true, extras: true }); s.players.forEach(p => { p.goal = null; }); s.players[0].cash = 1000; s.players[0].pos = 1; s.deeds[6] = { owner: 0, level: 0, mortgaged: false };
  s = act(s, pinas, { type: 'roll' }, dice(1, 2)).state; assert.equal(s.debts[0].amount, 200000); assert.equal(s.players[0].cash, 1000);
  assert.throws(() => act(s, pinas, { type: 'end' })); assert.throws(() => act(s, pinas, { type: 'settle' }));
  s = act(s, pinas, { type: 'borrow' }).state; assert.equal(s.players[0].cash, 151000); assert.equal(s.players[0].loan, 180000);
  s = act(s, pinas, { type: 'mortgage', i: 6 }).state; s = act(s, pinas, { type: 'settle' }).state; assert.equal(s.players[0].cash, 1000); assert.equal(s.debts.length, 0);
  const v = viewFor(s, 0); assert.ok(CARD_IDS.includes(v.players[0].hand[0])); assert.equal(v.players[1].hand[0], '?'); assert.equal(v.decks, undefined);
});
test('cards: storm stops rent, swap swaps, one a turn', () => {
  let s = newGame(pinas, [{ name: 'A' }, { name: 'B' }], seeded(3), { extras: true }); s.players.forEach(p => { p.goal = null; }); s.players[0].hand = ['storm', 'swap']; s.players[1].pos = 9; s.deeds[3] = { owner: 1, level: 5, mortgaged: false };
  s = act(s, pinas, { type: 'play', card: 'storm' }).state; assert.throws(() => act(s, pinas, { type: 'play', card: 'swap', t: 1 }));
  assert.equal(act(s, pinas, { type: 'roll' }, dice(1, 2)).state.players[0].cash, 1500000); s.played = false;
  s = act(s, pinas, { type: 'play', card: 'swap', t: 1 }).state; assert.equal(s.players[0].pos, 9); assert.equal(s.players[1].pos, 0);
});
