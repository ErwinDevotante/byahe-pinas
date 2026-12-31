// Writes public/boards/harbour-city.json. Edit the JSON by hand if you prefer.
import { writeFileSync } from 'node:fs';
const G = [
  ['docks', 'Docks', '#1f9e93', 60, [['Net Lane', 70], ['Barnacle Row', 80]]],
  ['fishmarket', 'Fish market', '#ee6a4c', 60, [['Herring Steps', 110], ['Kipper Street', 115], ['Oyster Yard', 130]]],
  ['ropeworks', 'Ropeworks', '#7d5bbe', 110, [['Hemp Walk', 150], ['Splice Alley', 155], ['Bosun Court', 170]]],
  ['oldtown', 'Old town', '#d4920f', 110, [['Candle Street', 190], ['Cooper Hill', 195], ['Clocktower Square', 210]]],
  ['gardens', 'Gardens', '#5a9e3a', 160, [['Fig Terrace', 230], ['Glasshouse Road', 235], ['Pergola Walk', 250]]],
  ['arts', 'Arts quarter', '#d4487f', 160, [['Paintbox Lane', 270], ['Foundry Loft', 275], ['Organ Street', 290]]],
  ['hilltop', 'Hilltop', '#3f63b5', 210, [['Kite Hill', 310], ['Swallow Crescent', 315], ['Observatory Rise', 330]]],
  ['marina', 'Marina', '#a3263a', 210, [['Regatta Quay', 365], ['Admiral Point', 420]]],
];
const r5 = n => Math.max(5, Math.round(n / 5) * 5);
const props = {};
G.forEach(([id, , , , list], gi) => list.forEach(([name, price], i) => {
  const m = 1 + gi * 0.035;
  props[id[0] + id[1] + (i + 1)] = {
    id: name.toLowerCase().replace(/ /g, '-'), type: 'property', name, group: id, price, mortgage: r5(price / 2),
    rent: [Math.round(price * 0.075 * m), r5(price * 0.36 * m), r5(price * 1.05 * m), r5(price * 2.5 * m), r5(price * 3.2 * m), r5(price * 3.9 * m)],
  };
}));
const P = k => props[k];
const ferry = n => ({ id: n.toLowerCase() + '-ferry', type: 'transit', name: n + ' Ferry', price: 210, mortgage: 105, rent: [30, 65, 130, 240] });
const util = (n, model) => ({ id: n.toLowerCase().replace(/ /g, '-'), type: 'utility', name: n, model, price: 160, mortgage: 80, multiplier: [5, 11] });
const ev = (deck, i) => ({ id: deck + '-' + i, type: 'event', name: deck === 'tide' ? 'Tide' : 'Bottle Post', deck });
const tax = (n, amount) => ({ id: n.toLowerCase().replace(/ /g, '-'), type: 'tax', name: n, amount });
const spaces = [
  { id: 'start', type: 'start', name: 'Lighthouse' },
  P('do1'), ev('tide', 1), P('do2'), P('fi1'), ferry('Gull'), tax('Harbour Dues', 150), P('fi2'), P('fi3'), ev('post', 1),
  { id: 'brig', type: 'brig', name: 'The Brig' },
  P('ro1'), P('ro2'), util('Tide Mill', 'watermill'), P('ro3'), ferry('Heron'), P('ol1'), ev('tide', 2), P('ol2'), P('ol3'),
  { id: 'market', type: 'rest', name: 'Sunday Market' },
  P('ga1'), ev('post', 2), P('ga2'), P('ga3'), ferry('Puffin'), P('ar1'), P('ar2'), util('Wind Farm', 'windmill'), P('ar3'),
  { id: 'patrol', type: 'patrol', name: 'Harbour Patrol' },
  P('hi1'), P('hi2'), ev('tide', 3), P('hi3'), ferry('Cormorant'), tax('Customs House', 90), P('ma1'), ev('post', 3), P('ma2'),
];
const c = (text, type, rest = {}) => ({ text, effect: { type, ...rest } });
const board = {
  schemaVersion: 1, name: 'Harbour City',
  currency: { symbol: '$', startingCash: 1800, passStart: 220 },
  rules: { brigFine: 60, brigTurns: 3, doublesToBrig: 3, mortgageInterest: 0.1 },
  groups: G.map(([id, name, color, buildCost]) => ({ id, name, color, buildCost })),
  spaces,
  decks: {
    tide: [
      c('Low tide uncovers a chest under the pier.', 'receive', { amount: 120 }),
      c('A storm rips the awnings off your shops.', 'perBuilding', { house: 25, landmark: 90 }),
      c('The current carries you three spaces on.', 'moveBy', { steps: 3 }),
      c('An undertow drags you back two spaces.', 'moveBy', { steps: -2 }),
      c('Fog rolls in. Take the next ferry instead.', 'nearest', { kind: 'transit' }),
      c('You moored on the patrol boat. Go to The Brig.', 'goBrig'),
      c('Follow the beam home to the Lighthouse.', 'moveTo', { space: 'start' }),
      c('Barnacles again. Pay for a hull scrape.', 'pay', { amount: 70 }),
      c('Your crab wins best in show.', 'receive', { amount: 45 }),
      c('Perfect kite weather. Head for Kite Hill.', 'moveTo', { space: 'kite-hill' }),
    ],
    post: [
      c('A great-aunt you never met left you her boathouse savings.', 'receive', { amount: 160 }),
      c('It is your round at the Anchor. Pay every player.', 'payEach', { amount: 20 }),
      c('Your sea shanty choir sells out. Everyone buys a ticket.', 'receiveEach', { amount: 25 }),
      c('The harbour master owes you a favour. Keep this to leave The Brig.', 'brigPass'),
      c('Lost a paddle. Buy another one.', 'pay', { amount: 35 }),
      c('You are invited to the Sunday Market. Bring nothing.', 'moveTo', { space: 'market' }),
      c('A rare stamp on the envelope turns out to be valuable.', 'receive', { amount: 75 }),
      c('Parking fine for a rowing boat.', 'pay', { amount: 55 }),
      c('The regatta wants you at the front. Go to Regatta Quay.', 'moveTo', { space: 'regatta-quay' }),
      c('Dues refund. The clerk apologises at length.', 'receive', { amount: 90 }),
    ],
  },
};
writeFileSync(new URL('../public/boards/harbour-city.json', import.meta.url), JSON.stringify(board, null, 1) + '\n');
