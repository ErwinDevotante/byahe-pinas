// Optional "Diskarte" rules: cards, news and secret goals. Data and small pure functions only.
export const CARD_IDS = ['ride', 'free', 'haggle', 'storm', 'collect', 'swap', 'remit', 'blackout'];
export const CARDS = {
  pinas: {
    ride: ['Habal-habal', 'Skip the dice. Choose to move 1 to 6 spaces.'], free: ['Libre sakay', 'The next rent you would pay is free.'], haggle: ['Tawad', 'Your next purchase from the bank is 25% off.'],
    storm: ['Signal No. 3', 'Nobody pays rent until your next turn.'], collect: ['Singil', 'The next rent paid to you is doubled.'], swap: ['Palit pwesto', 'Swap places with another player.'],
    remit: ['Padala', 'Family abroad sends money for every deed you own.'], blackout: ['Brownout', "Choose a rival's place. It earns no rent until your next turn."],
  },
  world: {
    ride: ['Tuk-tuk', 'Skip the dice. Choose to move 1 to 6 spaces.'], free: ['Free night', 'The next rent you would pay is free.'], haggle: ['Duty free', 'Your next purchase from the bank is 25% off.'],
    storm: ['Flights grounded', 'Nobody pays rent until your next turn.'], collect: ['Peak season', 'The next rent paid to you is doubled.'], swap: ['Wrong gate', 'Swap places with another player.'],
    remit: ['Travel vlog', 'Earn money for every deed you own.'], blackout: ['Jet lag', "Choose a rival's place. It earns no rent until your next turn."],
  },
  space: {
    ride: ['Thrusters', 'Skip the dice. Choose to move 1 to 6 spaces.'], free: ['Cloaking', 'The next rent you would pay is free.'], haggle: ['Salvage rights', 'Your next purchase from the bank is 25% off.'],
    storm: ['Solar flare', 'Nobody pays rent until your next turn.'], collect: ['Tractor beam', 'The next rent paid to you is doubled.'], swap: ['Teleporter', 'Swap places with another player.'],
    remit: ['Asteroid ore', 'Earn money for every deed you own.'], blackout: ['Power drain', "Choose a rival's place. It earns no rent until your next turn."],
  },
  harbour: {
    ride: ['Tailwind', 'Skip the dice. Choose to move 1 to 6 spaces.'], free: ['Guest pass', 'The next rent you would pay is free.'], haggle: ['Haggle', 'Your next purchase from the bank is 25% off.'],
    storm: ['Storm warning', 'Nobody pays rent until your next turn.'], collect: ['Debt collector', 'The next rent paid to you is doubled.'], swap: ['Rope trick', 'Swap places with another player.'],
    remit: ['Good catch', 'Earn money for every deed you own.'], blackout: ['Lamps out', "Choose a rival's place. It earns no rent until your next turn."],
  },
};
// effect: rent multiplier for space types or landmark models, or pass (start pay) and build (cost) multipliers. sky is the look.
export const NEWS = {
  pinas: [
    ['Payday weekend', 'Sweldo na! GO pays half as much again.', { pass: 1.5 }, 'fiesta'],
    ['Holiday rush', 'Everyone is going home to the province. Trains, ports and NAIA charge double.', { types: ['transit'], rent: 2 }, ''],
    ['Rotating brownouts', 'Meralco and Maynilad earn nothing this round.', { types: ['utility'], rent: 0 }, 'dark'],
    ['Long weekend', 'The beaches are full. Boracay, El Nido, Siargao, Panglao and Mactan charge double.', { models: ['boracay', 'elnido', 'siargao', 'panglao', 'mactan'], rent: 2 }, ''],
    ['Habagat', 'Heavy monsoon rain. Beach rents are halved.', { models: ['boracay', 'elnido', 'siargao', 'panglao', 'mactan', 'subic'], rent: .5 }, 'rain'],
    ['Work from home', 'EDSA is stuck again, so nobody goes in. BGC and Makati rents are halved.', { models: ['bgc', 'makati'], rent: .5 }, ''],
    ['Fiesta season', 'Street dancing in Cebu, Bacolod, Davao and Iloilo. Rents there double.', { models: ['cebu', 'bacolod', 'davao', 'iloilo'], rent: 2 }, 'fiesta'],
    ['Hardware sale', 'Buildings cost half this round.', { build: .5 }, ''],
    ['Amihan', 'Sweater weather. Baguio, La Trinidad, Sagada and Tagaytay charge double.', { models: ['baguio', 'latrinidad', 'sagada', 'tagaytay'], rent: 2 }, ''],
  ].map(([title, text, effect, sky]) => ({ title, text, effect, sky })),
  harbour: [
    ['Regatta week', 'Visitors everywhere. The start pays half as much again.', { pass: 1.5 }, 'fiesta'],
    ['Ferry season', 'Every ferry charges double.', { types: ['transit'], rent: 2 }, ''],
    ['Lamps out', 'The mills are down. Utilities earn nothing.', { types: ['utility'], rent: 0 }, 'dark'],
    ['Sea squall', 'Heavy rain. Ferry fares are halved.', { types: ['transit'], rent: .5 }, 'rain'],
    ['Timber sale', 'Buildings cost half this round.', { build: .5 }, ''],
  ].map(([title, text, effect, sky]) => ({ title, text, effect, sky })),
};
export const flavour = b => (CARDS[b.theme] ? b.theme : 'harbour');
export const newsList = b => b.news || NEWS[NEWS[b.theme] ? b.theme : 'harbour']; // a level can bring its own
export const newsOf = (st, b) => (st.news == null ? null : newsList(b)[st.news] ?? null);
/** One "unit" of side money, scaled to the board. */
export const unit = b => Math.max(1, Math.round(b.currency.startingCash / 50));
export const lend = b => ({ get: unit(b) * 5, owe: unit(b) * 6 }); // 5-6: borrow five, pay back six

const mine = (st, p) => Object.entries(st.deeds).filter(([, d]) => d.owner === p).map(([i, d]) => [+i, d]);
export const GOALS = {
  transit: { text: 'Own 2 rides (the spaces between the colour sets)', pay: 5, done: (st, b, p) => mine(st, p).filter(([i]) => b.spaces[i].type === 'transit').length >= 2 },
  spread: { text: 'Own places in 4 different colour sets', pay: 5, done: (st, b, p) => new Set(mine(st, p).map(([i]) => b.spaces[i].group).filter(Boolean)).size >= 4 },
  set: { text: 'Complete any colour set', pay: 6, done: (st, b, p) => b.groups.some(g => b.spaces.every((s, i) => s.group !== g.id || st.deeds[i]?.owner === p)) },
  homes: { text: 'Have 3 buildings standing', pay: 6, done: (st, b, p) => mine(st, p).reduce((t, [, d]) => t + d.level, 0) >= 3 },
  landmark: { text: 'Build a landmark', pay: 9, done: (st, b, p) => mine(st, p).some(([, d]) => d.level === 5) },
  power: { text: 'Own both utilities', pay: 6, done: (st, b, p) => mine(st, p).filter(([i]) => b.spaces[i].type === 'utility').length >= 2 },
  cash: { text: 'Hold 1.3 times your starting cash', pay: 4, done: (st, b, p) => st.players[p].cash >= b.currency.startingCash * 1.3 },
  deal: { text: 'Close 2 trades', pay: 5, done: (st, b, p) => st.players[p].trades >= 2 },
};
export const GOAL_IDS = Object.keys(GOALS);
/** The state one viewer may see: rivals' cards and goals become counts. seat -1 is the big screen. */
export const viewFor = (st, seat) => { if (!st) return null; const { decks, ...s } = st; return { ...s, players: st.players.map(p => (p.id === seat ? p : { ...p, hand: p.hand.map(() => '?'), goal: p.goal && '?' })) }; };
