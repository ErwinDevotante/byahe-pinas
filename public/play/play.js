// Phone controller. Shows one player's hand and sends requests; the room decides everything.
import { bidStep, buildCost, deedMoves, liftCost, priceFor, rentFor, tradable, tradeProblem } from '../js/engine.js';
import { CARDS, GOALS, flavour, lend, newsOf, unit } from '../js/extras.js';
import { CAST, SHAPES, TONES, castFace } from '../js/cast.js';
import { connect, store } from '../js/net.js';
import { askMotion, makeTray, motion } from './shake.js';
import qrcode from '../js/vendor/qrcode.js';

const $ = id => document.getElementById(id), page = $('page');
const el = (tag, props = {}, ...kids) => { const { css, ...p } = props, n = Object.assign(document.createElement(tag), p); for (const k in css) n.style.setProperty(k, css[k]); n.append(...kids.filter(k => k != null && k !== false)); return n; };
const btn = (t, f, cls = '', off = false) => el('button', { textContent: t, className: cls, disabled: off, onclick: f });
const img = p => `../img/${p}.png`, NAMES = { ejeep: 'E-jeepney', habal: 'Habal-habal', halohalo: 'Halo-halo', airplane: 'Plane', taxicab: 'Taxi', rocketship: 'Rocket', ufo: 'UFO' }, title = s => NAMES[s] || s[0].toUpperCase() + s.slice(1);
const COLORS = ['#f0674e', '#f6bf26', '#4f93ea', '#a67be0', '#6fbf4b', '#f58cb4'];
let code = location.hash.slice(1).toUpperCase(), net, token, door, board, lobby, state, seat, busy = false, busyUntil = 0, tab = 'turn', hammerAt = 0, up = true, piece, name = store.get('dr-name') || '';
let draft = null, offer = null, deal = null, scanning = null, lastCash = null , aim = null, race = null, giveUp = false, turnEnds = 0, autoEnd = !!store.get('dr-autoend'), endTimer, log = [];
const me = () => lobby.seats.findIndex(s => s.id === seat), mine = () => state.players[me()], cash = n => board.currency.symbol + n.toLocaleString('en');
const locked = () => busy && Date.now() < busyUntil, pin = () => board?.theme === 'pinas', color = i => board.groups.find(g => g.id === board.spaces[i].group)?.color || '#51707a';
const buzz = p => { if (navigator.userActivation?.hasBeenActive ?? true) navigator.vibrate?.(p); }, send = m => { if (!net.send(m)) toast('Reconnecting. Try again in a moment'); }, act = a => send({ t: 'act', action: a });
// ---------- movement: screens slide the way you are heading, and stay put when only the numbers change
const ORDER = ['turn', 'deeds', 'trade', 'cards', 'table'], still = matchMedia('(prefers-reduced-motion: reduce)').matches, put = page.replaceChildren.bind(page); let seenKey = '', seenTab = 'turn';
page.replaceChildren = (...n) => {
  put(...n); const key = tab + (page.querySelector('h1, h2')?.textContent || ''), from = ORDER.indexOf(tab) - ORDER.indexOf(seenTab); if (key === seenKey) return; seenKey = key; seenTab = tab; page.scrollTop = 0; page.getAnimations().forEach(a => a.cancel());
  if (!still) page.animate([{ transform: from ? `translateX(${Math.sign(from) * 70}px)` : 'translateY(26px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
};
let drag = null; // swipe between tabs; the page follows the finger
page.addEventListener('pointerdown', e => { drag = !$('tabs').hidden && !race && !faceUi && !scanning && !state?.auction && e.isPrimary && !e.target.closest('.tray, .fan, .shouts, .bust, input, #climb') ? { x: e.clientX, y: e.clientY, t: performance.now(), on: false } : null; });
page.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.on) { if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; } if (Math.abs(dx) < 14) return; drag.on = true; page.setPointerCapture(e.pointerId); } const i = ORDER.indexOf(tab), edge = (dx > 0 && i === 0) || (dx < 0 && i === 4); drag.dx = dx; page.style.transform = `translateX(${dx * (edge ? .18 : .85)}px)`; });
const drop = e => {
  const d = drag; drag = null; if (!d?.on) return; const v = d.dx / (performance.now() - d.t), i = ORDER.indexOf(tab), to = ORDER[i - Math.sign(d.dx)], far = to && e.type === 'pointerup' && (Math.abs(d.dx) > innerWidth * .28 || Math.abs(v) > .45), now = page.style.transform; page.style.transform = ''; addEventListener('click', c => { c.stopPropagation(); c.preventDefault(); }, { capture: true, once: true }); setTimeout(() => dispatchEvent(new Event('click')), 60);
  if (still) return far && go(to); if (!far) return page.animate([{ transform: now }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,1.3,.4,1)' });
  page.animate([{ transform: now }, { transform: `translateX(${Math.sign(d.dx) * innerWidth}px)`, opacity: .2 }], { duration: 130, easing: 'ease-out' }).onfinish = () => go(to);
};
page.addEventListener('pointerup', drop); page.addEventListener('pointercancel', drop);
function count(from, to) { // money rolls to its new value
  const t0 = performance.now(), o = $('cash'), id = count.id = {}; const f = now => { if (count.id !== id) return; const t = still ? 1 : Math.min(1, (now - t0) / 700); o.textContent = cash(Math.round(from + (to - from) * (1 - (1 - t) ** 3))); if (t < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
}
addEventListener('shakeready', () => { if (tray.node.isConnected && !tray.thrown) { const h = page.querySelector('.shakehead p'); if (h) { h.textContent = 'Shake your phone, then stop to throw'; h.nextSibling?.remove(); } } });
const tray = makeTray(() => { act({ type: 'roll' }); setTimeout(() => { if (tray.thrown && state?.phase === 'roll' && state.turn === me() && !locked()) { tray.stop(); draw(); } }, 2500); }); // dice come back if the throw never arrived
function toast(t) { $('toast').textContent = t; $('toast').className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(() => { $('toast').className = ''; }, 3200); }

// ---------- joining
function enter() {
  if (!/^[A-Z]{4}$/.test(code)) {
    const f = el('input', { className: 'field code', maxLength: 4, autocomplete: 'off', ariaLabel: 'Room code' });
    return page.replaceChildren(el('h1', { textContent: 'Join a game' }), el('p', { textContent: 'Type the 4 letters on the big screen.' }), f, btn('Next', () => { code = f.value.trim().toUpperCase(); if (/^[A-Z]{4}$/.test(code)) { history.replaceState(null, '', '#' + code); enter(); } else toast('The code is 4 letters'); }, 'go big'));
  }
  token = store.get('dr-seat-' + code); if (!token) store.set('dr-seat-' + code, token = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join(''));
  page.replaceChildren(el('p', { className: 'wait', textContent: 'Finding the room…' })); net?.close();
  net = connect(code, () => ({ t: 'join', token, peek: true }), onMsg);
}
function drawDoor() {
  document.body.dataset.theme = door.board.theme || ''; if (!door.free.includes(piece)) piece = door.free[0];
  const f = el('input', { className: 'field', maxLength: 14, value: name, placeholder: 'Your name', ariaLabel: 'Your name', autocomplete: 'off', oninput: () => { name = f.value; } });
  const go = () => { askMotion(); name = f.value.trim(); store.set('dr-name', name); send({ t: 'join', token, name, piece }); };
  if (door.started) return page.replaceChildren(el('h1', { textContent: 'Take back your seat' }), el('p', { textContent: door.open.length ? 'This game has started. Tap your name to carry on from this phone.' : 'This game has started and every player is connected.' }), ...door.open.map(n => btn(n, () => { askMotion(); name = n; send({ t: 'join', token, name }); }, 'big')));
  const hero = el('div', { className: 'hero' }), choose = p => { piece = p; paint(COLORS[door.set.indexOf(p) % 6]); hero.replaceChildren(el('img', { src: img(p), alt: title(p) })); for (const b of list.children) b.setAttribute('aria-pressed', b.dataset.p === p); buzz(10); };
  const list = el('div', { className: 'pieces' }, ...door.set.map(p => { const b = el('button', { disabled: !door.free.includes(p), onclick: () => choose(p) }, el('img', { src: img(p), alt: '' }), title(p)); b.dataset.p = p; return b; }));
  page.replaceChildren(el('h1', { textContent: door.board.name }), hero, f, list, btn('Join', go, 'go big')); choose(piece);
}
function onMsg(m) {
  if (m.lobby) lobby = m.lobby;
  const was = state?.turn, phase = state?.phase;
  if (m.t === 'up') up = true;
  if (m.t === 'down') { up = false; if (state) draw(); return; }
  if (m.t === 'gone') return page.replaceChildren(el('h1', { textContent: 'Room not found' }), el('p', { textContent: 'It may have closed. Check the code on the big screen.' }), btn('Type a code', () => { code = ''; history.replaceState(null, '', '#'); enter(); }, 'go big'));
  if (m.t === 'kicked') { $('top').hidden = $('tabs').hidden = true; store.set('dr-seat-' + code, null); return page.replaceChildren(el('h1', { textContent: 'You left the room' }), btn('Join again', enter, 'go big')); }
  if (m.t === 'door') { door = m; return drawDoor(); }
  if (m.t === 'no') return toast(m.msg);
  if (m.t === 'welcome') { ({ board, seat } = m); document.body.dataset.theme = board.theme || ''; keepAwake(); }
  if ('state' in m) state = m.state;
  if (m.t === 'reset') { offer = deal = draft = null; tab = 'turn'; }
  if ('busy' in m) { busy = m.busy; busyUntil = Date.now() + 75000; clearTimeout(onMsg.t); if (busy) onMsg.t = setTimeout(draw, 75100); }
  if ('turnLeft' in m) turnEnds = m.turnLeft ? Date.now() + m.turnLeft : 0;
  if (m.t === 'play') note(m.events);
  if (m.t === 'welcome' || m.t === 'started' || m.t === 'reset') log = m.t === 'welcome' ? store.get('dr-log-' + code) || [] : [];
  if ('auctionLeft' in m) hammerAt = Date.now() + m.auctionLeft;
  if (m.t === 'idle') busy = false;
  if (m.race && !race) { race = { start: Date.now() + m.race.startsIn, end: Date.now() + m.race.left, n: 0 }; closeFaceUi(); stopScan(); buzz([50, 40, 50]); }
  if (state && !state.mini) race = null;
  if (!state?.debts?.length) giveUp = false;
  if (m.t === 'code') { offer = m; buzz(20); }
  if (m.t === 'met') { offer = { ...offer, met: true }; buzz([40, 60, 40]); }
  if (m.t === 'answered') { offer = null; if (m.yes) { draft = null; tab = 'turn'; } else if (m.bot) { buzz(80); toast('The computer wants a better deal'); return; } toast(m.yes ? 'Deal done' : m.bot ? 'The computer wants a better deal' : 'They turned it down'); buzz(80); }
  if (m.t === 'deal') { deal = m; stopScan(); buzz([40, 60, 40]); }
  if (m.t === 'dealoff') { if (deal) toast('The deal was withdrawn'); deal = null; }
  if (m.t === 'started') { tab = 'turn'; buzz(60); }
  if (state && lobby && !busy && !state.auction && state.phase === 'roll' && state.turn === me() && (m.t === 'idle' || was !== state.turn)) buzz([60, 50, 60]);
  if (m.t === 'play' && state.auction && phase !== 'auction') { stopScan(); tab = 'turn'; buzz([50, 40, 50, 40, 50]); }
  if (faceUi && !race) { if (m.t === 'welcome') drawTop(); return; } // finish the scan first
  if (m.t === 'lobby' && state && (tab === 'trade' || race)) return; // keep half-made deals on screen
  if (m.t === 'play' && tab === 'trade' && !state.auction && state.phase !== 'over' && !['deal', 'answered'].includes(m.t)) { drawTop(); return; }
  draw();
}

// ---------- screens
function drawTop() {
  const s = lobby.seats[me()], p = state && mine(), pic = s.face ? store.get('dr-pic-' + seat) : null; $('top').hidden = false; $('tabs').hidden = !state || state.phase === 'over' || !!race; paint(s.color);
  if ($('face').getAttribute('src') !== (pic || img(s.piece))) { $('face').src = pic || img(s.piece); $('face').className = pic ? 'snap' : ''; } $('me').textContent = s.name; $('round').textContent = p ? (p.out ? '' : state.options.rounds ? `Round\n${state.round} of ${state.options.rounds}` : `Round\n${state.round}`) : '';
  if (!p) { count.id = null; $('cash').textContent = ''; lastCash = null; } else if (p.out) { count.id = null; $('cash').textContent = 'Bankrupt'; } else if (lastCash !== p.cash) {
    const d = p.cash - (lastCash ?? p.cash); if (lastCash === null) { count.id = null; $('cash').textContent = cash(p.cash); } else {
      count(lastCash, p.cash); const D = $('delta'); D.textContent = (d > 0 ? '+' : '−') + cash(Math.abs(d)); D.className = d < 0 ? 'less' : ''; D.getAnimations().forEach(a => a.cancel()); D.animate([{ opacity: 0, transform: 'translateY(10px) scale(.8)' }, { opacity: 1, transform: 'none', offset: .1, easing: 'linear' }, { opacity: 1, transform: 'none', offset: .8 }, { opacity: 0, transform: 'translateY(-12px)' }], { duration: 2600, easing: 'cubic-bezier(.2,1.4,.4,1)' });
    } lastCash = p.cash;
  }
  $('pill').style.setProperty('--at', ORDER.indexOf(tab)); for (const b of $('tabs').querySelectorAll('button')) { b.setAttribute('aria-current', b.dataset.tab === tab); b.classList.toggle('ping', b.dataset.tab === 'turn' && tab !== 'turn' && !!state && !locked() && (state.debts.some(d => d.p === me()) || (!state.debts.length && state.turn === me() && !state.mini) || !!state.auction?.in.includes(me()))); }
}
const paint = c => { if (paint.c === c) return; paint.c = c; document.documentElement.style.setProperty('--c', c); document.querySelector('meta[name=theme-color]').content = c; };
const waitFor = (t, sub, who = me()) => el('div', { className: 'wait' }, el('img', { src: img(lobby.seats[who].piece), alt: '' }), el('h2', { textContent: t }), el('p', { textContent: sub }));
function draw() {
  if (!(state?.phase === 'roll' && state.turn === me() && tab === 'turn' && !locked() && !state.debts.length && !state.mini && up && !deal)) tray.stop();
  if (!lobby || me() < 0) return; drawTop();
  if (!up) return page.replaceChildren(waitFor('Reconnecting…', 'Your seat is safe.'));
  if (!state) return page.replaceChildren(waitFor('You are in!', 'The game starts from the big screen.'), btn(lobby.seats[me()].face ? 'Change my face' : 'Put my face on my piece', openFace, 'go big'), btn('Leave', () => { net.close(); store.set('dr-seat-' + code, null); $('top').hidden = true; code = ''; lobby = null; enter(); }));
  if (state.phase === 'over') return page.replaceChildren(waitFor(state.winner === me() ? (pin() ? 'Panalo ka!' : 'You win!') : `${state.players[state.winner].name} wins`, 'Play again from the big screen.'));
  const top = page.scrollTop, owe = state.debts?.find(d => d.p === me()); if (race) drawRace(); else if (deal) drawDeal(); else if (owe && tab === 'turn' && !locked()) drawDebt(owe); else ({ turn: drawTurn, deeds: drawDeeds, trade: drawTrade, cards: drawCards, table: drawTable })[tab](); page.scrollTop = tab === 'deeds' || tab === 'cards' ? top : 0;
}
function rents(i) { const s = board.spaces[i], L = s.type === 'property' ? ['Rent', '1 house', '2 houses', '3 houses', '4 houses', 'Landmark'] : null; const t = s.rent || s.multiplier; return el('table', {}, el('tbody', {}, ...t.map((r, k) => el('tr', {}, el('td', { textContent: L ? L[k] : `${k + 1} owned` }), el('td', { textContent: s.multiplier ? `${cash(r)} × dice` : cash(r) }))))); }
const dark = h => { const [r, g, b] = [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)); return r * .3 + g * .59 + b * .11 < 140; };
const plate = i => el('div', { className: 'deed big-ticket', css: { '--k': color(i), '--t': dark(color(i)) ? '#fff' : '#1d1530' } }, el('div', { className: 'bar' }, el('span', { textContent: board.spaces[i].name }), el('span', { textContent: cash(board.spaces[i].price) })), rents(i));

function drawTurn() {
  if (state.auction) return drawAuction();
  const p = mine(), who = state.players[state.turn], s = board.spaces[p.pos]; $('climb')?.remove(); if (p.out) return page.replaceChildren(waitFor('You are out', 'Stay and watch the rest fall.'));
  const news = newsOf(state, board), note = news ? el('div', { className: 'news' }, el('b', { textContent: news.title }), news.text) : '', debtor = state.debts[0];
  if (locked()) return page.replaceChildren(waitFor('Watch the big screen', 'Your buttons come back when it stops.'), btn('Skip the animation', () => send({ t: 'skip' })), shouts());
  if (state.mini) return page.replaceChildren(waitFor('Palosebo next', 'Get your thumb ready.'));
  if (debtor) return page.replaceChildren(waitFor(`${state.players[debtor.p].name} has to pay up`, `They owe ${cash(debtor.amount)}. Maybe offer them a deal?`), shouts());
  if (who !== p) return page.replaceChildren(note, waitFor(pin() ? `Si ${who.name} muna` : `${who.name}'s turn`, 'You can build or trade while you wait.', who.id), shouts());
  const out = [note, turnEnds ? el('div', { className: 'clock' }, el('i', { id: 'turnclock' })) : ''], price = state.phase === 'buy' ? priceFor(state, board, p.pos, me()) : 0;
  if (state.phase === 'roll') {
    const h = p.brig ? `Shake a double` : state.again ? 'Shake again!' : pin() ? 'Ikaw na! Shake' : 'Shake to roll', say = p.brig ? `${board.spaces[10].name}, try ${p.brig} of ${board.rules.brigTurns}` : state.again ? 'You rolled a double' : '', hint = el('p', { textContent: say || 'Shake your phone, then stop to throw' });
    tray.start(); out.push(el('div', { className: 'shakehead' }, el('h2', { textContent: h }), hint), tray.node);
    clearTimeout(drawTurn.h); if (!motion.live) drawTurn.h = setTimeout(() => { if (!motion.live && hint.isConnected) { hint.textContent = 'Swirl the dice with your finger, then let go'; if (window.DeviceMotionEvent?.requestPermission && !hint.nextSibling) hint.after(btn('Turn on shaking', async () => { await askMotion(); if (motion.blocked) toast('Motion is blocked for this site. Swirl the dice instead'); else draw(); }, '')); } }, 900);
    if (p.brig) out.push(btn(p.passes ? 'Use your way out' : `Pay ${cash(board.rules.brigFine)} to leave`, () => act({ type: 'bail' }), 'big', !p.passes && p.cash < board.rules.brigFine)); else out.push(ahead(p));
    out.push(btn('Roll without shaking', () => tray.throwNow(), 'link tap'));
  }
  if (state.phase === 'buy') out.push(el('h2', { textContent: `Buy ${s.name}?` }), plate(p.pos), el('div', { className: 'row thumb' }, btn(state.options.auction ? 'Auction it' : 'Leave it', () => act({ type: 'pass' }), 'big'), btn(`Buy ${cash(price)}`, () => act({ type: 'buy' }), 'go big', p.cash < price)), p.cash < price && el('p', { textContent: 'You do not have the cash. You can sell buildings or mortgage under Deeds.' }));
  clearTimeout(endTimer); if (state.phase === 'manage' && autoEnd && !canBuild()) { out.push(waitFor('Ending your turn', 'Auto-end is on. Tap Wait to stay.'), btn('Wait', () => { clearTimeout(endTimer); autoEnd = false; draw(); autoEnd = !!store.get('dr-autoend'); }, 'go big')); endTimer = setTimeout(() => { if (state?.phase === 'manage' && state.turn === me() && !state.debts.length && tab === 'turn') act({ type: 'end' }); }, 2500); return page.replaceChildren(...out.filter(Boolean)); }
  if (state.phase === 'manage') out.push(el('h2', { textContent: `You are at ${s.name}` }), ['property', 'transit', 'utility'].includes(s.type) ? plate(p.pos) : el('p', { className: 'lead', textContent: 'Build or trade first if you like.' }), el('div', { className: 'row thumb' }, btn('Build', () => go('deeds'), 'big'), btn('Trade', () => go('trade'), 'big')), btn('End turn', () => act({ type: 'end' }), 'go big end'));
  page.replaceChildren(...out.filter(Boolean));
}
const canBuild = () => Object.keys(state.deeds).some(i => deedMoves(state, board, +i, me()).includes('build') && mine().cash >= buildCost(state, board, +i));
/** Every place the next throw can reach, with what it would mean. */
function ahead(p) {
  const rows = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => {
    const i = (p.pos + n) % 40, s = board.spaces[i], d = state.deeds[i], ways = 6 - Math.abs(7 - n);
    const [t, k] = !['property', 'transit', 'utility'].includes(s.type) ? [s.type === 'tax' ? `Pay ${cash(s.amount ?? 0)}` : '', s.type === 'tax' ? 'bad' : ''] : !d ? [`For sale, ${cash(priceFor(state, board, i, p.id))}`, 'good'] : d.owner === p.id ? ['Yours', ''] : d.mortgaged ? ['No rent', ''] : [`Rent ${cash(rentFor(state, board, i, n))}`, 'bad'];
    return el('tr', {}, el('td', { textContent: n }), el('td', { css: { '--k': color(i) } }, el('i', { className: 'dab' }), s.name), el('td', { textContent: t, className: k }), el('td', { textContent: `${Math.round(ways / .36)}%` }));
  });
  return el('details', { className: 'ahead', open: !!store.get('dr-ahead'), ontoggle: e => store.set('dr-ahead', e.target.open || null) }, el('summary', { textContent: "What's ahead" }), el('table', {}, el('tbody', {}, ...rows)));
}
function drawAuction() {
  const a = state.auction, p = mine(), n = me(), step = bidStep(board), low = a.bid + step, bid = v => act({ type: 'bid', amount: v }), out = [el('h2', { textContent: `${pin() ? 'Subasta' : 'Auction'}: ${board.spaces[a.i].name}` }), el('div', { className: 'clock' }, el('i', { id: 'hammer' })), el('p', { className: 'lead', textContent: a.by === null ? 'No bids yet' : a.by === n ? `You lead with ${cash(a.bid)}` : `${state.players[a.by].name} leads with ${cash(a.bid)}` })];
  if (p.out || !a.in.includes(n)) out.push(el('p', { textContent: 'You are out of this one.' }));
  else if (a.by !== n) { const f = el('input', { className: 'field', type: 'number', inputMode: 'numeric', min: low, max: p.cash, placeholder: `${low.toLocaleString('en')} or more`, ariaLabel: 'Your bid' }); out.push(el('div', { className: 'row' }, ...[low, a.bid + step * 3, a.bid + step * 8].map((v, k) => btn(cash(v), () => bid(v), k ? 'big' : 'go big', v > p.cash))), el('div', { className: 'row' }, f, btn('Bid this', () => bid(Math.floor(+f.value)))), btn('Drop out', () => act({ type: 'drop' }))); }
  out.push(plate(a.i));
  page.replaceChildren(...out); tickClock();
}
function tickClock() { const h = $('hammer'); if (h) h.style.width = Math.max(0, Math.min(100, (hammerAt - Date.now()) / 270)) + '%'; }
setInterval(() => { tickClock(); const h = $('turnclock'); if (h && lobby?.options?.timer) h.style.width = Math.max(0, Math.min(100, (turnEnds - Date.now()) / lobby.options.timer / 10)) + '%'; }, 250);

function drawDeeds() {
  const n = me(), own = Object.keys(state.deeds).map(Number).filter(i => state.deeds[i].owner === n), open = new Set([...page.querySelectorAll('details[open]')].map(d => +d.dataset.i)), off = locked();
  const T = { build: i => `Build for ${cash(buildCost(state, board, i))}`, sell: i => `Sell a building for ${cash(board.groups.find(g => g.id === board.spaces[i].group).buildCost / 2 | 0)}`, mortgage: i => `Mortgage for ${cash(board.spaces[i].mortgage)}`, lift: i => `Lift mortgage for ${cash(liftCost(board, i))}` };
  own.sort((a, b) => color(a).localeCompare(color(b)) || a - b);
  page.replaceChildren(el('h2', { textContent: own.length ? 'Your deeds' : 'No deeds yet' }), own.length ? el('p', { textContent: 'Own a full colour set to build. Tap a deed to manage it.' }) : el('p', { textContent: 'Places you buy show up here.' }), mine().passes > 0 && el('p', { className: 'lead', textContent: `You hold ${mine().passes} way out of ${board.spaces[10].name}` }) || '', ...own.map(i => { const d = state.deeds[i], s = board.spaces[i], r = rentFor(state, board, i), det = el('details', { className: 'deed' + (d.mortgaged ? ' mort' : ''), open: open.has(i) }, el('summary', { css: { '--k': color(i) } }, el('span', { textContent: s.name }), el('span', { textContent: d.mortgaged ? 'Mortgaged' : (d.level === 5 ? 'Landmark, ' : d.level ? `${d.level} built, ` : '') + (s.multiplier ? 'rent by dice' : `rent ${cash(r)}`) })), rents(i), el('div', { className: 'row' }, ...deedMoves(state, board, i, n).map(m => btn(T[m](i), () => act({ type: m, i }), m === 'build' ? 'go' : '', off)))); det.dataset.i = i; return det; }), ...setsLeft(n));
}
/** Colour sets you have started, and a quick way to ask for what is missing. */
function setsLeft(n) {
  const list = board.groups.map(g => { const all = board.spaces.flatMap((s, i) => (s.group === g.id ? [i] : [])), miss = all.filter(i => state.deeds[i]?.owner !== n); return { g, all, miss }; }).filter(x => x.miss.length && x.miss.length < x.all.length).sort((a, b) => a.miss.length - b.miss.length); if (!list.length) return [];
  return [el('h2', { textContent: 'Sets to finish' }), ...list.map(({ g, all, miss }) => el('div', { className: 'side setleft', css: { '--k': g.color } }, el('b', { textContent: `${g.name}: ${all.length - miss.length} of ${all.length}` }), ...miss.map(i => { const o = state.deeds[i]?.owner; return o == null ? el('p', { textContent: `${board.spaces[i].name} is still for sale` }) : btn(`Ask ${state.players[o].name} for ${board.spaces[i].name}`, () => { if (offer) return go('trade'); draft = { to: o, give: { deeds: [], cash: 0, passes: 0 }, get: { deeds: tradable(state, board, i, o) ? [i] : [], cash: 0, passes: 0 } }; go('trade'); }); })))];
}
const HOW = () => [`Shake your phone, then stop, to throw the dice onto the big screen.`, `Land on a free place to buy it. If you leave it, it goes to auction when auctions are on.`, `Own every place of one colour to build there. Rent climbs with each building.`, `Deals need both phones together: one shows a code, the other scans it. The computer answers straight away.`, `Short of cash? Sell, mortgage, trade or borrow on 5-6.`, state?.options.rounds ? `The richest player after ${state.options.rounds} rounds wins.` : 'The last player who is not bankrupt wins.'];
/** Turn events into short lines for the history list. */
function note(events) {
  const N = p => state?.players[p]?.name ?? '', S = i => board.spaces[i].name;
  const T = { pay: e => (e.why === 'buy' || e.why === 'bid' ? '' : e.to === null ? `${N(e.from)} paid ${cash(e.amount)}` : e.from === null ? `${N(e.to)} got ${cash(e.amount)}` : `${N(e.from)} paid ${N(e.to)} ${cash(e.amount)}${e.why === 'rent' ? ' rent' : ''}`), own: e => `${N(e.p)} now owns ${S(e.i)}`, build: e => `${N(e.p)} ${e.amount < 0 ? 'sold a building' : 'built'} at ${S(e.i)}`, mortgage: e => `${N(e.p)} mortgaged ${S(e.i)}`, brig: e => `${N(e.p)} was sent to ${S(10)}`, trade: e => `${N(e.from)} and ${N(e.to)} made a deal`, bankrupt: e => `${N(e.p)} went bankrupt`, loan: e => `${N(e.p)} borrowed ${cash(e.amount)}`, miniResult: e => (e.p == null ? '' : `${N(e.p)} won the climb`), goal: e => `${N(e.p)} finished a secret goal` };
  for (const e of events) { const t = T[e.type]?.(e); if (t) log.unshift(t); } log = log.slice(0, 40); store.set('dr-log-' + code, log);
}
const opt = (t, on, f) => el('label', { className: 'pick' }, el('input', { type: 'checkbox', checked: on, onchange: e => f(e.target.checked) }), t);
function drawTable() { page.replaceChildren(el('h2', { textContent: 'Players' }), btn(lobby.seats[me()].face ? 'Change my face' : 'Put my face on my piece', openFace), state.options.pot ? el('p', { className: 'lead', textContent: `${board.spaces[20].name} pot: ${cash(state.pot)}` }) : '', opt('End my turn when there is nothing to build', autoEnd, v => { autoEnd = v; store.set('dr-autoend', v || null); }), ...state.players.map((p, i) => el('div', { className: 'player' + (p.out ? ' out' : ''), css: { '--k': p.color } }, el('img', { src: img(p.piece), alt: '' }), el('span', {}, p.name + (i === me() ? ' (you)' : ''), el('small', { textContent: p.out ? 'Bankrupt' : `${(k => k === 1 ? '1 deed' : `${k} deeds`)(Object.values(state.deeds).filter(d => d.owner === i).length)}, at ${board.spaces[p.pos].name}${p.loan ? `, owes ${cash(p.loan)}` : ''}${lobby.seats[i]?.bot || lobby.seats[i]?.auto ? ', computer' : lobby.seats[i]?.on ? '' : ', offline'}` })), el('b', { textContent: p.out ? '' : cash(p.cash) }))), el('details', { className: 'ahead' }, el('summary', { textContent: 'What happened' }), el('ol', {}, ...(log.length ? log : ['Nothing yet']).map(t => el('li', { textContent: t })))), el('details', { className: 'ahead' }, el('summary', { textContent: 'How to play' }), el('ol', {}, ...HOW().map(t => el('li', { textContent: t }))))); }

// ---------- cards, goal and loan
function drawCards() {
  const p = mine(), W = CARDS[flavour(board)], my = state.turn === me(), can = my && !state.played && !locked() && ['roll', 'buy', 'manage'].includes(state.phase) && !state.debts.length, l = lend(board), ask = c => (c === 'ride' ? state.phase === 'roll' && !p.brig : c === 'swap' ? state.phase !== 'buy' && !p.brig : true);
  if (!state.options.extras) return page.replaceChildren(waitFor('Classic game', 'Cards, goals and loans are switched off.'));
  if (aim) {
    const go2 = a => { act({ type: 'play', card: aim, ...a }); aim = null; tab = 'turn'; draw(); }, head = [el('h2', { textContent: W[aim][0] }), el('p', { textContent: W[aim][1] })];
    const list = aim === 'ride' ? [el('div', { className: 'pieces words' }, ...[1, 2, 3, 4, 5, 6].map(n => btn(`${n}: ${board.spaces[(p.pos + n) % 40].name}`, () => go2({ n }))))] : aim === 'swap' ? state.players.filter(q => q.id !== p.id && !q.out && !q.brig).map(q => btn(`${q.name}, at ${board.spaces[q.pos].name}`, () => go2({ t: q.id }), 'big')) : Object.keys(state.deeds).map(Number).filter(i => state.deeds[i].owner !== p.id).map(i => btn(`${board.spaces[i].name}, ${state.players[state.deeds[i].owner].name}`, () => go2({ i })));
    return page.replaceChildren(...head, ...(list.length ? list : [el('p', { textContent: 'Nothing to choose right now.' })]), btn('Back', () => { aim = null; draw(); }));
  }
  const armed = Object.keys(p.armed).map(c => W[c][0]);
  page.replaceChildren(el('h2', { textContent: pin() ? 'Diskarte' : 'Your cards' }), el('p', { textContent: p.hand.length ? 'Play one each turn. You get another when you pass ' + board.spaces[0].name + '.' : `No cards. Pass ${board.spaces[0].name} to get one.` }), el('div', { className: 'fan' }, ...p.hand.map(c => el('button', { className: 'hand', disabled: !can || !ask(c), onclick: () => { if (['ride', 'swap', 'blackout'].includes(c)) { aim = c; draw(); } else { act({ type: 'play', card: c }); go('turn'); } } }, el('b', { textContent: W[c][0] }), el('span', { textContent: W[c][1] }), el('i', { textContent: !my ? 'Wait for your turn' : state.played ? 'One card a turn' : can && ask(c) ? 'Tap to play' : 'Not right now' })))), armed.length ? el('p', { className: 'lead', textContent: `Ready to use: ${armed.join(', ')}` }) : '',
    el('div', { className: 'side' }, el('b', { textContent: 'Secret goal' }), el('p', { textContent: p.goal ? `${GOALS[p.goal].text}. Worth ${cash(unit(board) * GOALS[p.goal].pay)}.` : 'All done!' })),
    el('div', { className: 'side' }, el('b', { textContent: '5-6 loan' }), el('p', { textContent: p.loan ? `You owe ${cash(p.loan)}. It grows each time you pass ${board.spaces[0].name}.` : `Get ${cash(l.get)} now and pay back ${cash(l.owe)}. It grows each time you pass ${board.spaces[0].name}.` }), p.loan ? btn(`Pay back ${cash(p.loan)}`, () => act({ type: 'repay' }), '', p.cash < p.loan || locked()) : btn('Borrow', () => act({ type: 'borrow' }), '', locked() || (!my && !state.debts.some(d => d.p === p.id)) || state.phase === 'auction')));
}
function drawDebt(d) {
  const p = mine(), short = d.amount - p.cash, l = lend(board);
  page.replaceChildren(el('h2', { textContent: pin() ? 'Bayaran na!' : 'Time to pay' }), el('p', { className: 'lead', textContent: `You owe ${cash(d.amount)}${d.to === null ? '' : ` to ${state.players[d.to].name}`}.` }), el('p', { textContent: short > 0 ? `You are ${cash(short)} short. Choose how to raise it.` : 'You have enough now.' }),
    btn(`Pay ${cash(d.amount)}`, () => act({ type: 'settle' }), 'go big', short > 0), short > 0 ? el('div', { className: 'row' }, btn('Sell or mortgage', () => go('deeds')), btn('Trade', () => go('trade'))) : '', short > 0 && state.options.extras && !p.loan ? btn(`Borrow ${cash(l.get)} on 5-6`, () => act({ type: 'borrow' })) : '', short > 0 ? btn('Sort it out for me', () => act({ type: 'settle', auto: true })) : '', btn(giveUp ? 'Tap again to go bankrupt' : 'Give up', () => { if (giveUp) { giveUp = false; act({ type: 'bankrupt' }); } else { giveUp = true; draw(); } }));
}
// ---------- palosebo
function drawRace() {
  const wait = race.start - Date.now(); if (mine().out) return page.replaceChildren(waitFor('Palosebo!', 'Watch the climb on the big screen.'));
  if (wait > 0) { setTimeout(draw, Math.min(wait, 500)); return page.replaceChildren(el('h2', { textContent: 'Palosebo!' }), el('p', { textContent: 'Tap as fast as you can to climb the greased pole.' }), el('div', { className: 'wait' }, el('h1', { textContent: Math.ceil(wait / 1000), className: 'count' }))); }
  if (Date.now() > race.end) return page.replaceChildren(waitFor('Time!', 'Look up to see who won.'));
  if ($('climb')) return; const b = el('button', { id: 'climb', className: 'go' }, 'Tap!', el('small', { textContent: '0' }));
  b.addEventListener('pointerdown', e => { e.preventDefault(); if (Date.now() > race.end) return; race.n++; b.lastChild.textContent = race.n; b.style.setProperty('--up', Math.min(1, race.n / 84)); if (race.n % 3 === 0) buzz(8); }); page.replaceChildren(b);
  const t = setInterval(() => { if (!race || Date.now() > race.end) { clearInterval(t); if (race) { send({ t: 'tap', n: race.n }); draw(); } return; } send({ t: 'tap', n: race.n }); }, 220);
}
// ---------- quick shouts and faces
const SHOUTS = ['Sana all!', 'Hala!', 'Lodi!', 'Charot!', 'Aray ko!', 'G!', 'Utang muna', 'Salamat po'];
const shouts = () => el('div', { className: 'shouts' }, ...SHOUTS.map((s, k) => btn(s, () => { send({ t: 'say', k }); buzz(15); })));
const DOTS = { hairColor: ['#1d1614', '#3b2417', '#6b4327', '#a4703a', '#8b8f94', '#b3412f', '#3f63b5', '#7d5bbe', '#1f8a4c', '#e9a9bd'] };
const HAIR = { short: 'Short', fringe: 'Fringe', curly: 'Curly', long: 'Long', pony: 'Ponytail', bun: 'Bun', buzz: 'Buzz cut', cap: 'Cap', salakot: 'Salakot', hijab: 'Hijab', none: 'None' }, WEAR = { jersey: 'Jersey', barong: 'Barong', hoodie: 'Hoodie', tee: 'T-shirt', terno: 'Terno' }, EXTRA = { none: 'None', glasses: 'Glasses', shades: 'Shades' }, SHAPE = { oval: 'Oval', round: 'Round', long: 'Long', square: 'Square' }, TONE = { maputi: '#e2b48f', morena: '#c88f66', kayumanggi: '#a66c47', moreno: '#7e4c30' };
let faceUi = null;
async function openFace() {
  stopScan(); closeFaceUi(); const F = await import('./face.js'), stop = {}; faceUi = { stop }; const ui = faceUi, saved = store.get('dr-face-' + seat), deep = F.hasTrueDepth(), back = () => { closeFaceUi(); draw(); };
  const intro = () => page.replaceChildren(el('h2', { textContent: 'Put your face on your piece' }), el('p', { textContent: deep ? 'Hold the phone at arm\'s length. The TrueDepth camera measures your face in 3D.' : 'Hold the phone at arm\'s length. Look straight at it, then turn your head slowly to each side.' }), el('p', { textContent: 'The video stays on this phone. Only the finished 3D face goes to this room\'s big screen, where everyone playing can see it. It is deleted when you remove it, leave or the room closes. Scan only your own face.' }), btn(deep ? 'Scan with TrueDepth' : 'Start the scan', run, 'go big'), btn('Use a ready-made character', async () => { try { edit(await castFace(CAST[me() % CAST.length])); } catch { toast('The characters did not load. Try again'); } }, 'big'), saved ? btn('Use my last one', () => edit(saved), 'big') : '', lobby.seats[me()].face ? btn('Remove my face', async () => { store.set('dr-face-' + seat, null); store.set('dr-pic-' + seat, null); await post(null); back(); }) : '', btn('Back', back));
  const run = async () => {
    const v = el('video', { playsInline: true, muted: true, className: 'mirror' }), note = el('p', { className: 'lead', textContent: 'Starting…' }), bar = el('i'), skip = btn('Finish with the front view only', () => { stop.skip = true; }); skip.hidden = true;
    page.replaceChildren(note, el('div', { className: 'oval' }, v), el('div', { className: 'clock' }, bar), skip, btn('Cancel', back));
    try { const f = deep ? await F.scanTrueDepth() : await F.scan(v, (t, k) => { note.textContent = t; bar.style.width = k * 100 + '%'; skip.hidden = k < .3 || k === 1; }, stop); if (f && faceUi === ui) edit(f); }
    catch (e) { if (faceUi === ui) page.replaceChildren(el('h2', { textContent: 'The scan did not work' }), el('p', { textContent: e.message }), btn('Try again', intro, 'go big'), btn('Back', back)); }
  };
  const edit = async f => {
    const c = el('canvas', { className: 'bust' }), show = () => { ui.pv?.set(f); draw2(); }, chips = (o, k) => el('div', { className: 'chips' }, ...Object.entries(o).map(([v, t]) => el('button', { textContent: t, ariaPressed: String((f.look[k] || 'none') === v), onclick: () => { f = { ...f, look: { ...f.look, [k]: v } }; show(); } }))), box = el('div', { className: 'side' });
    const draw2 = () => box.replaceChildren(el('b', { textContent: 'Hair and headwear' }), chips(HAIR, 'hair'), el('div', { className: 'chips' }, ...DOTS.hairColor.map(h => el('button', { className: 'dot', ariaLabel: `Hair colour ${h}`, ariaPressed: String(f.look.hairColor === h), css: { '--k': h }, onclick: () => { f = { ...f, look: { ...f.look, hairColor: h } }; show(); } }))), el('b', { textContent: 'Outfit' }), chips(WEAR, 'wear'), el('b', { textContent: 'Eyewear' }), chips(EXTRA, 'extra'), ...(f.cast ? [el('b', { textContent: 'Skin' }), el('div', { className: 'chips' }, ...TONES.map(t => el('button', { className: 'dot', ariaLabel: `Skin tone ${t}`, ariaPressed: String(f.cast.tone === t), css: { '--k': TONE[t] }, onclick: () => recast({ tone: t }) }))), el('b', { textContent: 'Face' }), el('div', { className: 'chips' }, ...SHAPES.map(t => el('button', { textContent: SHAPE[t], ariaPressed: String(f.cast.shape === t), onclick: () => recast({ shape: t }) })))] : []));
    const recast = async c => { f = await castFace({ ...f.look, extra: f.look.extra || 'none', ...f.cast, ...c }); show(); };
    const ok = btn('Put it on my piece', async () => { ok.disabled = true; const why = await post(f); if (why) { toast(why); ok.disabled = false; return; } store.set('dr-face-' + seat, f); store.set('dr-pic-' + seat, ui.pv?.shot() || null); toast('Look at the big screen!'); back(); }, 'go big');
    page.replaceChildren(el('h2', { textContent: f.cast ? 'Make them yours' : 'That is you!' }), c, box, ok, btn(f.cast ? 'Start over' : 'Scan again', () => { ui.pv?.close(); ui.pv = null; intro(); }), btn('Back', back)); draw2(); page.scrollTop = 0;
    try { ui.pv?.close(); ui.pv = await F.preview(c, lobby.seats[me()].color); if (faceUi !== ui) return ui.pv.close(); ui.pv.set(f); } catch { c.replaceWith(el('p', { textContent: 'The preview is not available on this phone, but the big screen can still show it.' })); }
  };
  intro();
}
async function post(face) { try { const r = await fetch(`/api/rooms/${code}/face`, { method: 'POST', body: JSON.stringify({ token, face }) }), j = await r.json(); return r.ok ? '' : j.error; } catch { return 'The face could not be sent. Check your connection'; } }
function closeFaceUi() { if (!faceUi) return; faceUi.stop.now = true; faceUi.pv?.close(); faceUi = null; }

// ---------- trading: the two phones have to meet
function lines(x) { return [...x.deeds.map(i => el('div', { className: 'pick', css: { '--k': color(i), 'grid-template-columns': '1fr auto' } }, el('span', { textContent: board.spaces[i].name }), el('span', { textContent: state.deeds[i]?.mortgaged ? 'Mortgaged' : '' }))), x.cash ? el('p', { className: 'lead', textContent: cash(x.cash) }) : null, x.passes ? el('p', { textContent: `A way out of ${board.spaces[10].name}` }) : null, !x.deeds.length && !x.cash && !x.passes ? el('p', { textContent: 'Nothing' }) : null]; }
const sideBox = (t, x) => el('div', { className: 'side' }, el('b', { textContent: t }), ...lines(x));
function drawTrade() {
  const n = me(); if (mine().out) return page.replaceChildren(waitFor('You are out', 'No more deals for you.'));
  if (state.auction) return page.replaceChildren(waitFor('Auction first', 'Trading opens again when it ends.'));
  if (scanning) return;
  if (offer) {
    const to = state.players[offer.offer.to];
    if (offer.met) return page.replaceChildren(waitFor(`${to.name} has your offer`, 'Waiting for their answer.'), btn('Withdraw', cancel));
    const q = qrcode(0, 'M'); q.addData(`DEED:${offer.secret}`); q.make(); const box = el('div', { className: 'qr' }); box.innerHTML = q.createSvgTag({ scalable: true, margin: 0 });
    return page.replaceChildren(el('h2', { textContent: `Go to ${to.name}` }), el('p', { textContent: `${to.name} opens Trade, taps "Receive a deal" and scans this. It changes every few seconds.` }), box, el('p', { textContent: 'Or they type' }), el('p', { className: 'pin', textContent: offer.pin }), btn('Withdraw', cancel));
  }
  if (!draft) return page.replaceChildren(el('h2', { textContent: 'Make a deal' }), el('p', { textContent: 'You need both phones together to close it. The computer answers straight away.' }), ...state.players.filter((p, i) => i !== n && !p.out).map(p => el('button', { className: 'player', css: { '--k': p.color }, onclick: () => { draft = { to: p.id, give: { deeds: [], cash: 0, passes: 0 }, get: { deeds: [], cash: 0, passes: 0 } }; drawTrade(); } }, el('img', { src: img(p.piece), alt: '' }), el('span', { textContent: `Trade with ${p.name}`, css: { 'text-align': 'left' } }), el('span'))), btn('Receive a deal', receive, 'go big'));
  const side = (t, x, p) => el('div', { className: 'side' }, el('b', { textContent: t }), ...Object.keys(state.deeds).map(Number).filter(i => state.deeds[i].owner === p.id).map(i => { const ok = tradable(state, board, i, p.id); return el('label', { className: 'pick', css: { '--k': color(i) } }, el('input', { type: 'checkbox', checked: x.deeds.includes(i), disabled: !ok, onchange: e => { x.deeds = x.deeds.filter(d => d !== i); if (e.target.checked) x.deeds.push(i); } }), el('span', { textContent: board.spaces[i].name }), el('span', { textContent: ok ? (state.deeds[i].mortgaged ? 'Mortgaged' : '') : 'Has buildings' })); }),
    el('label', {}, `Cash, up to ${cash(p.cash)}`, el('input', { className: 'field', type: 'number', inputMode: 'numeric', min: 0, max: p.cash, value: x.cash || '', placeholder: '0', oninput: e => { x.cash = Math.max(0, Math.floor(+e.target.value || 0)); } })), p.passes > 0 && el('label', { className: 'pick' }, el('input', { type: 'checkbox', checked: x.passes > 0, onchange: e => { x.passes = e.target.checked ? 1 : 0; } }), `Way out of ${board.spaces[10].name}`));
  const to = state.players[draft.to], sum = x => x.cash + x.passes * board.rules.brigFine + x.deeds.reduce((t, i) => t + board.spaces[i][state.deeds[i]?.mortgaged ? 'mortgage' : 'price'], 0), tally = el('p', { className: 'lead' }), count = () => { tally.textContent = `At list price you give ${cash(sum(draft.give))} and get ${cash(sum(draft.get))}.`; }; count(); page.onchange = page.oninput = () => { if (tab === 'trade' && draft) count(); };
  page.replaceChildren(el('h2', { textContent: `Deal with ${to.name}` }), side('You give', draft.give, mine()), side('You get', draft.get, to), tally, btn('Offer this deal', () => { const why = tradeProblem(state, board, { from: n, ...draft }); why ? toast(why) : send({ t: 'offer', ...draft }); }, 'go big'), btn('Start over', () => { draft = null; drawTrade(); }));
}
setInterval(() => { if (offer && !offer.met && up) send({ t: 'code' }); }, 14000);
function cancel() { send({ t: 'cancel' }); offer = null; draw(); }
function drawDeal() { const o = deal.offer, a = state.players[o.from], off = locked(); page.replaceChildren(el('h2', { textContent: `${a.name}'s deal` }), sideBox('You get', o.give), sideBox('You give', o.get), off && el('p', { textContent: 'You can accept when the big screen stops.' }) || '', el('div', { className: 'row' }, btn('No thanks', () => answer(false), 'big'), btn('Accept', () => answer(true), 'go big', off))); }
function answer(yes) { send({ t: 'answer', id: deal.id, yes }); deal = null; tab = 'turn'; draw(); }
async function receive() {
  const f = el('input', { className: 'field code', maxLength: 4, inputMode: 'numeric', autocomplete: 'off', ariaLabel: '4-digit deal code', oninput: () => { if (f.value.length === 4) { send({ t: 'scan', code: f.value }); f.value = ''; } } }), v = el('video', { playsInline: true, muted: true }), note = el('p', { textContent: 'Point the camera at their code.' });
  scanning = { live: true }; const mine = scanning; page.replaceChildren(el('h2', { textContent: 'Receive a deal' }), note, v, el('p', { textContent: 'Or type the 4 digits' }), f, btn('Back', () => { stopScan(); draw(); }));
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw 0; mine.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); if (!mine.live) return mine.stream.getTracks().forEach(t => t.stop());
    v.srcObject = mine.stream; await v.play(); let read;
    if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) { const d = new BarcodeDetector({ formats: ['qr_code'] }); read = async () => (await d.detect(v))[0]?.rawValue; }
    else { await new Promise((ok, no) => { if (window.jsQR) return ok(); const s = el('script', { src: '../js/vendor/jsqr.js', onload: ok, onerror: no }); document.head.append(s); }); const c = el('canvas'), g = c.getContext('2d', { willReadFrequently: true }); read = async () => { const k = 480 / Math.max(v.videoWidth, v.videoHeight, 1); c.width = v.videoWidth * k; c.height = v.videoHeight * k; if (!c.width) return; g.drawImage(v, 0, 0, c.width, c.height); return window.jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data; }; }
    let sent = ''; while (mine.live) { const t = await read().catch(() => ''); if (t?.startsWith('DEED:') && t !== sent) { sent = t; send({ t: 'scan', code: t.slice(5) }); } await new Promise(r => setTimeout(r, 180)); }
  } catch { if (mine.live) { v.remove(); note.textContent = 'The camera is not available, so type the digits from their phone.'; f.focus(); } }
}
function stopScan() { if (!scanning) return; scanning.live = false; scanning.stream?.getTracks().forEach(t => t.stop()); scanning = null; }
function go(t) { stopScan(); closeFaceUi(); aim = null; tab = t; draw(); }
$('tabs').onclick = e => { const t = e.target.closest('button')?.dataset.tab; if (t) go(t); };
async function keepAwake() { const on = async () => { try { if (!document.hidden) await navigator.wakeLock?.request('screen'); } catch { /* low battery */ } }; if (!keepAwake.on) { keepAwake.on = true; document.addEventListener('visibilitychange', on); } on(); }
addEventListener('hashchange', () => { const c = location.hash.slice(1).toUpperCase(); if (c !== code) { code = c; location.reload(); } });
enter();
