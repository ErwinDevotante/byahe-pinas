// Rules engine. No DOM, no 3D: the same file will run inside the Durable Object.
// act(state, board, action) returns { state, events }. The host animates events.

import { CARD_IDS, GOALS, GOAL_IDS, newsList, lend, newsOf, unit } from './extras.js';

export const secureRandom = () => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 2 ** 32;
};
const shuffle = (n, rnd) => {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const draw = rnd => CARD_IDS[Math.floor(rnd() * CARD_IDS.length)];
export const isDeed = s => s.type === 'property' || s.type === 'transit' || s.type === 'utility';
const EFFECTS = ['receive', 'pay', 'perBuilding', 'moveBy', 'moveTo', 'nearest', 'goBrig', 'brigPass', 'payEach', 'receiveEach'];

/** Returns a list of plain-language problems; empty means the board is playable. */
export function checkBoard(b) {
  const e = [], num = (v, path, min = 0) => { if (typeof v !== 'number' || !isFinite(v) || v < min) e.push(`${path} must be a number of ${min} or more`); };
  const str = (v, path) => { if (typeof v !== 'string' || !v.trim() || v.length > 200) e.push(`${path} must be text of 1 to 200 characters`); };
  if (!b || typeof b !== 'object') return ['The file is not a board object'];
  if (b.theme !== undefined && !['pinas', 'world', 'space'].includes(b.theme)) e.push('theme must be "pinas", "world" or "space", or left out');
  if (b.look !== undefined && !['manila', 'luzon', 'visayas', 'kain', 'asia', 'europe'].includes(b.look)) e.push('look must be manila, luzon, visayas, kain, asia or europe, or left out');
  if (b.look && b.theme !== (['asia', 'europe'].includes(b.look) ? 'world' : 'pinas')) e.push(`look "${b.look}" does not go with this theme`);
  if (b.news !== undefined) {
    if (!Array.isArray(b.news) || !b.news.length || b.news.length > 40) e.push('news must be a list of 1 to 40 entries');
    else b.news.forEach((n, i) => { const p = `news[${i}]`, f = n?.effect; str(n?.title, p + '.title'); str(n?.text, p + '.text'); if (!f || typeof f !== 'object') return e.push(`${p}.effect is missing`); for (const k of ['rent', 'pass', 'build']) if (f[k] !== undefined) { num(f[k], `${p}.effect.${k}`); if (f[k] > 5) e.push(`${p}.effect.${k} must be 5 or less`); } for (const k of ['types', 'models']) if (f[k] !== undefined && (!Array.isArray(f[k]) || !f[k].every(x => typeof x === 'string'))) e.push(`${p}.effect.${k} must be a list of names`); if (n.sky !== undefined && !['', 'rain', 'dark', 'fiesta'].includes(n.sky)) e.push(`${p}.sky must be rain, dark, fiesta or empty`); });
  }
  if (b.schemaVersion !== 1) e.push('schemaVersion must be 1');
  str(b.name, 'name');
  str(b.currency?.symbol, 'currency.symbol'); num(b.currency?.startingCash, 'currency.startingCash', 1); num(b.currency?.passStart, 'currency.passStart');
  num(b.rules?.brigFine, 'rules.brigFine'); num(b.rules?.brigTurns, 'rules.brigTurns', 1); num(b.rules?.doublesToBrig, 'rules.doublesToBrig', 1); num(b.rules?.mortgageInterest, 'rules.mortgageInterest');
  if (!Array.isArray(b.groups)) return [...e, 'groups must be a list'];
  if (!Array.isArray(b.spaces) || b.spaces.length !== 40) return [...e, `spaces must hold exactly 40 entries (found ${b.spaces?.length ?? 0})`];
  const groups = new Set();
  b.groups.forEach((g, i) => {
    str(g?.id, `groups[${i}].id`); str(g?.name, `groups[${i}].name`); num(g?.buildCost, `groups[${i}].buildCost`, 1);
    if (!/^#[0-9a-f]{6}$/i.test(g?.color)) e.push(`groups[${i}].color must look like #1f9e93`);
    groups.add(g?.id);
  });
  const ids = new Set(), corner = { 0: 'start', 10: 'brig', 20: 'rest', 30: 'patrol' };
  const kinds = ['start', 'brig', 'rest', 'patrol', 'property', 'transit', 'utility', 'event', 'tax'];
  b.spaces.forEach((s, i) => {
    const p = `spaces[${i}]`;
    str(s?.id, p + '.id'); str(s?.name, p + '.name');
    if (ids.has(s?.id)) e.push(`${p}.id "${s.id}" is used twice`);
    ids.add(s?.id);
    if (s?.model !== undefined && typeof s.model !== 'string') e.push(`${p}.model must be text`);
    if (corner[i] ? s?.type !== corner[i] : !kinds.slice(4).includes(s?.type)) e.push(`${p}.type must be ${corner[i] || kinds.slice(4).join(', ')}`);
    if (!s || !isDeed(s)) { if (s?.type === 'tax') num(s.amount, p + '.amount'); if (s?.type === 'event' && !b.decks?.[s.deck]?.length) e.push(`${p}.deck "${s.deck}" has no cards`); return; }
    num(s.price, p + '.price', 1); num(s.mortgage, p + '.mortgage');
    const key = s.type === 'utility' ? 'multiplier' : 'rent';
    const need = s.type === 'property' ? 6 : b.spaces.filter(x => x?.type === s.type).length;
    if (!Array.isArray(s[key]) || s[key].length < need) e.push(`${p}.${key} needs ${need} numbers`);
    else s[key].forEach((v, j) => num(v, `${p}.${key}[${j}]`));
    if (s.type === 'property' && !groups.has(s.group)) e.push(`${p}.group "${s.group}" is not in groups`);
  });
  for (const [d, cards] of Object.entries(b.decks || {})) {
    if (!Array.isArray(cards)) { e.push(`decks.${d} must be a list`); continue; }
    cards.forEach((c, i) => {
      const p = `decks.${d}[${i}]`, f = c?.effect;
      str(c?.text, p + '.text');
      if (!EFFECTS.includes(f?.type)) return e.push(`${p}.effect.type must be one of ${EFFECTS.join(', ')}`);
      if (['receive', 'pay', 'payEach', 'receiveEach'].includes(f.type)) num(f.amount, p + '.effect.amount');
      if (f.type === 'perBuilding') { num(f.house, p + '.effect.house'); num(f.landmark, p + '.effect.landmark'); }
      if (f.type === 'moveBy' && (!Number.isInteger(f.steps) || !f.steps || Math.abs(f.steps) > 39)) e.push(`${p}.effect.steps must be a whole number from -39 to 39, not 0`);
      if (f.type === 'moveTo' && !ids.has(f.space)) e.push(`${p}.effect.space "${f.space}" is not a space id`);
      if (f.type === 'nearest' && !b.spaces.some(s => s?.type === f.kind)) e.push(`${p}.effect.kind "${f.kind}" is not on the board`);
    });
  }
  return e;
}

/** options: pot (dues and fines go to the rest corner), doubleStart (twice the pay for landing exactly on start), auction. */
export function newGame(board, players, rnd = secureRandom, options = {}) {
  return {
    v: 1, options: { pot: !!options.pot, doubleStart: !!options.doubleStart, auction: !!options.auction, extras: !!options.extras, debts: !!options.debts, mini: !!options.mini, rounds: Math.max(0, Math.min(99, options.rounds | 0)) },
    pot: 0, auction: null, debts: [], mini: null, news: null, storm: null, dark: {}, played: false, hist: [], turn: 0, round: 1, phase: 'roll', doubles: 0, again: false, winner: null,
    players: players.map((p, id) => ({ id, name: p.name, piece: p.piece, color: p.color, cash: board.currency.startingCash, pos: 0, brig: 0, passes: 0, out: false, loan: 0, trades: 0, hand: options.extras ? [draw(rnd), draw(rnd)] : [], goal: options.extras ? GOAL_IDS[Math.floor(rnd() * GOAL_IDS.length)] : null, goals: [], armed: {} })),
    deeds: {}, // space index -> { owner, level 0-5, mortgaged }
    decks: Object.fromEntries(Object.entries(board.decks).map(([k, c]) => [k, shuffle(c.length, rnd)])),
  };
}

const groupIdx = (b, g) => b.spaces.flatMap((s, i) => (s.group === g ? [i] : []));
export const ownsSet = (st, b, p, g) => groupIdx(b, g).every(i => st.deeds[i]?.owner === p);

export function rentFor(st, b, i, dice = 7) {
  const s = b.spaces[i], d = st.deeds[i];
  if (!d || d.mortgaged) return 0;
  const same = () => b.spaces.filter((x, j) => x.type === s.type && st.deeds[j]?.owner === d.owner).length;
  if (s.type === 'transit') return s.rent[same() - 1];
  if (s.type === 'utility') return s.multiplier[same() - 1] * dice;
  return d.level ? s.rent[d.level] : s.rent[0] * (ownsSet(st, b, d.owner, s.group) ? 2 : 1);
}

export const buildCost = (st, b, i) => Math.max(1, Math.round(b.groups.find(g => g.id === b.spaces[i].group).buildCost * (newsOf(st, b)?.effect.build ?? 1)));
export const priceFor = (st, b, i, p) => Math.ceil(b.spaces[i].price * (st.players[p].armed.haggle ? .75 : 1));
export const liftCost = (b, i) => Math.ceil(b.spaces[i].mortgage * (1 + b.rules.mortgageInterest));

/** Which management moves are legal on a deed right now, for player p. */
export function deedMoves(st, b, i, p = st.turn) {
  const s = b.spaces[i], d = st.deeds[i], me = st.players[p];
  if (!d || d.owner !== p || st.phase === 'over' || st.phase === 'auction' || (st.phase === 'mini' && !st.debts.length)) return [];
  const out = [];
  if (s.type === 'property') {
    const set = groupIdx(b, s.group), lv = set.map(j => st.deeds[j]?.level ?? 0), cost = buildCost(st, b, i);
    if (ownsSet(st, b, me.id, s.group) && set.every(j => !st.deeds[j].mortgaged) && d.level < 5 && d.level === Math.min(...lv) && me.cash >= cost) out.push('build');
    if (d.level && d.level === Math.max(...lv)) out.push('sell');
    if (!d.mortgaged && lv.every(l => !l)) out.push('mortgage');
  } else if (!d.mortgaged) out.push('mortgage');
  if (d.mortgaged && me.cash >= liftCost(b, i)) out.push('lift');
  return st.debts.length ? out.filter(m => m === 'sell' || m === 'mortgage') : out;
}

export const bidStep = b => Math.max(1, Math.round(b.currency.passStart / 20));

/** Deeds that can change hands: nothing in a set that still has buildings on it. */
export const tradable = (st, b, i, p) => st.deeds[i]?.owner === p && !(b.spaces[i].group && groupIdx(b, b.spaces[i].group).some(j => st.deeds[j]?.level));
/** Says what is wrong with an offer { from, to, give, get }, where each side is { deeds, cash, passes }. */
export function tradeProblem(st, b, o) {
  const A = st.players[o?.from], B = st.players[o?.to];
  if (!A || !B || A === B || A.out || B.out) return 'Pick another player';
  if (st.phase === 'over' || st.phase === 'auction' || st.phase === 'mini') return 'Wait until this is over';
  const bad = (x, p) => !x || !Array.isArray(x.deeds) || new Set(x.deeds).size !== x.deeds.length || !x.deeds.every(i => Number.isInteger(i) && tradable(st, b, i, p.id)) || !Number.isInteger(x.cash) || x.cash < 0 || x.cash > p.cash || !Number.isInteger(x.passes) || x.passes < 0 || x.passes > p.passes;
  if (bad(o.give, A) || bad(o.get, B)) return 'Someone no longer has what this deal needs';
  if (![o.give, o.get].some(x => x.deeds.length || x.cash || x.passes)) return 'The deal is empty';
  return '';
}

export const worth = (st, b, p) => st.players[p].cash - st.players[p].loan + Object.entries(st.deeds).reduce((t, [i, d]) => {
  if (d.owner !== p) return t;
  const s = b.spaces[i];
  return t + (d.mortgaged ? s.mortgage : s.price) + d.level * (b.groups.find(g => g.id === s.group)?.buildCost ?? 0);
}, 0);

export function act(prev, b, action, rnd = secureRandom) {
  const st = structuredClone(prev), ev = [], me = st.players[st.turn], who = action.p ?? st.turn, actor = st.players[who];
  const no = m => { throw new Error(m); };
  const emit = (type, d = {}) => ev.push({ type, ...d });
  const cash = (p, delta) => { st.players[p].cash += delta; };
  const pay = (from, to, amount, why) => { // from/to: player id or null for the bank
    if (amount <= 0) return true;
    if (from !== null && st.options.debts && (st.players[from].cash < amount || st.debts.some(d => d.p === from))) { st.debts.push({ p: from, to, amount, why }); emit('owe', { p: from, to, amount, why }); return true; }
    if (from !== null && st.players[from].cash < amount) raise(from, amount);
    if (from !== null && st.players[from].cash < amount) { bankrupt(from, to); return false; }
    if (from !== null) cash(from, -amount);
    if (to !== null) cash(to, amount);
    if (to === null && st.options.pot && ['tax', 'fine'].includes(why)) st.pot += amount;
    emit('pay', { from, to, amount, why });
    return true;
  };
  const raise = (p, need) => { // sells evenly from the tallest down, then mortgages the cheapest deeds
    const mine = () => Object.keys(st.deeds).map(Number).filter(i => st.deeds[i].owner === p);
    while (st.players[p].cash < need) {
      const built = mine().filter(i => st.deeds[i].level).sort((x, y) => st.deeds[y].level - st.deeds[x].level)[0];
      if (built !== undefined) { sell(p, built); continue; }
      const free = mine().filter(i => !st.deeds[i].mortgaged).sort((x, y) => b.spaces[x].mortgage - b.spaces[y].mortgage)[0];
      if (free === undefined) return;
      st.deeds[free].mortgaged = true; cash(p, b.spaces[free].mortgage);
      emit('mortgage', { p, i: free, amount: b.spaces[free].mortgage });
    }
  };
  const sell = (p, i) => {
    const amount = Math.floor(b.groups.find(g => g.id === b.spaces[i].group).buildCost / 2);
    st.deeds[i].level--; cash(p, amount);
    emit('build', { p, i, level: st.deeds[i].level, amount: -amount });
  };
  const bankrupt = (p, to) => {
    const gone = st.players[p], left = gone.cash, deeds = [];
    gone.cash = 0; gone.out = true;
    if (to !== null) { cash(to, left); st.players[to].passes += gone.passes; }
    gone.passes = 0; gone.loan = 0; gone.hand = []; gone.goal = null; st.debts = st.debts.filter(d => d.p !== p && d.to !== p);
    for (const i of Object.keys(st.deeds)) if (st.deeds[i].owner === p) {
      deeds.push(+i);
      if (to === null) delete st.deeds[i]; else st.deeds[i].owner = to;
    }
    emit('bankrupt', { p, to, deeds, amount: left });
    const alive = st.players.filter(x => !x.out);
    if (alive.length === 1) { st.phase = 'over'; st.winner = alive[0].id; record(); emit('win', { p: st.winner }); }
  };
  const record = () => { st.hist.push(st.players.map(p => (p.out ? 0 : worth(st, b, p.id)))); if (st.hist.length > 120) st.hist = st.hist.filter((_, k) => k % 2 === 0); };
  const toBrig = p => { st.players[p].pos = 10; st.players[p].brig = 1; st.again = false; st.doubles = 0; emit('brig', { p }); };
  const move = (steps, how = 'walk') => {
    const from = me.pos, path = [];
    for (let k = 1; k <= Math.abs(steps); k++) path.push((from + Math.sign(steps) * k + 40) % 40);
    me.pos = path.at(-1);
    emit('move', { p: me.id, from, path, how });
    if (steps > 0 && from + steps >= 40) {
      pay(null, me.id, Math.round(b.currency.passStart * (st.options.doubleStart && me.pos === 0 ? 2 : 1) * (newsOf(st, b)?.effect.pass ?? 1)), 'start');
      if (st.options.extras && me.hand.length < 3) { me.hand.push(draw(rnd)); emit('drew', { p: me.id }); }
      if (me.loan && me.loan < unit(b) * 12) { me.loan += unit(b); emit('interest', { p: me.id, owed: me.loan }); }
    }
  };
  const rentDue = (i, dice, ride) => { // everything that can bend a rent
    const s = b.spaces[i], d = st.deeds[i], ef = newsOf(st, b)?.effect, own = st.players[d.owner];
    let r = ride.topRate && s.multiplier ? (d.mortgaged ? 0 : s.multiplier.at(-1) * dice) : rentFor(st, b, i, dice) * (ride.rentX || 1);
    if (!r) return 0;
    if (st.storm !== null || st.dark[i] !== undefined) { emit('norent', { p: me.id, i, why: st.storm !== null ? 'storm' : 'blackout' }); return 0; }
    if (ef?.rent !== undefined && (ef.types?.includes(s.type) || ef.models?.includes(s.model))) r = Math.round(r * ef.rent);
    if (!r) { emit('norent', { p: me.id, i, why: 'news' }); return 0; }
    if (me.armed.free) { delete me.armed.free; emit('norent', { p: me.id, i, why: 'free' }); return 0; }
    if (own.armed.collect) { delete own.armed.collect; r *= 2; emit('doubled', { p: d.owner, i }); }
    return r;
  };
  const land = (dice, depth = 0, ride = {}) => {
    const i = me.pos, s = b.spaces[i], d = st.deeds[i];
    emit('land', { p: me.id, i });
    if (isDeed(s)) {
      if (!d) { if (me.cash >= priceFor(st, b, i, me.id) || st.options.auction || st.options.extras) { st.phase = 'buy'; emit('offer', { p: me.id, i }); } else emit('tooDear', { p: me.id, i }); }
      else if (d.owner !== me.id) { const r = rentDue(i, dice, ride); if (r) pay(me.id, d.owner, r, 'rent'); }
    } else if (s.type === 'tax') pay(me.id, null, s.amount, 'tax');
    else if (s.type === 'patrol') toBrig(me.id);
    else if (s.type === 'rest') {
      if (st.pot) { const n = st.pot; st.pot = 0; pay(null, me.id, n, 'pot'); }
      if (st.options.mini) { st.mini = { prize: unit(b) * 4 }; st.phase = 'mini'; emit('mini', { prize: st.mini.prize }); }
    }
    else if (s.type === 'event') {
      const order = st.decks[s.deck], n = order.shift(), f = b.decks[s.deck][n].effect;
      order.push(n);
      emit('card', { p: me.id, i, deck: s.deck, text: b.decks[s.deck][n].text });
      const others = st.players.filter(x => !x.out && x.id !== me.id), go = (k, how) => { if (depth < 4 && k) { move(k, 'card'); land(dice, depth + 1, how); } };
      if (f.type === 'receive') pay(null, me.id, f.amount, 'card');
      if (f.type === 'pay') pay(me.id, null, f.amount, 'card');
      if (f.type === 'perBuilding') pay(me.id, null, Object.values(st.deeds).reduce((t, x) => t + (x.owner !== me.id ? 0 : x.level === 5 ? f.landmark : x.level * f.house), 0), 'card');
      if (f.type === 'payEach') for (const o of others) if (!me.out) pay(me.id, o.id, f.amount, 'card');
      if (f.type === 'receiveEach') for (const o of others) if (st.phase !== 'over') pay(o.id, me.id, f.amount, 'card');
      if (f.type === 'moveBy') go(f.steps);
      if (f.type === 'moveTo') go((b.spaces.findIndex(x => x.id === f.space) - i + 40) % 40);
      if (f.type === 'nearest') { let k = 1; while (b.spaces[(i + k) % 40].type !== f.kind) k++; go(k, f); }
      if (f.type === 'goBrig') toBrig(me.id);
      if (f.type === 'brigPass') { me.passes++; emit('pass', { p: me.id }); }
    }
  };
  const settle = () => { // after everything that a roll causes
    if (st.phase === 'over') return;
    if (me.out) return next();
    if (st.phase !== 'buy' && st.phase !== 'mini') st.phase = st.again ? 'roll' : 'manage';
  };
  const next = () => {
    let wrap = false;
    do { st.turn = (st.turn + 1) % st.players.length; if (st.turn === 0) { st.round++; wrap = true; } } while (st.players[st.turn].out);
    if (wrap) { record(); if (st.options.rounds && st.round > st.options.rounds) { const w = st.players.filter(p => !p.out).map(p => p.id).sort((x, y) => worth(st, b, y) - worth(st, b, x))[0]; st.round--; st.phase = 'over'; st.winner = w; emit('win', { p: w, why: 'time' }); return; } }
    if (st.storm === st.turn || (st.storm !== null && st.players[st.storm].out)) st.storm = null;
    for (const i of Object.keys(st.dark)) if (st.dark[i] === st.turn || st.players[st.dark[i]].out) delete st.dark[i];
    st.played = false;
    st.phase = 'roll'; st.doubles = 0; st.again = false;
    emit('turn', { p: st.turn, round: st.round });
    if (wrap && st.options.extras) { st.news = st.round % 2 ? null : Math.floor(rnd() * newsList(b).length); emit('news', { n: st.news }); }
  };

  const award = (p, i, amount, why) => {
    pay(p, null, amount, why);
    st.deeds[i] = { owner: p, level: 0, mortgaged: false };
    emit('own', { p, i });
    newSet(p, i);
    st.phase = 'manage';
  };
  const newSet = (p, i) => { const g = b.spaces[i].group; if (g && ownsSet(st, b, p, g)) emit('set', { p, group: g, deeds: groupIdx(b, g) }); };
  const hammer = () => {
    const a = st.auction; st.auction = null; st.phase = 'manage';
    if (a.by === null) emit('unsold', { i: a.i }); else { emit('sold', { p: a.by, i: a.i, amount: a.bid }); award(a.by, a.i, a.bid, 'bid'); }
    settle();
  };

  if (st.phase === 'over') no('The game is over');
  if (!actor || actor.out) no('That player is out');
  if (st.phase === 'mini' && action.type !== 'miniEnd' && !st.debts.length) no('Finish the race first');
  if (st.debts.length && !['sell', 'mortgage', 'settle', 'bankrupt', 'trade', 'borrow', 'miniEnd'].includes(action.type)) no(`${st.players[st.debts[0].p].name} has to settle a debt first`);
  if (['roll', 'bail', 'buy', 'pass', 'end'].includes(action.type) && who !== st.turn) no('It is not your turn');
  switch (action.type) {
    case 'roll': {
      if (st.phase !== 'roll') no('You cannot roll now');
      const a = 1 + Math.floor(rnd() * 6), c = 1 + Math.floor(rnd() * 6), dbl = a === c;
      emit('dice', { p: me.id, a, b: c });
      st.again = false;
      if (me.brig) {
        if (!dbl && me.brig < b.rules.brigTurns) { me.brig++; emit('stuck', { p: me.id }); st.phase = 'manage'; break; }
        if (!dbl && !pay(me.id, null, b.rules.brigFine, 'fine')) { settle(); break; }
        me.brig = 0; emit('free', { p: me.id });
      } else if (dbl) {
        if (++st.doubles >= b.rules.doublesToBrig) { toBrig(me.id); st.phase = 'manage'; break; }
        st.again = true;
      }
      move(a + c); land(a + c); settle();
      break;
    }
    case 'bail': {
      if (st.phase !== 'roll' || !me.brig) no('You are not in The Brig');
      if (me.passes) me.passes--;
      else { if (me.cash < b.rules.brigFine) no('Not enough cash for the fine'); pay(me.id, null, b.rules.brigFine, 'fine'); }
      me.brig = 0; emit('free', { p: me.id });
      break;
    }
    case 'buy': {
      if (st.phase !== 'buy') no('Nothing to buy');
      const i = me.pos;
      const price = priceFor(st, b, i, me.id); if (me.cash < price) no('Not enough cash');
      delete me.armed.haggle; award(me.id, i, price, 'buy'); settle();
      break;
    }
    case 'bid': case 'drop': {
      const a = st.auction;
      if (!a) no('There is no auction');
      if (!a.in.includes(who)) no('You already dropped out');
      if (a.by === who) no('You have the highest bid');
      if (action.type === 'bid') {
        const n = action.amount;
        if (!Number.isInteger(n) || n < a.bid + bidStep(b)) no('Bid higher than that');
        if (n > actor.cash) no('Not enough cash');
        a.bid = n; a.by = who; emit('bid', { p: who, i: a.i, amount: n });
      } else { a.in = a.in.filter(x => x !== who); emit('drop', { p: who, i: a.i }); }
      if (!a.in.length || (a.in.length === 1 && a.by === a.in[0])) hammer();
      break;
    }
    case 'settle': case 'bankrupt': { // auto: sell and mortgage whatever it takes
      const d = st.debts.find(x => x.p === who); if (!d) no('You owe nothing');
      if (action.type === 'settle') {
        if (actor.cash < d.amount && action.auto) raise(who, d.amount);
        if (actor.cash < d.amount && !action.auto) no('Not enough cash yet');
      }
      if (action.type === 'bankrupt' || actor.cash < d.amount) bankrupt(who, d.to);
      else { st.debts.splice(st.debts.indexOf(d), 1); cash(who, -d.amount); if (d.to !== null) cash(d.to, d.amount); if (d.to === null && st.options.pot && ['tax', 'fine'].includes(d.why)) st.pot += d.amount; emit('pay', { from: who, to: d.to, amount: d.amount, why: d.why }); }
      if (!st.debts.length && me.out && st.phase !== 'over') next();
      break;
    }
    case 'borrow': {
      if (!st.options.extras) no('Loans are off in this game');
      if (actor.loan) no('Pay back your first loan before taking another');
      if (who !== st.turn && !st.debts.some(d => d.p === who)) no('Borrow on your own turn');
      if (st.phase === 'auction' || (st.phase === 'mini' && !st.debts.length)) no('Not right now');
      const l = lend(b); actor.loan = l.owe; cash(who, l.get); emit('loan', { p: who, amount: l.get, owed: l.owe }); break;
    }
    case 'repay': if (!actor.loan) no('You have no loan'); if (actor.cash < actor.loan) no('Not enough cash'); emit('repay', { p: who, amount: actor.loan }); cash(who, -actor.loan); actor.loan = 0; break;
    case 'play': {
      const c = action.card, at = actor.hand.indexOf(c); if (who !== st.turn || at < 0) no('You cannot play that');
      if (st.played) no('One card each turn'); if (!['roll', 'buy', 'manage'].includes(st.phase)) no('Not right now');
      const t = action.t, i = action.i, n = action.n;
      if (c === 'ride' && (st.phase !== 'roll' || me.brig || !Number.isInteger(n) || n < 1 || n > 6)) no('Play this in place of a roll, with 1 to 6');
      if (c === 'swap' && (st.phase === 'buy' || me.brig || !Number.isInteger(t) || t === who || !st.players[t] || st.players[t].out || st.players[t].brig)) no('Pick a player who is out on the board');
      if (c === 'blackout' && (!Number.isInteger(i) || !st.deeds[i] || st.deeds[i].owner === who)) no("Pick a rival's place");
      actor.hand.splice(at, 1); st.played = true; emit('play', { p: who, card: c, n, t, i });
      if (['free', 'haggle', 'collect'].includes(c)) actor.armed[c] = true;
      if (c === 'storm') st.storm = who;
      if (c === 'blackout') st.dark[i] = who;
      if (c === 'remit') pay(null, who, unit(b) * Math.max(1, Object.values(st.deeds).filter(d => d.owner === who).length), 'remit');
      if (c === 'swap') { [me.pos, st.players[t].pos] = [st.players[t].pos, me.pos]; emit('swap', { a: who, b: t }); }
      if (c === 'ride') { st.again = false; st.doubles = 0; move(n, 'card'); land(n); settle(); }
      break;
    }
    case 'miniEnd': {
      if (!st.mini) no('There is no race'); const sc = st.players.map((p, k) => (p.out ? 0 : Math.max(0, action.scores?.[k] | 0))), top = Math.max(...sc), w = top ? sc.indexOf(top) : null, { prize } = st.mini;
      st.mini = null; st.phase = 'manage'; emit('miniResult', { scores: sc, p: w }); if (w !== null) pay(null, w, prize, 'mini'); settle(); break;
    }
    case 'hammer': if (!st.auction) no('There is no auction'); hammer(); break;
    case 'trade': {
      const o = action.offer, bad = tradeProblem(st, b, o); if (bad) no(bad);
      for (const [x, f, t] of [[o.give, o.from, o.to], [o.get, o.to, o.from]]) { cash(f, -x.cash); cash(t, x.cash); st.players[f].passes -= x.passes; st.players[t].passes += x.passes; for (const i of x.deeds) st.deeds[i].owner = t; }
      st.players[o.from].trades++; st.players[o.to].trades++;
      emit('trade', { from: o.from, to: o.to, give: o.give, get: o.get });
      const done = new Set(); for (const [x, t] of [[o.give, o.to], [o.get, o.from]]) for (const i of x.deeds) { const g = b.spaces[i].group; if (g && !done.has(g)) { done.add(g); newSet(t, i); } }
      break;
    }
    case 'pass': if (st.phase !== 'buy') no('Nothing to pass on');
      if (st.options.auction) { st.phase = 'auction'; st.auction = { i: me.pos, bid: 0, by: null, in: st.players.filter(x => !x.out).map(x => x.id) }; emit('auction', { i: me.pos }); break; }
      st.phase = 'manage'; emit('passed', { p: me.id, i: me.pos }); settle(); break;
    case 'build': case 'sell': case 'mortgage': case 'lift': {
      const i = action.i, d = st.deeds[i];
      if (!Number.isInteger(i) || !deedMoves(st, b, i, who).includes(action.type)) no('That move is not allowed on this deed');
      if (action.type === 'build') { const cost = buildCost(st, b, i); cash(who, -cost); d.level++; emit('build', { p: who, i, level: d.level, amount: cost }); }
      if (action.type === 'sell') sell(who, i);
      if (action.type === 'mortgage') { d.mortgaged = true; cash(who, b.spaces[i].mortgage); emit('mortgage', { p: who, i, amount: b.spaces[i].mortgage }); }
      if (action.type === 'lift') { d.mortgaged = false; cash(who, -liftCost(b, i)); emit('lift', { p: who, i, amount: liftCost(b, i) }); }
      break;
    }
    case 'end': if (st.phase !== 'manage') no('Finish your move first'); next(); break;
    default: no('Unknown action');
  }
  if (st.options.extras && st.phase !== 'over') for (const p of st.players) if (!p.out && p.goal && GOALS[p.goal].done(st, b, p.id)) {
    const g = p.goal, left = GOAL_IDS.filter(x => x !== g && !p.goals.includes(x) && !GOALS[x].done(st, b, p.id)); p.goals.push(g); emit('goal', { p: p.id, goal: g }); cash(p.id, unit(b) * GOALS[g].pay); emit('pay', { from: null, to: p.id, amount: unit(b) * GOALS[g].pay, why: 'goal' });
    p.goal = left.length ? left[Math.floor(rnd() * left.length)] : null;
  }
  return { state: st, events: ev };
}

/** A simple player for auto-play and, later, empty seats. */
export function botAction(st, b) {
  const me = st.players[st.turn], keep = b.currency.startingCash * .1;
  if (st.options.extras && !st.played && st.phase === 'roll') { const c = me.hand.find(x => ['free', 'haggle', 'collect', 'remit'].includes(x) && !me.armed[x]); if (c) return { type: 'play', card: c }; }
  if (st.phase === 'buy') return { type: me.cash - b.spaces[me.pos].price >= keep / 3 ? 'buy' : 'pass' };
  for (const i of Object.keys(st.deeds).map(Number)) {
    const m = deedMoves(st, b, i), g = b.groups.find(x => x.id === b.spaces[i].group);
    if (m.includes('build') && me.cash - buildCost(st, b, i) > keep) return { type: 'build', i };
    if (m.includes('lift') && me.cash - liftCost(b, i) > keep * 3) return { type: 'lift', i };
  }
  if (me.loan && me.cash > me.loan + keep * 3) return { type: 'repay' };
  if (st.phase === 'roll') return { type: me.brig && (me.passes || me.cash > keep * 4) ? 'bail' : 'roll' };
  return { type: 'end' };
}
