// Host screen. Sends actions to the rules engine and plays back the events it returns.
// Stage 2 replaces `send` with a WebSocket: the same events will arrive from the room.
import * as THREE from 'three';
import { act, botAction, checkBoard, deedMoves, isDeed, buildCost, liftCost, newGame, priceFor, rentFor, worth } from './engine.js';
import { CARDS, GOALS, flavour, lend, newsOf } from './extras.js';
import { botNext } from './bots.js';
import { CAST, castFace } from './cast.js';
import { faceProblem } from './facemath.js';
import { makeRider } from './head.js';
import { detail, skyLight } from './surface.js';
import { makePoles } from './modern.js';
import { alongOf, at, clock, cyl, ease, group, mat, mesh, sideOf, tick, tween, wait, yaw } from './kit.js';
import { SETS, makePiece, mount as seatRider, pose } from './pieces.js';
import { fromByahe, isByahe } from './byahe.js';
import { connect, store } from './net.js';
import qrcode from './vendor/qrcode.js';
import { DECK_Y, makeDie, planThrow, readDie } from './dice.js';
import { cardTexture, deedTexture, setAnisotropy, setPaintTheme } from './paint.js';
import { makeWorld } from './world.js';
import { makeDirector } from './director.js';
import { setSound, sfx, wake } from './sound.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLORS = ['#f0674e', '#f6bf26', '#4f93ea', '#a67be0', '#6fbf4b', '#f58cb4'];
const LABEL = { tugboat: 'Tugboat', lantern: 'Lantern', fox: 'Fox', teapot: 'Teapot', kite: 'Kite', cactus: 'Cactus', jeepney: 'Jeepney', tricycle: 'Tricycle', bangka: 'Bangka', salakot: 'Salakot', mango: 'Mango', parol: 'Parol', ejeep: 'E-jeepney', habal: 'Habal-habal', kalabaw: 'Kalabaw', tarsier: 'Tarsier', halohalo: 'Halo-halo', agila: 'Agila', airplane: 'Plane', balloon: 'Balloon', suitcase: 'Suitcase', camera: 'Camera', globe: 'Globe', taxicab: 'Taxi', rocketship: 'Rocket', ufo: 'UFO', rover: 'Rover', satellite: 'Satellite', robot: 'Robot', comet: 'Comet' };

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .98;
setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
const camera = new THREE.PerspectiveCamera(38, 1, .1, 600);
const director = makeDirector(camera, renderer.domElement, reduced);

let graphics = store.get('dr-graphics') || 'auto'; const softGpu = (() => { const g = renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|software/i.test(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''); })();
const setGraphics = v => { graphics = v; store.set('dr-graphics', v === 'auto' ? null : v); detail.value = v === 'light' || (v === 'auto' && softGpu) ? 0 : 1; }; setGraphics(graphics);
let air = null, studio = null; const studioLight = () => (studio ||= skyLight(renderer, { top: '#a9c8e8', low: '#ffffff', sun: '#fff3dc', ground: '#b9a98c' }));
let scene, world, board, state, pieces = [], dice = [], held = null, busy = false, auto = false, inspecting = null, thumbs = {}, net = null, lobby = null, myBoard = null, queue = [], pumping = false, hammerAt = 0, faces = {}, avatars = {}, bubbles = [], race = null, statue = null, cast = [], bots = [], driving = false, game = 0, pace = 1, turnEnds = 0, ratio = Math.min(devicePixelRatio, 1.75);

// ---------- scene
function mount(b) {
  scene?.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); for (const m of [o.material].flat()) m?.map?.dispose(); }); // free the last level
  board = b; const pin = b.theme === 'pinas'; document.body.dataset.theme = b.theme || ''; setPaintTheme(pin); scene = new THREE.Scene(); scene.add(camera); pieces = []; held = null; race = statue = null; bubbles = [];
  world = makeWorld(scene, board); air?.dispose(); scene.environment = air = skyLight(renderer, world.air);
  dice = [makeDie('#f7fbf8', '#12363f'), makeDie('#e8472c', '#f7fbf8')];
  dice.forEach((d, k) => { d.position.set(k ? 1 : -1, DECK_Y + .5, .3 * k); d.rotation.y = k + .4; scene.add(d); });
}
function resize() {
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); view();
}
function view() { // keep the island clear of the setup panel
  const panel = !$('setup').hidden || !$('lobby').hidden, side = panel && innerWidth > 760, low = panel && innerWidth <= 760;
  if (!$('recap').hidden && innerWidth > 900) camera.setViewOffset(innerWidth, innerHeight, 230, 0, innerWidth, innerHeight); // winner on the left, table on the right
  else if (side) camera.setViewOffset(innerWidth, innerHeight, -205, $('setup').hidden ? 0 : 70, innerWidth, innerHeight);
  else if (low) camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .3, innerWidth, innerHeight);
  else camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .085, innerWidth, innerHeight); // room for the control bar
}
addEventListener('resize', resize);

let last = 0, slow = 0, seen = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(.1, raw); last = now;
  tick(dt); world.tick(dt); director.tick(dt); lively(dt); poseHeld(); renderer.render(scene, camera);
  if (raw < 2) { slow += raw; if (++seen === 90 || slow > 6) { if (slow / seen > .034) { if (ratio > .7) { ratio *= .8; resize(); } else if (detail.value && graphics === 'auto') detail.value = 0; } slow = seen = 0; } } // steady the frame rate on weak TVs
}

// ---------- faces: riders turn to the camera like bobbleheads
const V = new THREE.Vector3(), spinTo = (o, want, k) => { let d = (want - o.rotation.y) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; o.rotation.y += d * k; };
function lively(dt) {
  for (const m of pieces) { const r = m.userData.rider; if (!r) continue; m.getWorldPosition(V); spinTo(r, Math.atan2(camera.position.x - V.x, camera.position.z - V.z) - m.rotation.y, Math.min(1, dt * 5)); r.userData.head.rotation.z = Math.sin(clock.t * 2.2 + m.id) * .06; r.userData.head.rotation.x = .08 + Math.sin(clock.t * 1.7 + m.id) * .04; }
  for (const b of bubbles) { b.t += dt; b.s.position.copy(b.m.position).add(V.set(0, 2.5 + Math.min(1, b.t * 4) * .35, 0)); b.s.material.opacity = Math.min(1, (3 - b.t) * 2); const k = Math.min(1, b.t * 6); b.s.scale.set(2.5 * k, .82 * k, 1); if (b.t > 3) { b.s.removeFromParent(); b.s.material.map.dispose(); b.s.material.dispose(); } }
  bubbles = bubbles.filter(b => b.t <= 3);
  if (race) race.who.forEach(w => { if (!w) return; w.y += (w.to - w.y) * Math.min(1, dt * 7); w.m.position.y = .22 + w.y; w.m.rotation.z = Math.sin(w.y * 9) * .1; });
  if (statue) statue.rotation.y += dt * .25;
}
function bubble(p, text) {
  if (!pieces[p]?.visible) return; for (const b of bubbles) if (b.m === pieces[p]) b.t = 9;
  const c = el('canvas', { width: 512, height: 168 }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.strokeStyle = '#2b2118'; g.lineWidth = 9; g.beginPath(); g.roundRect(8, 8, 496, 116, 44); g.fill(); g.stroke(); g.beginPath(); g.moveTo(226, 120); g.lineTo(256, 160); g.lineTo(290, 120); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillRect(224, 108, 70, 14);
  g.fillStyle = '#2b2118'; g.font = '800 62px Barlow, Gabarito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 69, 450);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false, fog: false })); s.renderOrder = 9; s.scale.setScalar(.01); scene.add(s); bubbles.push({ s, m: pieces[p], t: 0 }); sfx.hop(4);
}
const scanOf = p => net && faces[lobby?.seats[p]?.id], faceOf = p => scanOf(p) || cast[p];
async function dressPlayers() { // put every scanned face on its piece and in the player list
  if (!state) return; for (const p of state.players) { const f = scanOf(p.id), id = lobby?.seats[p.id]?.id, w = faceOf(p.id); if (pieces[p.id].userData.worn !== w) { pieces[p.id].userData.worn = w; seatRider(pieces[p.id], w ? makeRider(w, p.color) : null); } if (f && avatars[id]?.f !== f) avatars[id] = { f, src: await snap(f, p.color) }; if (!state) return; }
  if (shown.length) drawPlayers();
}
async function snap(f, color) {
  const r = makeRider(f, color), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(21, 1.15, .1, 20), L = new THREE.DirectionalLight('#fff', 2.6); await r.userData.ready; L.position.set(-2, 4, 5); r.rotation.y = .25; s.add(r, L, new THREE.HemisphereLight('#fff', '#c9b9a5', 1.2)); s.environment = studioLight(); s.environmentIntensity = .6; c.position.set(0, 1.35, 4.2); c.lookAt(0, 1.22, 0);
  renderer.setPixelRatio(1); renderer.setSize(230, 200, false); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, c); const cv = el('canvas', { width: 230, height: 200 }); cv.getContext('2d').drawImage(renderer.domElement, 0, 0); resize(); return cv.toDataURL();
}
const picture = p => (scanOf(p.id) && avatars[lobby.seats[p.id].id]?.src) || thumbs[p.piece];

/** Small portraits of the real models for the player list. */
function portraits() {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(17, 1.15, .1, 20), L = new THREE.DirectionalLight('#fff', 3); L.position.set(3, 5, 4);
  s.add(L, new THREE.HemisphereLight('#fff', '#b9c9c4', 1.1)); s.environment = studioLight(); s.environmentIntensity = .7; c.position.set(2.7, 1.9, 3.5); c.lookAt(0, .66, 0);
  renderer.setPixelRatio(1); renderer.setSize(230, 200, false); renderer.setClearColor(0, 0);
  const cv = el('canvas', { width: 230, height: 200 }), g = cv.getContext('2d');
  [...new Set(Object.values(SETS).flat())].forEach((k, i) => {
    const p = makePiece(k, COLORS[i % 6]); p.rotation.y = -.35; if (['kite', 'parol', 'bangka', 'habal', 'tarsier', 'agila', 'halohalo'].includes(k)) p.scale.setScalar(.84); s.add(p);
    renderer.render(s, c);
    g.clearRect(0, 0, 230, 200); g.drawImage(renderer.domElement, 0, 0); thumbs[k] = cv.toDataURL(); s.remove(p);
  });
}

// ---------- pieces on spaces
const spot = (i, n = 0, of = 1) => at(sideOf(i), alongOf(i) + (of > 1 ? (n % 2 ? .46 : -.46) : 0), .17, 10.5 + (of > 1 ? (Math.floor(n / 2) - (Math.ceil(of / 2) - 1) / 2) * .92 : .1));
function settle(i, quick) {
  const here = state.players.filter(p => !p.out && pieces[p.id].userData.space === i);
  return Promise.all(here.map((p, n) => {
    const m = pieces[p.id], a = m.position.clone(), b = spot(i, n, here.length);
    if (quick) { m.position.copy(b); m.rotation.y = yaw(i); return; }
    return tween(.3, t => m.position.lerpVectors(a, b, t));
  }));
}
const turnTo = (m, y, t0, t) => { let d = (y - t0) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; m.rotation.y = t0 + d * t; };
async function walk(e) {
  const m = pieces[e.p], back = (e.path[0] - e.from + 40) % 40 > 20, long = Math.max(.4, Math.min(1, 9 / e.path.length)); let k = 0;
  director.follow(m, e.from); m.userData.space = -1; settle(e.from);
  await wait(.35);
  for (const i of e.path) {
    const a = m.position.clone(), b = spot(i), r0 = m.rotation.y; if (i % 10 === 0 || k === 0) director.follow(m, i);
    await tween(.42 * long, (_, t) => { const q = ease.io(t); m.position.lerpVectors(a, b, q); m.position.y = b.y + pose(m, t); turnTo(m, yaw(i) + (back ? Math.PI : 0), r0, q); }, ease.lin);
    sfx.hop(k++);
  }
  pose(m, 0); m.rotation.y = yaw(m.userData.space = e.path.at(-1)); await settle(m.userData.space);
}
async function fly(p, i) {
  const m = pieces[p], a = m.position.clone(), b = spot(i), r0 = m.rotation.y; m.userData.space = i; director.follow(m, i);
  await tween(1.7, (_, t) => { const q = ease.io(t); m.position.lerpVectors(a, b, q); m.position.y = b.y + Math.sin(q * Math.PI) * 5; m.rotation.y = r0 + (yaw(i) + Math.PI * 4 - r0) * q; }, ease.lin);
  m.rotation.y = yaw(i); await settle(i);
}
function cage(p, on, quick) {
  const m = pieces[p]; if (!on) { if (m.userData.cage) { m.remove(m.userData.cage); m.userData.cage = null; } return; }
  if (m.userData.cage) return;
  const c = group(...[...Array(9)].map((_, k) => mesh(cyl(.026, .026, 1.5, 8), '#5d6d72', [Math.cos(k * .698) * .46, .85, Math.sin(k * .698) * .46])), mesh(cyl(.5, .5, .06, 28), '#5d6d72', [0, 1.62, 0]));
  m.add(c); m.userData.cage = c; if (!quick) { sfx.build(); return tween(.5, t => { c.position.y = (1 - t) * 4; }, t => t * t); }
}

// ---------- cards held up to the camera
function hold(texture, w, h, from) {
  drop();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, toneMapped: false, depthTest: false, fog: false }));
  m.renderOrder = 10; camera.add(m); const me = held = { m, w, h, from, t: 0 };
  tween(.75, t => { me.t = t; }, ease.out); sfx.card(); poseHeld();
}
function poseHeld() {
  if (!held) return; const { m, w, h, from, t } = held, D = 6, H = 2 * D * Math.tan(camera.fov * Math.PI / 360), W = H * camera.aspect, narrow = camera.aspect < 1.1;
  const s = Math.min(H * (narrow ? .4 : .6) / h, W * (narrow ? .78 : .44) / w);
  const to = new THREE.Vector3(narrow ? 0 : W * .5 - w * s * .5 - W * .05, narrow ? H * .025 : H * .035, -D), a = camera.worldToLocal(from.clone());
  m.position.lerpVectors(a, to, t); m.scale.setScalar(s * (.08 + .92 * t)); m.rotation.set(Math.sin(clock.t * .9) * .025, (1 - t) * 5 - (narrow ? 0 : .16) + Math.sin(clock.t * .7) * .04, 0);
}
function drop() { if (!held) return; held.m.removeFromParent(); held.m.material.map.dispose(); held.m.material.dispose(); held.m.geometry.dispose(); held = null; }
function showDeed(i) {
  const s = board.spaces[i], d = state.deeds[i], cur = board.currency.symbol;
  const note = !d ? `For sale: ${cash(s.price)}` : d.mortgaged ? `Mortgaged, no rent` : `${state.players[d.owner].name}'s, rent ${s.type === 'utility' ? cash(s.multiplier[0]) + ' × dice or more' : cash(rentFor(state, board, i))}`;
  hold(deedTexture(s, board.groups.find(g => g.id === s.group), cur, note), 2.4, 3.22, spot(i));
}

// ---------- money and fireworks
const coinGeo = cyl(.17, .17, .05, 20); coinGeo.userData.keep = true;
const purse = p => (p === null ? new THREE.Vector3(0, 1, 0) : pieces[p].position.clone().add(new THREE.Vector3(0, .9, 0)));
async function coins(from, to, amount) {
  const a = purse(from), b = purse(to), n = Math.max(4, Math.min(14, Math.round(amount / board.currency.startingCash * 72)));
  await Promise.all([...Array(n)].map(async (_, k) => {
    await wait(.01 + k * .055); const m = mesh(coinGeo, mat('#f3b91f', { metalness: .35, roughness: .3, emissive: '#7a4a00', emissiveIntensity: .35 })), o = new THREE.Vector3((Math.random() - .5) * .7, 0, (Math.random() - .5) * .7), spin = 6 + Math.random() * 6; scene.add(m);
    await tween(.8, t => { m.position.lerpVectors(a, b, t).addScaledVector(o, Math.sin(t * Math.PI)); m.position.y += Math.sin(t * Math.PI) * (1.6 + a.distanceTo(b) * .14); m.rotation.set(t * spin, 0, t * spin * .7); });
    m.removeFromParent(); if (k % 3 === 0) sfx.coin();
  }));
}
async function burst(p, color) {
  const n = 90, g = new THREE.BufferGeometry(), v = [...Array(n)].map(() => new THREE.Vector3().randomDirection().multiplyScalar(1.4 + Math.random() * 1.6)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const m = new THREE.PointsMaterial({ color, size: .34, transparent: true, depthWrite: false }), o = new THREE.Points(g, m); o.position.copy(p); o.frustumCulled = false; scene.add(o);
  const y0 = p.y; await tween(.55, t => { o.position.y = y0 + 3 * t; }, ease.out);
  await tween(1.3, t => { v.forEach((q, i) => g.attributes.position.setXYZ(i, q.x * t, q.y * t - t * t * 1.2, q.z * t)); g.attributes.position.needsUpdate = true; m.opacity = 1 - t ** 3; }, ease.out);
  o.removeFromParent(); g.dispose(); m.dispose();
}

// ---------- event playback
const say = t => { $('say').textContent = t; };
const nm = p => shown[p].name, cash = n => board.currency.symbol + n.toLocaleString('en');
let shown = []; // what the player list currently displays; it catches up as events play
const WHY = { start: e => `${nm(e.to)} reaches ${board.spaces[0].name} and collects ${cash(e.amount)}`, rent: e => `${nm(e.from)} pays ${nm(e.to)} ${cash(e.amount)} rent`, tax: e => `${nm(e.from)} pays ${cash(e.amount)} in dues`, fine: e => `${nm(e.from)} pays a ${cash(e.amount)} fine`, buy: e => `${nm(e.from)} pays ${cash(e.amount)}`,
  remit: e => `${nm(e.to)} receives ${cash(e.amount)} from family abroad`, goal: e => `${nm(e.to)} earns ${cash(e.amount)}`, mini: e => `${nm(e.to)} wins ${cash(e.amount)}`,
  bid: e => `${nm(e.from)} pays ${cash(e.amount)}`, pot: e => `${nm(e.to)} takes the ${board.spaces[20].name} pot: ${cash(e.amount)}`,
  card: e => (e.from === null ? `${nm(e.to)} receives ${cash(e.amount)}` : e.to === null ? `${nm(e.from)} pays ${cash(e.amount)}` : `${nm(e.from)} pays ${nm(e.to)} ${cash(e.amount)}`) };
const bump = (p, d) => { if (p === null || !d) return; shown[p].cash += d; shown[p].delta = d; drawPlayers(); };
const lotAt = i => at(sideOf(i), alongOf(i), .1, 13.4);
const PLAY = {
  async dice(e) {
    drop(); const side = sideOf(shown[e.p].pos); say(`${nm(e.p)} rolls`); director.dice(side); await wait(.5);
    const th = planThrow(side, dice, [e.a, e.b]); let h = 0;
    await tween(th.sec, (_, t) => { th.seek(t * th.sec); while (h < th.hits.length && th.hits[h][0] <= t * th.sec) sfx.clack(th.hits[h++][1]); }, ease.lin);
    if (readDie(dice[0]) !== e.a || readDie(dice[1]) !== e.b) console.error('Dice mismatch', e);
    say(`${nm(e.p)} rolls ${e.a + e.b}${e.a === e.b ? ', a double' : ''}`); director.result(th.rest, side); await wait(1.15);
  },
  async move(e) { await walk(e); shown[e.p].pos = e.path.at(-1); },
  async land(e) { const s = board.spaces[e.i]; say(`${nm(e.p)} lands on ${s.name}`); director.space(spot(e.i), sideOf(e.i)); await wait(.9); },
  async offer(e) { showDeed(e.i); say(`${board.spaces[e.i].name} is for sale at ${cash(board.spaces[e.i].price)}`); await wait(.8); },
  async owe(e) { say(`${nm(e.p)} owes ${cash(e.amount)}${e.to === null ? '' : ` to ${nm(e.to)}`} and is short of cash`); sfx.bad(); await wait(1.5); },
  async drew(e) { say(`${nm(e.p)} gets a new card`); sfx.card(); await wait(.9); },
  async interest(e) { say(`${nm(e.p)}'s loan grows to ${cash(e.owed)}`); sfx.bad(); await wait(1.3); },
  async loan(e) { say(`${nm(e.p)} borrows ${cash(e.amount)} on 5-6 and owes ${cash(e.owed)}`); bump(e.p, e.amount); await coins(null, e.p, e.amount); await wait(.6); },
  async repay(e) { say(`${nm(e.p)} pays off the loan`); bump(e.p, -e.amount); await coins(e.p, null, e.amount); await wait(.5); },
  async norent(e) { const w = CARDS[flavour(board)]; say({ storm: `${w.storm[0]}: no rent today`, blackout: `${w.blackout[0]} at ${board.spaces[e.i].name}: no rent`, news: `${newsOf(state, board)?.title || 'Today'}: no rent here`, free: `${w.free[0]}! ${nm(e.p)} stays for free` }[e.why]); sfx.coin(); await wait(1.7); },
  async doubled(e) { say(`${CARDS[flavour(board)].collect[0]}! ${nm(e.p)} collects double`); sfx.set(); await wait(1.2); },
  async news(e) { const n = newsOf({ news: e.n }, board); drawNews(n); await world.setSky(n?.sky || ''); if (n) { sfx.set(); say(`${n.title}. ${n.text}`); await wait(2.8); } },
  async play(e) { const c = CARDS[flavour(board)][e.card]; hold(cardTexture(`${nm(e.p)} plays`, `${c[0]}! ${c[1]}`, board.theme === 'space' ? 'signal' : board.theme === 'world' ? 'postcard' : 'chance'), 4.1, 2.67, pieces[e.p].position); say(`${nm(e.p)} plays ${c[0]}${e.card === 'blackout' ? ` on ${board.spaces[e.i].name}` : ''}`); if (e.card === 'storm') world.setSky('rain'); await wait(2.6); drop(); },
  async swap(e) { say(`${nm(e.a)} and ${nm(e.b)} swap places`); const A = shown[e.a].pos, B = shown[e.b].pos; await Promise.all([fly(e.a, B), fly(e.b, A)]); shown[e.a].pos = B; shown[e.b].pos = A; await settle(A); await wait(.4); },
  async goal(e) { say(`${nm(e.p)} reaches a secret goal: ${GOALS[e.goal].text.toLowerCase()}`); director.space(pieces[e.p].position.clone(), sideOf(shown[e.p].pos)); sfx.set(); burst(pieces[e.p].position.clone(), '#f8c630'); await wait(1.9); },
  async mini(e) {
    drop(); const live = state.players.filter(p => !p.out), poles = makePoles(live.length), side = director.side; poles.position.y = .22; poles.rotation.y = side * Math.PI / 2; dice.forEach(d => { d.visible = false; }); scene.add(poles); race = { poles, who: state.players.map(() => null) };
    live.forEach((p, k) => {
      const m = makePiece(p.piece, p.color), f = faceOf(p.id); if (f) seatRider(m, makeRider(f, p.color)); m.scale.setScalar(.62); if (m.userData.rider) { m.userData.rider.scale.setScalar(.95); m.userData.rider.rotation.y = Math.PI / 2; }
      m.position.set(poles.userData.x(k), .22, .36); m.rotation.y = -Math.PI / 2; const h = group(m); h.rotation.y = poles.rotation.y; scene.add(h); race.who[p.id] = { m, h, y: 0, to: 0 };
    });
    director.poles(side); say(`Palosebo! Tap your phone fast. First up the greased pole wins ${cash(e.prize)}`); sfx.set(); poles.scale.y = .01; await tween(1, v => { poles.scale.y = Math.max(.01, v); }, ease.back); await wait(1.4);
  },
  async miniResult(e) {
    const top = Math.max(1, ...e.scores); if (race) { race.who.forEach((w, k) => { if (w) w.to = e.p === null ? 0 : e.scores[k] / top * (race.poles.userData.H - .55); }); await wait(1); }
    say(e.p === null ? 'Nobody climbed, so the prize stays up there' : `${nm(e.p)} reaches the top with ${e.scores[e.p]} taps`); if (e.p !== null) { sfx.set(); burst(new THREE.Vector3(0, 3, 0), '#fcd116'); burst(new THREE.Vector3(1, 2, 1), '#ce1126'); } await wait(2.2); clearRace();
  },
  async auction(e) { showDeed(e.i); director.space(spot(e.i), sideOf(e.i)); say(`Auction! ${board.spaces[e.i].name} goes to the highest bid`); sfx.set(); await wait(.6); },
  async bid(e) { say(`${nm(e.p)} bids ${cash(e.amount)}`); sfx.coin(); },
  async drop(e) { say(`${nm(e.p)} drops out`); },
  async sold(e) { say(`Sold to ${nm(e.p)} for ${cash(e.amount)}`); sfx.build(); await wait(1); },
  async unsold(e) { drop(); say(`No bids. ${board.spaces[e.i].name} stays for sale`); await wait(1); },
  async trade(e) {
    drop(); director.board(); say(`${nm(e.from)} and ${nm(e.to)} shake on a deal`); sfx.set(); await wait(1);
    for (const [x, f, t] of [[e.give, e.from, e.to], [e.get, e.to, e.from]]) {
      if (x.cash) { say(`${nm(f)} hands over ${cash(x.cash)}`); bump(f, -x.cash); await coins(f, t, x.cash); bump(t, x.cash); }
      for (const i of x.deeds) { director.space(lotAt(i), sideOf(i), 1.1); say(`${board.spaces[i].name} now belongs to ${nm(t)}`); sfx.build(); await wait(.35); await world.own(i, shown[t].color); await wait(.6); }
      if (x.passes) { say(`${nm(f)} hands over a way out of ${board.spaces[10].name}`); await wait(1); }
    }
  },
  async tooDear(e) { say(`${nm(e.p)} cannot afford ${board.spaces[e.i].name}`); await wait(1.2); },
  async pay(e) { say(WHY[e.why](e)); sfx.pay(); bump(e.from, -e.amount); await coins(e.from, e.to, e.amount); bump(e.to, e.amount); await wait(.45); },
  async own(e) { drop(); sfx.build(); say(`${nm(e.p)} owns ${board.spaces[e.i].name}`); await world.own(e.i, shown[e.p].color); await wait(.7); },
  async passed(e) { drop(); say(`${nm(e.p)} leaves ${board.spaces[e.i].name} for sale`); await wait(.6); },
  async set(e) { const mid = e.deeds[e.deeds.length >> 1], g = board.groups.find(x => x.id === e.group); say(`${nm(e.p)} owns all of ${g.name} and can build there`); director.district(lotAt(mid), sideOf(mid)); await wait(.9); sfx.set(); await Promise.all(e.deeds.map(async (i, k) => { await wait(.01 + k * .3); await burst(lotAt(i), g.color); })); },
  async build(e) { const up = e.amount > 0, s = board.spaces[e.i]; drop(); director.space(lotAt(e.i), sideOf(e.i), 1.05); await wait(.6); say(up ? `${nm(e.p)} builds ${e.level === 5 ? 'a landmark' : 'a house'} on ${s.name}` : `${nm(e.p)} sells a building on ${s.name}`); bump(e.p, -e.amount); up ? sfx.build() : sfx.pay(); await world.level(e.i, e.level); if (e.level === 5 && up) { sfx.set(); burst(lotAt(e.i), '#f8c630'); } await wait(1); },
  async mortgage(e) { drop(); world.mortgage(e.i, true); say(`${nm(e.p)} mortgages ${board.spaces[e.i].name} for ${cash(e.amount)}`); bump(e.p, e.amount); sfx.pay(); await wait(1); },
  async lift(e) { drop(); world.mortgage(e.i, false); say(`${nm(e.p)} lifts the mortgage on ${board.spaces[e.i].name}`); bump(e.p, -e.amount); sfx.coin(); await wait(1); },
  async card(e) { sfx.card(); hold(cardTexture(board.spaces[e.i].name, e.text, e.deck), 4.1, 2.67, spot(e.i)); say(`${nm(e.p)}: ${e.text}`); await wait(3.4); drop(); },
  async brig(e) { sfx.bad(); say(`${nm(e.p)} is taken to The Brig`.replace('The Brig', board.spaces[10].name)); await fly(e.p, 10); shown[e.p].pos = 10; director.space(spot(10), 1); await cage(e.p, true); await wait(1); },
  async stuck(e) { say(`No double. ${nm(e.p)} stays put`); director.space(spot(10), 1); await wait(1.4); },
  async free(e) { cage(e.p, false); say(`${nm(e.p)} is free`); sfx.coin(); await wait(.8); },
  async pass(e) { say(`${nm(e.p)} keeps a way out of ${board.spaces[10].name}`); await wait(1.2); },
  async bankrupt(e) {
    const m = pieces[e.p]; drop(); sfx.bad(); say(`${nm(e.p)} is bankrupt${e.to === null ? '. Every deed goes back on sale' : `. ${nm(e.to)} takes every deed`}`);
    director.space(m.position.clone(), sideOf(shown[e.p].pos)); await wait(1); const y = m.position.y; await tween(1.6, t => { m.position.y = y - 2.2 * t; m.rotation.z = t * .9; }); m.visible = false; m.userData.space = -1;
    if (e.to !== null) bump(e.to, e.amount); shown[e.p].cash = 0; shown[e.p].out = true; drawPlayers();
    for (const i of e.deeds) { if (e.to === null) { world.level(i, 0, true); world.mortgage(i, false); } world.own(i, e.to === null ? null : shown[e.to].color, true); } await wait(.8);
  },
  async turn(e) { drop(); shown.forEach(p => { p.now = p.id === e.p; p.delta = 0; }); drawPlayers(); say(`${nm(e.p)}'s turn`); director.board(sideOf(shown[e.p].pos)); world.toHour(e.round); await wait(1); },
  async win(e) {
    say(e.why === 'time' ? `Time is up. ${nm(e.p)} is the richest and wins` : `${nm(e.p)} wins the game`); drop(); drawNews(null); world.setSky('fiesta'); dice.forEach(d => { d.visible = false; });
    const w = state.players[e.p], f = faceOf(e.p); statue = f ? makeRider(f, w.color, 'cheer') : makePiece(w.piece, w.color); statue.scale.setScalar(f ? 1.35 : 2.8); statue.position.y = .7; scene.add(statue, mesh(cyl(1.5, 1.8, .5, 40), mat('#f3b91f', { metalness: .4, roughness: .3 }), [0, .45, 0])); director.winner(); drawRecap(); sfx.set(); for (let k = 0; k < 9; k++) { burst(at(k % 4, (k * 5) % 18 - 9, 0, 13), COLORS[k % 6]); await wait(.35); } },
};

async function send(action) {
  if (net) { const s = lobby.seats[action.p ?? state.turn]; if (!busy && s && !s.on) net.send({ t: 'act', seat: s.id, action }); return; }
  if (busy) return; let r;
  try { r = act(state, board, action); } catch (err) { say(err.message); return; }
  const mine = game; busy = true; inspecting = null; drop(); state = r.state; if (state.phase === 'over') store.set('dr-solo', null); drawActs();
  try { for (const e of r.events) { await PLAY[e.type]?.(e); if (mine !== game) return; } } catch (err) { if (mine !== game) return; console.error(err); }
  sync(); busy = false; clock.pace = pace;
  if (state.phase !== 'over' && state.phase !== 'buy' && state.turn === shown.find(p => p.now)?.id && ['roll', 'buy', 'pass'].includes(action.type) && state.phase === 'roll') director.board(sideOf(state.players[state.turn].pos));
  drawActs(); keep(); drive();
}
/** Without phones: play the computer's turns, and everybody's while auto-play is on. */
async function drive() {
  if (driving || net) return; driving = true;
  while (!net && state && state.phase !== 'over' && (auto || bots.includes(state.turn))) { if (busy) { await wait(.1); continue; } await wait(auto ? .2 : .6); if (!state || net) break; await send(auto ? botAction(state, board) : botNext(state, board, bots) || { type: 'end' }); }
  driving = false; if (state && !net) drawActs();
}
const keep = () => { if (!net) store.set('dr-solo', state.phase === 'over' ? null : { state, board, bots }); };
function skip() { if (busy) clock.pace = 16; }

/** Make every visible thing match the rules state exactly. */
function sync(quick) {
  shown = state.players.map(p => ({ ...p, now: p.id === state.turn && state.phase !== 'over', delta: quick ? 0 : shown[p.id]?.delta ?? 0 })); drawPlayers();
  for (const p of state.players) { pieces[p.id].visible = !p.out; cage(p.id, !!p.brig, true); if (quick) pieces[p.id].userData.space = p.out ? -1 : p.pos; }
  if (!quick) { if (state.phase !== 'over') world.setSky(skyNow()); return; }
  board.spaces.forEach((_, i) => { if (!p40(i)) return; const d = state.deeds[i]; world.own(i, d ? state.players[d.owner].color : null, true); world.level(i, d?.level ?? 0, true); world.mortgage(i, !!d?.mortgaged); settle(i, true); });
  [0, 10, 20, 30].forEach(i => settle(i, true)); for (let i = 0; i < 40; i++) settle(i, true);
  world.setHour(state.round);
}
const skyNow = () => newsOf(state, board)?.sky || (state.storm != null ? 'rain' : '');
const p40 = i => isDeed(board.spaces[i]);

// ---------- on-screen controls (the phones take these over in stage 2)
function drawPlayers() {
  const L = $('players'), cur = board.currency.symbol; while (L.children.length > shown.length) L.lastChild.remove();
  shown.forEach((p, k) => {
    let li = L.children[k]; if (!li) L.append(li = el('li', {}, el('img', { alt: '' }), el('b'), el('output')));
    const [img, b, out] = li.children, seat = net && lobby?.seats[p.id], src = picture(p), kind = p.out ? 'out' : p.now ? 'now' : ''; if (img.src !== src) img.src = src; if (li.className !== kind) li.className = kind; li.style.setProperty('--c', p.color);
    b.textContent = p.name + (seat ? (seat.bot || seat.auto ? ' (computer)' : seat.on ? '' : ' (offline)') : !net && bots.includes(p.id) ? ' (computer)' : '');
    const money = p.out ? 'Bankrupt' : cash(p.cash); if (out.textContent !== money) out.textContent = money;
    const chip = li.children[3], text = p.delta && !p.out ? (p.delta > 0 ? '+' : '−') + cur + Math.abs(p.delta).toLocaleString('en') : ''; if ((chip?.textContent || '') !== text) { chip?.remove(); if (text) li.append(el('i', { textContent: text, className: p.delta < 0 ? 'less' : '' })); }
  });
  $('roundNo').textContent = state.options.rounds ? `Round ${state.round} of ${state.options.rounds}` : `Round ${state.round}`;
}
function drawNews(n) { $('news').hidden = !n; if (n) { $('news').firstChild.textContent = n.title; $('news').lastChild.textContent = n.text; } }
function clearRace() { if (!race) return; race.poles.removeFromParent(); race.who.forEach(w => w?.h.removeFromParent()); race = null; dice.forEach(d => { d.visible = true; }); }
function drawRecap() {
  const rank = [...state.players].sort((a, b) => (a.out - b.out) || worth(state, board, b.id) - worth(state, board, a.id)), full = [state.players.map(() => board.currency.startingCash), ...state.hist], top = Math.max(1, ...full.flat()), low = Math.min(...full.flat()) * .94;
  $('recap').querySelector('ol').replaceChildren(...rank.map((p, k) => { const li = el('li', {}, el('span', { textContent: k + 1 }), el('img', { src: picture(p), alt: '' }), el('span', { textContent: p.name }), el('span', { textContent: p.out ? 'Bankrupt' : cash(worth(state, board, p.id)) })); li.style.setProperty('--c', p.color); return li; }));
  $('recap').querySelector('svg').replaceChildren(...state.players.map(p => { const l = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); l.setAttribute('points', full.map((r, i) => `${8 + i * 444 / Math.max(1, full.length - 1)},${160 - (r[p.id] - low) / Math.max(1, top - low) * 148}`).join(' ')); for (const [k, v] of [['fill', 'none'], ['stroke', p.color], ['stroke-width', 5], ['stroke-linejoin', 'round'], ['stroke-linecap', 'round']]) l.setAttribute(k, v); return l; })); $('recap').hidden = false; view();
}
/** Cards on a shared screen: everyone can see them, which is fine around one table. */
function cardButtons(b, me) {
  const W = CARDS[flavour(board)], go = a => send({ type: 'play', ...a }), pick = inspecting.card;
  if (!pick) return state.played ? [] : me.hand.map(c => b(W[c][0], () => { if (['ride', 'swap', 'blackout'].includes(c)) { inspecting = { card: c }; drawActs(); } else go({ card: c }); }));
  say(W[pick][1]); if (pick === 'ride') return [1, 2, 3, 4, 5, 6].map(n => b(String(n), () => go({ card: pick, n }))); if (pick === 'swap') return state.players.filter(p => p.id !== me.id && !p.out && !p.brig).map(p => b(p.name, () => go({ card: pick, t: p.id })));
  return Object.keys(state.deeds).map(Number).filter(i => state.deeds[i].owner !== me.id).map(i => b(board.spaces[i].name, () => go({ card: pick, i })));
}
function drawActs() {
  const A = $('acts'), b = (t, f, go) => el('button', { textContent: t, className: go ? 'go' : '', onclick: () => { wake(); f(); } }), out = [], me = state.players[state.turn];
  if (net) return drawNet(A, b, me);
  const autoBtn = b(auto ? 'Stop auto-play' : 'Auto-play', () => { auto = !auto; drawActs(); drive(); });
  if (state.phase === 'over') out.push(b('New game', () => { auto = false; openSetup(); }, 1));
  else if (busy || auto || bots.includes(state.turn)) { if (busy && !auto) out.push(b('Skip', skip)); out.push(autoBtn); }
  else if (inspecting === 'list') {
    say(`${me.name}'s deeds`); for (const i of Object.keys(state.deeds).map(Number).filter(i => state.deeds[i].owner === me.id)) out.push(b(board.spaces[i].name, () => inspect(i))); out.push(b('Back', close, 1));
  } else if (inspecting?.cards || inspecting?.card) {
    const l = lend(board); if (inspecting.cards) say(`${me.name}'s cards. Goal: ${me.goal ? GOALS[me.goal].text : 'all done'}`); out.push(...cardButtons(b, me)); if (inspecting.cards) out.push(me.loan ? b(`Repay ${cash(me.loan)}`, () => send({ type: 'repay' })) : b(`Borrow ${cash(l.get)}, owe ${cash(l.owe)}`, () => send({ type: 'borrow' }))); out.push(b('Back', close, 1));
  } else if (inspecting !== null) {
    const i = inspecting, s = board.spaces[i], g = board.groups.find(x => x.id === s.group), T = { build: () => `Build for ${cash(buildCost(state, board, i))}`, sell: () => `Sell a building for ${cash(g.buildCost / 2 | 0)}`, mortgage: () => `Mortgage for ${cash(s.mortgage)}`, lift: () => `Lift mortgage for ${cash(liftCost(board, i))}` };
    say(s.name); for (const m of deedMoves(state, board, i)) out.push(b(T[m](), () => send({ type: m, i }))); out.push(b('Back', close, 1));
  } else {
    if (state.phase === 'roll') {
      if (me.brig) { say(`${me.name} needs a double to get out`); if (me.passes || me.cash >= board.rules.brigFine) out.push(b(me.passes ? 'Use the favour' : `Pay ${cash(board.rules.brigFine)}`, () => send({ type: 'bail' }))); } else say(state.again ? `A double. ${me.name} rolls again` : `${me.name}, roll the dice`);
      out.push(b('Roll', () => send({ type: 'roll' }), 1));
    }
    if (state.phase === 'buy') { const s = board.spaces[me.pos], c = priceFor(state, board, me.pos, me.id), can = me.cash >= c; say(can ? `${s.name} is for sale at ${cash(c)}` : `${me.name} cannot afford ${s.name}`); out.push(b('Leave it', () => send({ type: 'pass' }), !can)); if (can) out.push(b(`Buy for ${cash(c)}`, () => send({ type: 'buy' }), 1)); }
    if (state.options.extras) out.unshift(b('My cards', () => { inspecting = { cards: 1 }; drawActs(); }));
    if (state.phase === 'manage') out.push(b('End turn', () => send({ type: 'end' }), 1));
    if (state.phase !== 'buy' && Object.values(state.deeds).some(d => d.owner === me.id)) out.unshift(b('My deeds', () => { inspecting = 'list'; drawActs(); }));
    out.unshift(autoBtn);
  }
  const typing = A.contains(document.activeElement) || document.activeElement === document.body; A.replaceChildren(...out); if (typing) A.querySelector('.go')?.focus({ preventScroll: true });
}
/** With phones the screen only narrates, and stands in for players whose phone is offline. */
function drawNet(A, b, me) {
  const out = [], here = lobby.seats[state.turn]?.on, act = a => () => send(a), pin = board.theme === 'pinas', s = board.spaces[me.pos];
  if (!busy && !pumping && state.debts?.length) { const d = state.debts[0], q = state.players[d.p], on = lobby.seats[d.p]?.on; say(lobby.seats[d.p]?.bot || lobby.seats[d.p]?.auto ? `${q.name} is raising ${cash(d.amount)}` : on ? `${q.name} has to find ${cash(d.amount)}: sell, mortgage, trade or borrow` : `${q.name} is offline and owes ${cash(d.amount)}`); if (!on && !lobby.seats[d.p]?.auto) out.push(b('Settle it for them', () => net.send({ t: 'act', seat: lobby.seats[d.p].id, action: { type: 'settle', auto: true } }), 1)); return A.replaceChildren(...out); }
  if (state.phase === 'over') out.push(b('Play again', () => net.send({ t: 'again' }), 1), b('Leave room', leave));
  else if (busy) out.push(b('Skip', skip));
  else if (lobby.seats[state.turn]?.bot || lobby.seats[state.turn]?.auto) say(`${me.name} is thinking…`);
  else if (!busy && !pumping && state.phase !== 'auction' && state.phase !== 'mini') {
    const T = { roll: me.brig ? `${me.name} needs a double to get out` : state.again ? `A double. ${me.name} rolls again` : `${pin ? `${me.name}, ikaw na!` : `${me.name}'s turn.`} Shake your phone to roll`, buy: `${me.name}, will you buy ${s.name}?`, manage: `${me.name} can trade, build or end the turn` };
    say(here ? T[state.phase] : `${me.name}'s phone is offline. Play for them here`);
    if (!here) { out.push(b('Let the computer play', () => net.send({ t: 'auto', seat: lobby.seats[state.turn].id }))); if (state.phase === 'roll') out.push(b('Roll', act({ type: 'roll' }), 1)); if (state.phase === 'buy') out.push(b('Pass', act({ type: 'pass' }))); if (state.phase === 'buy' && me.cash >= priceFor(state, board, me.pos, me.id)) out.push(b('Buy', act({ type: 'buy' }), 1)); if (state.phase === 'manage') out.push(b('End turn', act({ type: 'end' }), 1)); }
  }
  A.replaceChildren(...out);
}
setInterval(() => { const left = Math.ceil((turnEnds - Date.now()) / 1000); $('timer').hidden = !(net && state && turnEnds && left >= 0 && !busy); $('timer').textContent = left; }, 250);
setInterval(() => { if (net && state?.auction && !pumping) { const a = state.auction, s = Math.max(0, Math.ceil((hammerAt - Date.now()) / 1000)); say(`${board.spaces[a.i].name}: ${a.by === null ? 'no bids yet' : `${state.players[a.by].name} leads with ${cash(a.bid)}`}. ${s}s left`); } }, 500);
async function lobbyFaces(id) { const s = lobby?.seats.find(x => x.id === id), f = faces[id]; if (s && f && avatars[id]?.f !== f) avatars[id] = { f, src: await snap(f, s.color) }; if (!state) drawLobby(); }
async function pump() {
  if (pumping) return; pumping = true;
  while (queue.length) {
    const m = queue.shift(), mine = game, quick = m.events.every(e => ['bid', 'drop', 'auction'].includes(e.type)); if (!state) continue;
    if (!quick) { busy = true; drop(); inspecting = null; } state = m.state; hammerAt = Date.now() + m.auctionLeft; drawActs();
    try { for (const e of m.events) { await PLAY[e.type]?.(e); if (mine !== game) break; } } catch (err) { if (mine === game) console.error(err); }
    if (mine !== game) continue; if (!state) break; sync(); if (!quick) { busy = false; clock.pace = pace; net?.send({ t: 'done', seq: m.seq }); if (state.phase === 'roll') director.board(sideOf(state.players[state.turn].pos)); }
  }
  pumping = false; if (state) drawActs();
}
function onRoom(m) {
  if (m.lobby) lobby = m.lobby;
  if (m.t === 'welcome') { queue = []; if (m.board && JSON.stringify(m.board) !== JSON.stringify(board)) mount(m.board); accentFor(m.board); hammerAt = Date.now() + m.auctionLeft; if (m.state) { begin(m.state); if (m.state.auction) showDeed(m.state.auction.i); } else openLobby(); }
  if (m.t === 'started') begin(m.state);
  if (m.t === 'play') { queue.push(m); pump(); }
  if ('turnLeft' in m) turnEnds = m.turnLeft ? Date.now() + m.turnLeft : 0;
  if (m.t === 'skip') skip();
  if (m.t === 'say' && state) bubble(m.p, m.text);
  if (m.t === 'face') { if (m.face && !faceProblem(m.face)) faces[m.seat] = m.face; else { delete faces[m.seat]; delete avatars[m.seat]; } state ? dressPlayers() : lobbyFaces(m.seat); }
  if (m.t === 'climb' && race) race.who.forEach((w, k) => { if (w) w.to = Math.min(1, m.taps[k] / 84) * (race.poles.userData.H - .55); });
  if (m.t === 'idle' && m.race && state) { const go = Date.now() + m.race.startsIn, n = setInterval(() => { const s = Math.ceil((go - Date.now()) / 1000); if (!race || s < -7) return clearInterval(n); say(s > 0 ? `Climb in ${s}` : `Tap! ${8 + s} seconds left`); if (s > 0) sfx.hop(s); }, 1000); }
  if (m.t === 'reset') { state = null; queue = []; mount(board); openLobby(); }
  if (m.t === 'lobby') { if (state) { drawPlayers(); if (!busy) drawActs(); } else drawLobby(); }
  if (m.t === 'no') state ? say(m.msg) : $('lobbyNote').textContent = m.msg;
  if (m.t === 'down') state ? say('Connection lost. Reconnecting…') : $('lobbyNote').textContent = 'Connection lost. Reconnecting…';
  if (m.t === 'up' && !state) $('lobbyNote').textContent = '';
  if (m.t === 'gone') { leave(); $('problem').textContent = 'That room has closed.'; }
}
function join(room) { net?.close(); store.set('dr-room', room); net = connect(room.code, () => ({ t: 'host', token: room.token }), onRoom); net.room = room; }
function leave() { net?.close(); net = null; lobby = null; queue = []; store.set('dr-room', null); $('resume').hidden = true; openSetup(); }
function openLobby() {
  $('setup').hidden = $('game').hidden = true; $('lobby').hidden = false; director.menu(); view();
  const url = `${location.origin}/play/#${net.room.code}`, q = qrcode(0, 'M'); q.addData(url); q.make(); $('qr').innerHTML = q.createSvgTag({ scalable: true, margin: 0 }); $('code').textContent = net.room.code; $('link').textContent = `or open ${location.host}/play and type the code`; drawLobby();
}
function drawLobby() {
  if (!lobby) return; const n = lobby.seats.length;
  $('seats').replaceChildren(...lobby.seats.map(s => { const li = el('li', { className: s.on ? '' : 'off' }, el('img', { src: avatars[s.id]?.src || thumbs[s.piece], alt: '' }), el('span', { textContent: s.name + (s.bot ? ' (computer)' : s.on ? '' : ' (offline)') }), el('button', { textContent: '×', ariaLabel: `Remove ${s.name}`, onclick: () => net.send({ t: 'kick', seat: s.id }) })); li.style.setProperty('--c', s.color); return li; }));
  const people = lobby.seats.some(s => !s.bot); $('addbot').hidden = n > 5; $('go').disabled = n < 2 || !people; $('go').textContent = !people ? 'Waiting for a phone' : n < 2 ? `Waiting for ${2 - n} more` : `Start with ${n} players`;
}
$('go').onclick = () => { wake(); net.send({ t: 'start' }); };
$('addbot').onclick = () => net.send({ t: 'addbot' });
$('leave').onclick = leave;
$('room').onclick = async () => {
  wake(); $('room').disabled = true; $('problem').textContent = '';
  try { const id = mapId(), r = await fetch('/api/rooms', { method: 'POST', body: JSON.stringify({ board: id === 'own' ? myBoard : id, options: options() }) }), j = await r.json(); if (!r.ok) throw new Error(j.error); join(j); } catch (err) { $('problem').textContent = err.message; }
  $('room').disabled = false;
};
$('resume').onclick = () => { wake(); join(store.get('dr-room')); };
function inspect(i) { inspecting = i; director.space(spot(i), sideOf(i)); showDeed(i); drawActs(); }
function close() { inspecting = null; drop(); director.board(sideOf(state.players[state.turn].pos)); drawActs(); }

const ray = new THREE.Raycaster(); let down = null;
$('view').addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
$('view').addEventListener('pointerup', e => {
  if (!state || net || busy || auto || state.phase === 'buy' || state.phase === 'over' || $('game').hidden || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const h = ray.intersectObjects(world.pick, false)[0]; if (h && p40(h.object.userData.space)) inspect(h.object.userData.space);
});
$('cam').onclick = () => { const m = { cinematic: 'board', board: 'free', free: 'cinematic' }[director.mode]; director.setMode(m); $('cam').lastChild.textContent = { cinematic: 'Cinematic', board: 'Whole board', free: 'Drag to look' }[m]; };
$('full').hidden = !document.fullscreenEnabled; $('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
document.addEventListener('fullscreenchange', () => { $('full').title = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; });
addEventListener('keydown', e => { if (e.key === 's' && !e.target.matches?.('input, select')) skip(); });
async function stayAwake() { try { if (!document.hidden && !$('setup').offsetParent) await navigator.wakeLock?.request('screen'); } catch { /* not allowed */ } }
document.addEventListener('visibilitychange', stayAwake);
$('pace').onclick = () => { clock.pace = pace = pace === 1 ? 2.2 : 1; $('pace').lastChild.textContent = pace === 1 ? 'Normal' : 'Quick'; };
$('snd').onclick = () => { const on = $('snd').getAttribute('aria-pressed') !== 'true'; $('snd').setAttribute('aria-pressed', on); setSound(on); };
for (const b of $('tools').querySelectorAll('button')) b.setAttribute('aria-label', b.title);
$('quit').onclick = () => { if (state?.phase === 'over') return net ? leave() : openSetup(); $('leavingText').textContent = net ? 'The room stays open for a day. You can come back to it from the level screen.' : 'Your game is saved on this device. You can continue it from the level screen.'; $('leaving').returnValue = ''; $('leaving').showModal(); };
$('leaving').onclose = () => { if ($('leaving').returnValue !== 'yes') return; auto = false; if (!net) return openSetup(); const room = net.room; leave(); store.set('dr-room', room); $('resume').hidden = false; $('resume').textContent = `Return to room ${room.code}`; };

// ---------- setup
const roster = set => set.map((piece, i) => ({ piece, color: COLORS[i % 6], name: LABEL[piece], on: i < 4, bot: i > 0 })), ROSTERS = Object.fromEntries(Object.entries(SETS).map(([k, v]) => [k, roster(v)]));
let seats = ROSTERS[''];
let LEVELS = [], level = 'biyahe-pinas', picking = 0; const mapId = () => level, options = () => ({ pot: $('r-pot').checked, doubleStart: $('r-double').checked, auction: $('r-auction').checked, extras: $('r-extra').checked, timer: +$('r-timer').value, rounds: +$('r-rounds').value });
const loaded = {}, getBoard = async id => (id === 'own' ? myBoard : (loaded[id] ||= await (await fetch(`boards/${id}.json`)).json()));
const pause = ms => new Promise(r => setTimeout(r, ms));
function drawLevels() {
  const pick = el('input', { type: 'file', accept: '.json,application/json', ariaLabel: 'Load your own board file' }); pick.onchange = readBoard;
  $('levels').replaceChildren(...[...LEVELS, ...(myBoard ? [{ id: 'own', name: myBoard.name, accent: '#d9d3e6' }] : [])].map(l => { const b = el('button', { className: 'level', ariaPressed: String(l.id === level), onclick: () => choose(l.id) }, l.id === 'own' ? el('span', { className: 'file', textContent: 'Yours' }) : el('img', { src: `img/levels/${l.id}.jpg`, alt: '', loading: 'lazy' }), el('b', { textContent: l.name })); b.dataset.id = l.id; b.style.setProperty('--k', l.accent); return b; }), (() => { const l = el('label', { className: 'level load' }, el('span', { className: 'file' }), el('b', { textContent: 'Load a board' }), pick); l.firstChild.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>'; l.style.background = '#fff'; return l; })());
}
async function choose(id) { // fade out, build the level, fade in; only the last tap counts
  if (id === level && board) return; const mine = ++picking; level = id; store.set('dr-level', id === 'own' ? null : id); for (const b of $('levels').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.id === id); $('levels').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduced ? 'auto' : 'smooth' });
  document.body.classList.add('swap'); try { const [b] = await Promise.all([getBoard(id), pause(reduced ? 0 : 260)]); if (mine !== picking || $('setup').hidden) return; setupFor(b); await pause(20); if (mine !== picking) return; mount(b); $('problem').textContent = ''; } catch { if (mine === picking) $('problem').textContent = 'That level did not load. Check the connection and try again.'; } finally { if (mine === picking) document.body.classList.remove('swap'); }
}
addEventListener('keydown', e => { if ($('setup').hidden || document.querySelector('dialog[open]') || !['ArrowLeft', 'ArrowRight'].includes(e.key) || e.target.matches('input, select')) return; e.preventDefault(); const L = [...LEVELS.map(l => l.id), ...(myBoard ? ['own'] : [])], i = L.indexOf(level); choose(L[(i + (e.key === 'ArrowRight' ? 1 : L.length - 1)) % L.length]); });
const accentFor = b => { const l = LEVELS.find(x => x.name === b.name || (x.id === 'biyahe-pinas' && b.name === 'Biyahe Pinas')) || {}; document.documentElement.style.setProperty('--accent', l.accent || { pinas: '#f6bf26', world: '#62a4f0', space: '#a59cf5' }[b.theme] || '#66cbbd'); return l; };
function setupFor(b) {
  const l = accentFor(b), $m = n => b.currency.symbol + n.toLocaleString('en'); seats = ROSTERS[b.theme || '']; $('levelName').textContent = l.name || b.name; $('levelBlurb').textContent = l.blurb || 'Your own board'; $('facts').replaceChildren(...[['You start with', b.currency.startingCash], [`Each ${b.spaces[0].name}`, b.currency.passStart]].map(([t, n]) => el('div', {}, el('dt', { textContent: t }), el('dd', { textContent: $m(n) }))));
  $('extraText').textContent = b.theme === 'pinas' ? 'Diskarte mode: cards, balita, secret goals, 5-6 loans and palosebo' : 'Diskarte mode: cards, news, secret goals, loans and pole climbs'; $('potText').textContent = `Dues and fines collect at ${b.spaces[20].name}`; $('doubleText').textContent = `Double pay for landing exactly on ${b.spaces[0].name}`; drawRoster(); drawRules();
}
const drawRules = () => { const o = options(); $('rulesBtn').textContent = `Rules and settings: ${o.rounds ? `${o.rounds} rounds` : 'no round limit'}, Diskarte ${o.extras ? 'on' : 'off'}`; };
$('rules').onchange = drawRules; $('r-graphics').value = graphics; $('r-graphics').oninput = e => setGraphics(e.target.value); $('rulesBtn').onclick = () => $('rules').showModal(); $('here').onclick = () => $('local').showModal(); for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { if (e.target === d) d.close(); });
function drawRoster() {
  $('roster').replaceChildren(...seats.map((s, i) => {
    const box = el('input', { type: 'checkbox', checked: s.on, ariaLabel: `${LABEL[s.piece]} plays` }), name = el('input', { type: 'text', value: s.name, maxLength: 14, ariaLabel: `Name for ${LABEL[s.piece]}`, oninput: () => { s.name = name.value; } }), who = el('button', { className: 'who', type: 'button', textContent: s.bot ? 'Computer' : 'Person', onclick: () => { s.bot = !s.bot; who.textContent = s.bot ? 'Computer' : 'Person'; } });
    const row = el('div', { className: 'seat' + (s.on ? '' : ' off') }, el('img', { src: thumbs[s.piece], alt: LABEL[s.piece] }), name, who, box); row.style.setProperty('--c', s.color);
    box.onchange = () => { s.on = box.checked; row.classList.toggle('off', !s.on); ready(); }; return row;
  })); ready();
}
const ready = () => { const n = seats.filter(s => s.on).length; $('start').disabled = n < 2 || n > 6; $('start').textContent = n > 6 ? 'Pick 6 at most' : n < 2 ? 'Pick at least 2' : `Start with ${n} players`; };
function openSetup() { game++; busy = false; clock.pace = pace; state = null; $('again').hidden = !store.get('dr-solo')?.state; pieces.forEach(p => p.removeFromParent()); drawNews(null); $('recap').hidden = true; mount(board); $('game').hidden = $('lobby').hidden = true; $('setup').hidden = false; director.menu(); view(); }
const tinted = list => { const used = new Set(); return list.map(s => { const color = used.has(s.color) ? COLORS.find(c => !used.has(c) && !list.some(q => q.color === c)) || COLORS.find(c => !used.has(c)) : s.color; used.add(color); return { ...s, color }; }); };
function begin(saved, seatBots) {
  game++; clock.pace = pace;
  auto = false; bots = net ? [] : seatBots || (saved ? [] : seats.filter(s => s.on).flatMap((s, i) => (s.bot ? [i] : [])));
  if (saved && !saved.debts) saved = null; // a save from an older version
  state = saved || newGame(board, tinted(seats.filter(s => s.on)).map(s => ({ ...s, name: s.name.trim() || LABEL[s.piece] })), undefined, { ...options(), auction: false });
  drop(); pieces.forEach(p => p.removeFromParent());
  pieces = state.players.map(p => { const m = makePiece(p.piece, p.color); scene.add(m); return m; });
  $('setup').hidden = $('lobby').hidden = $('recap').hidden = true; $('game').hidden = false; view(); drawNews(newsOf(state, board)); world.setSky(skyNow(), true); view(); inspecting = null; busy = false; sync(true); director.board(sideOf(state.players[state.turn].pos));
  if (state.phase === 'buy') showDeed(state.players[state.turn].pos);
  dressPlayers(); drawActs(); stayAwake(); if (!net) { keep(); drive(); }
}
$('start').onclick = () => { wake(); $('local').close(); begin(); };
$('again').onclick = () => { const s = store.get('dr-solo'); if (!s) return; wake(); mount(s.board); accentFor(s.board); begin(s.state, s.bots); };
async function readBoard(e) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; let b, bad;
  try { b = JSON.parse(await f.text()); if (isByahe(b)) b = fromByahe(b); bad = checkBoard(b); } catch (err) { bad = [`${f.name} is not valid JSON: ${err.message}`]; }
  $('problem').textContent = bad.length ? bad.slice(0, 5).join('\n') + (bad.length > 5 ? `\nand ${bad.length - 5} more` : '') : '';
  if (!bad.length) { myBoard = b; level = ''; drawLevels(); choose('own'); }
}

// ---------- boot
async function boot(saved) {
  try { await Promise.race([Promise.all(['700 40px Gabarito', '800 40px Gabarito', '700 40px "Barlow Semi Condensed"', '400 40px "Alfa Slab One"'].map(f => document.fonts.load(f, 'Aa₱€'))), new Promise(r => setTimeout(r, 3000))]); } catch { /* fallback font */ }
  portraits(); LEVELS = await (await fetch('boards/index.json')).json(); const was = store.get('dr-level'); if (LEVELS.some(l => l.id === was)) level = was; const first = await getBoard(level); mount(saved?.board || first); drawLevels(); setupFor(board); resize(); $('levels').querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  fetch('/api/health').then(r => r.json()).then(j => j.rooms).catch(() => false).then(ok => { $('room').hidden = !ok; $('here').className = ok ? '' : 'go'; $('noroom').hidden = !!ok; $('auctionRow').hidden = $('timerRow').hidden = !ok; const old = ok && store.get('dr-room'); if (old) { $('resume').hidden = false; $('resume').textContent = `Return to room ${old.code}`; } });
  try { cast = await Promise.all(CAST.map(castFace)); } catch (err) { console.warn('No ready-made characters', err); }
  $('again').hidden = !store.get('dr-solo')?.state; director.menu(); director.tick(1); director.snap(); if (saved?.state) begin(saved.state, saved.bots);
  requestAnimationFrame(t => { last = t; frame(t); });
}
const hot = window.claude?.hot; hot?.snapshot?.(() => (state && !net ? { state, board, bots } : {}));
const run = d => boot(d).catch(err => { console.error(err); $('start').textContent = 'Could not start'; $('problem').textContent = 'The 3D view did not load. Reload the page, or try a browser with WebGL 2 turned on.'; });
hot?.ready ? hot.ready(run) : run(hot?.data);
window.deedRush = { camera, get state() { return state; }, get busy() { return busy; }, get net() { return net; }, faces, bubble, dressPlayers, probe: () => [camera.position.toArray(), camera.aspect, renderer.info.render.calls, race?.who.map(w => w && [w.y, w.to])], clock, director, send, begin, renderer, thumbs };
