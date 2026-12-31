// Rooms. One Durable Object per game holds the rules state; screens and phones only send requests.
import { DurableObject } from 'cloudflare:workers';
import { act, checkBoard, newGame, tradeProblem } from '../public/js/engine.js';
import { viewFor } from '../public/js/extras.js';
import { BOT_NAMES, botNext, takesDeal } from '../public/js/bots.js';
import { faceProblem } from '../public/js/facemath.js';
import { fromByahe, isByahe } from '../public/js/byahe.js';
import harbour from '../public/boards/harbour-city.json';
import pinas from '../public/boards/biyahe-pinas.json';
import metroManila from '../public/boards/metro-manila.json';
import luzonRoadTrip from '../public/boards/luzon-road-trip.json';
import visayasMindanao from '../public/boards/visayas-mindanao.json';
import taraKain from '../public/boards/tara-kain.json';
import worldTour from '../public/boards/world-tour.json';
import asiaExpress from '../public/boards/asia-express.json';
import grandEurope from '../public/boards/grand-europe.json';
import kalawakan from '../public/boards/kalawakan.json';

const BOARDS = { 'harbour-city': harbour, 'biyahe-pinas': pinas, 'metro-manila': metroManila, 'luzon-road-trip': luzonRoadTrip, 'visayas-mindanao': visayasMindanao, 'tara-kain': taraKain, 'world-tour': worldTour, 'asia-express': asiaExpress, 'grand-europe': grandEurope, kalawakan };
const PIECES = { world: ['airplane', 'balloon', 'suitcase', 'camera', 'globe', 'taxicab', 'tugboat', 'lantern', 'fox', 'teapot', 'kite', 'cactus'], space: ['rocketship', 'ufo', 'rover', 'satellite', 'robot', 'comet'], harbour: ['tugboat', 'lantern', 'fox', 'teapot', 'kite', 'cactus'], pinas: ['jeepney', 'tricycle', 'bangka', 'salakot', 'mango', 'parol', 'ejeep', 'habal', 'kalabaw', 'tarsier', 'halohalo', 'agila'] };
const COLORS = ['#f0674e', '#f6bf26', '#4f93ea', '#a67be0', '#6fbf4b', '#f58cb4'];
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', DAY = 864e5, RACE = 8000;
const SAY = ['Sana all!', 'Hala!', 'Lodi!', 'Charot!', 'Aray ko!', 'G!', 'Utang muna', 'Salamat po'];
const pick = (set, n) => [...crypto.getRandomValues(new Uint32Array(n))].map(x => set[x % set.length]).join('');
const bad = (msg, status = 400) => Response.json({ error: msg }, { status });
const rules = o => ({ pot: !!o?.pot, doubleStart: !!o?.doubleStart, auction: o?.auction !== false, extras: o?.extras !== false, mini: o?.extras !== false, debts: true, timer: [30, 60, 90].includes(o?.timer) ? o.timer : 0, rounds: [10, 15, 20, 30].includes(o?.rounds) ? o.rounds : 0 });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/health') return Response.json({ rooms: true });
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws/')) {
      const from = req.headers.get('Origin'); // other sites may not open rooms or sockets here
      if (from && new URL(from).host !== url.host) return bad('Wrong site', 403);
    }
    if (url.pathname === '/api/rooms' && req.method === 'POST') {
      const text = await req.text();
      if (text.length > 300_000) return bad('That board file is too large');
      let body; try { body = JSON.parse(text); } catch { return bad('Not valid JSON'); }
      let board = typeof body.board === 'string' ? BOARDS[body.board] : body.board;
      try { if (isByahe(board)) board = fromByahe(board); } catch { return bad('That board file could not be read'); }
      const problems = checkBoard(board); if (problems.length) return bad(problems[0]);
      for (let n = 0; n < 6; n++) {
        const code = pick(LETTERS, 4), token = await env.ROOM.get(env.ROOM.idFromName(code)).create(code, board, rules(body.options));
        if (token) return Response.json({ code, token });
      }
      return bad('No free room codes. Try again', 503);
    }
    const fp = url.pathname.match(/^\/api\/rooms\/([A-Z]{4})\/face$/);
    if (fp && req.method === 'POST') {
      const text = await req.text(); if (text.length > 140_000) return bad('That face is too large');
      let m; try { m = JSON.parse(text); } catch { return bad('Not valid JSON'); }
      if (m.face !== null) { const why = faceProblem(m.face); if (why) return bad(why); }
      const why = await env.ROOM.get(env.ROOM.idFromName(fp[1])).setFace(String(m.token || ''), m.face); return why ? bad(why, 403) : Response.json({ ok: true });
    }
    const ws = url.pathname.match(/^\/ws\/([A-Z]{4})$/);
    if (ws) return req.headers.get('Upgrade') === 'websocket' ? env.ROOM.get(env.ROOM.idFromName(ws[1])).fetch(req) : bad('Expected a WebSocket', 426);
    return env.ASSETS.fetch(req);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.misses = new Map();
    ctx.blockConcurrencyWhile(async () => { this.r = await ctx.storage.get('room'); this.board = await ctx.storage.get('board'); });
  }
  async create(code, board, options) {
    if (this.r) return null;
    this.board = board; this.r = { code, token: crypto.randomUUID(), options, seats: [], state: null, seq: 0, lockUntil: 0, auctionEnd: 0, offers: [], active: Date.now() };
    await this.ctx.storage.put('board', board); await this.save(); return this.r.token;
  }
  // Faces go only to the big screen, never to other phones, and vanish with the seat or the room.
  async setFace(token, face) {
    const s = this.r?.seats.find(x => x.token === token); if (!s) return 'Join the room first';
    if (face) await this.ctx.storage.put('face:' + s.id, face); else await this.ctx.storage.delete('face:' + s.id);
    s.face = face ? (s.face || 0) + 1 : 0; await this.save(); for (const w of this.hosts()) this.tell(w, { t: 'face', seat: s.id, face }); this.all({ t: 'lobby', lobby: this.lobby() }); return '';
  }
  async save() {
    await this.ctx.storage.put('room', this.r);
    await this.ctx.storage.setAlarm(this.due());
  }
  due() { const r = this.r, on = this.sockets(a => a.role).length; return Math.min(r.active + DAY, ...[r.auctionEnd, r.miniEnd, r.lockUntil, on && r.botAt, on && r.turnEnd].filter(Boolean)); }
  bots() { return this.r.seats.flatMap((s, i) => (s.bot || s.auto ? [i] : [])); }
  /** Decide who acts next: a computer player shortly, or a person before the turn timer runs out. */
  plan() {
    const r = this.r, st = r.state, now = Date.now(); r.botAt = r.turnEnd = 0; if (!st || st.phase === 'over' || r.lockUntil) return;
    if (botNext(st, this.board, this.bots())) r.botAt = now + (st.auction ? 1100 + Math.random() * 1500 : 800);
    else if (r.options.timer && !st.auction && !st.mini) r.turnEnd = now + r.options.timer * 1000;
  }
  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    if (!this.r) { server.send(JSON.stringify({ t: 'gone' })); server.close(4004, 'No such room'); }
    return new Response(null, { status: 101, webSocket: client });
  }

  // --- who is here
  who(ws) { return ws.deserializeAttachment() || {}; }
  sockets(test) { return this.ctx.getWebSockets().filter(w => w.readyState === 1 && test(this.who(w))); }
  tell(ws, m) { try { ws.send(JSON.stringify(m)); } catch { /* socket is closing */ } }
  all(m) { // each viewer gets only the cards and goals it may see
    const s = m.state ? null : JSON.stringify(m);
    for (const w of this.sockets(a => a.role)) try { w.send(s ?? JSON.stringify({ ...m, state: this.view(this.who(w)) })); } catch { /* closing */ }
  }
  seat(id, m) { for (const w of this.sockets(a => a.seat === id)) this.tell(w, m); }
  hosts(except) { return this.sockets(a => a.role === 'host').filter(w => w !== except); }
  lobby(except) { const on = new Set(this.ctx.getWebSockets().filter(w => w !== except && w.readyState === 1).map(w => this.who(w).seat)); return { options: this.r.options, seats: this.r.seats.map(s => ({ id: s.id, name: s.name, piece: s.piece, color: s.color, face: s.face || 0, bot: !!s.bot, auto: !!s.auto, on: !!s.bot || on.has(s.id) })) }; }
  view(a = {}) { return viewFor(this.r.state, a.role === 'phone' ? this.r.seats.findIndex(s => s.id === a.seat) : -1); }
  snapshot(a) { const r = this.r; return { code: r.code, lobby: this.lobby(), state: this.view(a), seq: r.seq, busy: this.locked(), auctionLeft: r.auctionEnd ? r.auctionEnd - Date.now() : 0, turnLeft: this.turnLeft(), race: this.race() }; }
  turnLeft() { return this.r.turnEnd ? this.r.turnEnd - Date.now() : 0; }
  race() { const r = this.r; return r.miniEnd ? { startsIn: r.miniEnd - RACE - Date.now(), left: r.miniEnd - Date.now() } : null; }
  locked() { return this.r.lockUntil > Date.now(); }

  async webSocketMessage(ws, raw) {
    if (!this.r) return ws.close(4004, 'No such room');
    if (typeof raw !== 'string' || raw.length > 6000) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const me = this.who(ws); this.r.active = Date.now();
    const no = msg => this.tell(ws, { t: 'no', msg });
    try {
      if (m.t === 'host') {
        if (m.token !== this.r.token) return this.tell(ws, { t: 'gone' });
        ws.serializeAttachment({ role: 'host' }); this.r.lockUntil = 0; this.tell(ws, { t: 'welcome', board: this.board, ...this.snapshot() }); for (const s of this.r.seats) if (s.face) this.tell(ws, { t: 'face', seat: s.id, face: await this.ctx.storage.get('face:' + s.id) }); await this.idle();
      } else if (m.t === 'join') return await this.join(ws, m, no);
      else if (me.role === 'host') await this.fromHost(m, no);
      else if (me.role === 'phone') await this.fromPhone(ws, me.seat, m, no);
    } catch (e) { no(e instanceof Error ? e.message : 'That did not work'); }
  }
  async webSocketClose(ws) { await this.left(ws); }
  async webSocketError(ws) { await this.left(ws); }
  async left(ws) {
    if (!this.r) return; const a = this.who(ws);
    if (a.role === 'host' && !this.hosts(ws).length) { await this.idle(); }
    if (a.role === 'phone') this.all({ t: 'lobby', lobby: this.lobby(ws) });
  }

  async join(ws, m, no) {
    const r = this.r, token = String(m.token || ''), name = String(m.name || '').replace(/\s+/g, ' ').trim().slice(0, 14), set = PIECES[this.board.theme || 'harbour'];
    if (token.length < 16 || token.length > 64) return no('Reload this page and try again');
    let s = r.seats.find(x => x.token === token); const free = set.filter(p => !r.seats.some(x => x.piece === p));
    if (!s && m.peek) return this.tell(ws, { t: 'door', board: { name: this.board.name, theme: this.board.theme }, set, free, started: !!r.state, open: this.lobby().seats.filter(x => !x.on).map(x => x.name) });
    if (!s && r.state) { // a new phone may take back a seat whose phone has gone
      const on = this.lobby().seats; s = r.seats.find((x, i) => !on[i].on && !x.bot && x.name.toLowerCase() === name.toLowerCase());
      if (!s) return no('This game has started. To take back your seat, type your exact name.');
      s.token = token;
    }
    if (!s) {
      if (!name) return no('Type your name first');
      if (r.seats.length >= 6) return no('All 6 seats are taken');
      if (r.seats.some(x => x.name.toLowerCase() === name.toLowerCase())) return no('That name is taken');
      const piece = free.includes(m.piece) ? m.piece : free[0], open = COLORS.filter(c => !r.seats.some(x => x.color === c)), like = COLORS[set.indexOf(piece) % 6];
      s = { id: crypto.randomUUID().slice(0, 8), token, name, piece, color: open.includes(like) ? like : open[0] }; r.seats.push(s);
    }
    ws.serializeAttachment({ role: 'phone', seat: s.id }); if (s.auto || (r.state && !r.botAt && !r.turnEnd)) { s.auto = false; this.plan(); } await this.save();
    this.tell(ws, { t: 'welcome', seat: s.id, board: this.board, ...this.snapshot(this.who(ws)) }); this.all({ t: 'lobby', lobby: this.lobby() });
  }

  async fromHost(m, no) {
    const r = this.r;
    if (m.t === 'done') { if (m.seq >= r.seq) await this.idle(); return; }
    if (m.t === 'act') { const i = r.seats.findIndex(s => s.id === m.seat); if (i < 0 || this.lobby().seats[i].on) return no('That player is using their own phone'); return this.apply(i, m.action); }
    if (m.t === 'again' && r.state?.phase === 'over') { r.state = null; r.offers = []; r.auctionEnd = 0; r.miniEnd = 0; r.lockUntil = 0; r.botAt = r.turnEnd = 0; for (const s of r.seats) s.auto = false; await this.save(); return this.all({ t: 'reset', ...this.snapshot() }); }
    if (m.t === 'auto' && r.state) { const i = r.seats.findIndex(s => s.id === m.seat); if (i < 0 || this.lobby().seats[i].on) return no('That player is using their own phone'); r.seats[i].auto = true; if (!this.locked()) this.plan(); await this.save(); return this.all({ t: 'lobby', lobby: this.lobby() }); }
    if (r.state) return;
    if (m.t === 'addbot') {
      const set = PIECES[this.board.theme || 'harbour'], piece = pick(set.filter(p => !r.seats.some(x => x.piece === p)).map(p => [p]), 1), name = BOT_NAMES.find(n => !r.seats.some(x => x.name === n)); if (r.seats.length >= 6) return no('All 6 seats are taken');
      r.seats.push({ id: crypto.randomUUID().slice(0, 8), bot: true, name, piece, color: COLORS.find(c => !r.seats.some(x => x.color === c)) });
    } else if (m.t === 'options') r.options = rules(m.options);
    else if (m.t === 'kick') { r.seats = r.seats.filter(s => s.id !== m.seat); await this.ctx.storage.delete('face:' + m.seat); this.seat(m.seat, { t: 'kicked' }); for (const w of this.sockets(a => a.seat === m.seat)) w.close(4001, 'Removed'); }
    else if (m.t === 'start') {
      if (r.seats.length < 2) return no('You need at least 2 players'); if (r.seats.every(s => s.bot)) return no('Someone has to join with a phone');
      r.state = newGame(this.board, r.seats, undefined, r.options); r.lockUntil = 0; this.plan(); await this.save(); return this.all({ t: 'started', ...this.snapshot(), state: true });
    } else return;
    await this.save(); this.all({ t: 'lobby', lobby: this.lobby() });
  }

  async fromPhone(ws, id, m, no) {
    const r = this.r, me = r.seats.findIndex(s => s.id === id); if (me < 0) return;
    if (m.t === 'act') return this.apply(me, m.action);
    if (m.t === 'skip') { if (this.locked()) for (const w of this.hosts()) this.tell(w, { t: 'skip' }); return; }
    if (m.t === 'say') { const now = Date.now(); if (!SAY[m.k] || now - (this.said?.get(id) || 0) < 1500) return; (this.said ||= new Map()).set(id, now); for (const w of this.hosts()) this.tell(w, { t: 'say', p: me, text: SAY[m.k] }); return; }
    if (!r.state) return;
    if (m.t === 'tap') { // nobody can climb faster than 14 taps a second
      const now = Date.now(), run = now - (r.miniEnd - RACE); if (!r.miniEnd || run < 0 || r.state.players[me].out) return;
      (this.taps ||= [])[me] = Math.max(this.taps[me] || 0, Math.min(m.n | 0, Math.ceil(run / 1000 * 14))); for (const w of this.hosts()) this.tell(w, { t: 'climb', taps: r.state.players.map((_, k) => this.taps[k] || 0) }); return;
    }
    const mine = r.offers.find(o => o.from === me), clean = x => ({ deeds: Array.isArray(x?.deeds) ? x.deeds.slice(0, 40) : [], cash: x?.cash ?? 0, passes: x?.passes ?? 0 });
    if (m.t === 'offer') { // the maker's phone shows a code; only the named player's phone can redeem it
      const o = { from: me, to: m.to, give: clean(m.give), get: clean(m.get) }, why = tradeProblem(r.state, this.board, o); if (why) return no(why);
      if (r.seats[o.to]?.bot || r.seats[o.to]?.auto) { // a computer player has no phone to meet, so it answers at once
        if (this.locked()) return no('Wait for the big screen to finish'); const yes = takesDeal(r.state, this.board, o); this.tell(ws, { t: 'answered', yes, bot: true }); return yes ? this.run({ type: 'trade', p: me, offer: o }) : undefined;
      }
      r.offers = r.offers.filter(x => x.from !== me); r.offers.push({ ...o, id: crypto.randomUUID(), codes: [], met: false }); await this.newCode(ws, me); return;
    }
    if (m.t === 'code' && mine && !mine.met) return this.newCode(ws, me);
    if (m.t === 'cancel' && mine) { r.offers = r.offers.filter(x => x !== mine); await this.save(); this.seat(r.seats[mine.to].id, { t: 'dealoff' }); return; }
    if (m.t === 'scan') {
      const now = Date.now(), miss = (this.misses.get(id) || []).filter(t => now - t < 30000); if (miss.length >= 5) return no('Too many wrong codes. Wait 30 seconds');
      const code = String(m.code || '').trim(), o = r.offers.find(x => x.to === me && !x.met && x.codes.some(c => c.until > now && (c.pin === code || c.secret === code)));
      if (!o) { this.misses.set(id, [...miss, now]); return no('No deal for you with that code. It may have just changed'); }
      o.met = true; o.codes = []; await this.save(); this.tell(ws, { t: 'deal', id: o.id, offer: { from: o.from, to: o.to, give: o.give, get: o.get } }); this.seat(r.seats[o.from].id, { t: 'met' }); return;
    }
    if (m.t === 'answer') {
      const o = r.offers.find(x => x.id === m.id && x.to === me && x.met); if (!o) return no('That deal is gone');
      if (m.yes && this.locked()) return no('Wait for the big screen to finish');
      r.offers = r.offers.filter(x => x !== o); this.seat(r.seats[o.from].id, { t: 'answered', yes: !!m.yes });
      if (m.yes) return this.run({ type: 'trade', p: me, offer: { from: o.from, to: o.to, give: o.give, get: o.get } }); await this.save();
    }
  }
  async newCode(ws, me) {
    const o = this.r.offers.find(x => x.from === me), c = { pin: pick('0123456789', 4), secret: pick(LETTERS, 14), until: Date.now() + 32000 };
    o.codes = [o.codes.at(-1), c].filter(Boolean); await this.save(); this.tell(ws, { t: 'code', pin: c.pin, secret: c.secret, offer: { from: o.from, to: o.to, give: o.give, get: o.get } });
  }

  // --- rules
  async apply(p, a) {
    if (!this.r.state || !a || !['roll', 'bail', 'buy', 'pass', 'end', 'bid', 'drop', 'build', 'sell', 'mortgage', 'lift', 'settle', 'bankrupt', 'borrow', 'repay', 'play'].includes(a.type)) return;
    if (this.locked()) throw new Error('Wait for the big screen to finish');
    await this.run({ type: a.type, p, i: a.i, amount: a.amount, card: a.card, n: a.n, t: a.t, auto: a.auto === true });
  }
  /** The big screen has caught up: unlock the phones, and start a waiting race. */
  async idle() {
    const r = this.r; r.lockUntil = 0;
    if (r.state?.mini && !r.state.debts.length && !r.miniEnd) { r.miniEnd = Date.now() + 4000 + RACE; this.taps = []; this.climb(); }
    this.plan(); await this.save(); this.all({ t: 'idle', race: this.race(), turnLeft: this.turnLeft() });
  }
  climb() { // computer players tap at a human pace
    clearInterval(this.beat); const who = this.bots().filter(k => !this.r.state.players[k].out), pace = Object.fromEntries(who.map(k => [k, 4.5 + Math.random() * 3])); if (!who.length) return;
    this.beat = setInterval(() => { const r = this.r; if (!r?.miniEnd) return clearInterval(this.beat); const run = (Date.now() - (r.miniEnd - RACE)) / 1000; if (run < 0) return; for (const k of who) this.taps[k] = Math.floor(Math.min(8, run) * pace[k]); for (const w of this.hosts()) this.tell(w, { t: 'climb', taps: r.state.players.map((_, k) => this.taps[k] || 0) }); }, 350);
  }
  async run(action) {
    const r = this.r, { state, events } = act(r.state, this.board, action); r.state = state; r.seq++;
    const quick = events.every(e => ['bid', 'drop', 'auction'].includes(e.type)), now = Date.now();
    r.auctionEnd = !state.auction ? 0 : events.some(e => e.type === 'auction') ? now + 27000 : action.type === 'bid' ? Math.max(r.auctionEnd, now + 10000) : r.auctionEnd;
    if (!quick && this.hosts().length) r.lockUntil = now + 75000; const free = !r.lockUntil;
    if (!state.mini) r.miniEnd = 0; this.plan();
    await this.save();
    this.all({ t: 'play', seq: r.seq, events, state: true, busy: this.locked(), auctionLeft: r.auctionEnd ? r.auctionEnd - now : 0, turnLeft: this.turnLeft() });
    if (free && state.mini) await this.idle(); // no big screen connected, so do not wait for it
  }
  async alarm() {
    const r = this.r, now = Date.now(); if (!r) return;
    if (r.active + DAY <= now + 100) { for (const w of this.ctx.getWebSockets()) w.close(4004, 'Room closed'); await this.ctx.storage.deleteAll(); this.r = undefined; return; }
    if (r.lockUntil && r.lockUntil <= now + 100) return this.idle(); // the big screen went quiet
    if (r.auctionEnd && r.auctionEnd <= now + 100) return this.run({ type: 'hammer', p: r.state.players.find(p => !p.out).id });
    if (r.miniEnd && r.miniEnd <= now + 100) { r.miniEnd = 0; return this.run({ type: 'miniEnd', p: r.state.players.find(p => !p.out).id, scores: r.state.players.map((_, k) => this.taps?.[k] || 0) }); }
    const st = r.state, on = this.sockets(a => a.role).length, late = r.turnEnd && r.turnEnd <= now + 100;
    if (on && st && ((r.botAt && r.botAt <= now + 100) || late)) {
      const move = late ? (st.debts.length ? { type: 'settle', p: st.debts[0].p, auto: true } : { type: { roll: 'roll', buy: 'pass', manage: 'end' }[st.phase], p: st.turn }) : botNext(st, this.board, this.bots());
      r.botAt = r.turnEnd = 0; if (move) try { return await this.run(move); } catch (e) { console.error('computer move failed', move, e); if (st.phase === 'manage') return this.run({ type: 'end', p: st.turn }); }
    }
    await this.ctx.storage.setAlarm(this.due());
  }
}
