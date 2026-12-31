// Reads a "Biyahe Pinas" style board (properties, chanceCards, communityChestCards) into this game's format.
const MODEL = { sagada: 'sagada', laoag: 'laoag', vigan: 'vigan', 'zamboanga city': 'zamboanga', batangas: 'batangas', subic: 'subic', 'la trinidad': 'latrinidad', 'iloilo city': 'iloilo', dumaguete: 'dumaguete', bacolod: 'bacolod', 'davao city': 'davao', siargao: 'siargao', 'cagayan de oro': 'cdo', tagaytay: 'tagaytay', 'el nido': 'elnido', mactan: 'mactan', panglao: 'panglao', 'cebu city': 'cebu', baguio: 'baguio', boracay: 'boracay', 'bonifacio global city': 'bgc', 'makati cbd': 'makati', 'lrt-1': 'lrt', 'mrt-3': 'mrt', 'port of batangas': 'roro', naia: 'naia', meralco: 'meralco', maynilad: 'maynilad', 'bir income tax': 'bir', 'luxury tax': 'luxury' };
const TYPE = { go: 'start', jail: 'brig', freeParking: 'rest', goToJail: 'patrol', street: 'property', railroad: 'transit', utility: 'utility', chance: 'event', communityChest: 'event', tax: 'tax' };
export const isByahe = j => Array.isArray(j?.properties);

export function fromByahe(j) {
  const P = j.properties, css = n => '#' + ((Number(n) >>> 0) & 0xffffff).toString(16).padStart(6, '0'), short = s => String(s).split(' / ')[0].split(' (')[0].replace(/! Go to Jail$/i, '!').trim();
  const colors = [...new Set(P.filter(p => p.kind === 'street').map(p => css(p.color)))];
  const list = n => n.length < 3 ? n.join(' and ') : n.slice(0, -1).join(', ') + ' and ' + n.at(-1);
  const jail = P.findIndex(p => p.kind === 'jail');
  const effect = c => {
    if (c.moveToPropertyId) return c.moveToPropertyId === P[jail]?.id ? { type: 'goBrig' } : { type: 'moveTo', space: c.moveToPropertyId };
    if (c.nearest) return c.nearest === 'utility' ? { type: 'nearest', kind: 'utility', topRate: true } : { type: 'nearest', kind: TYPE[c.nearest], rentX: 2 };
    if (c.each) return { type: c.each > 0 ? 'receiveEach' : 'payEach', amount: Math.abs(c.each) };
    if (c.moveBySpaces) return { type: 'moveBy', steps: c.moveBySpaces };
    if (c.grantsJailCard) return { type: 'brigPass' };
    if (c.perHouseCharge != null || c.perHotelCharge != null) return { type: 'perBuilding', house: c.perHouseCharge || 0, landmark: c.perHotelCharge || 0 };
    return { type: c.amount < 0 ? 'pay' : 'receive', amount: Math.abs(c.amount || 0) };
  };
  const deck = l => (l || []).map(c => ({ text: String(c.text), effect: effect(c) }));
  return {
    schemaVersion: 1, name: String(j.name || 'Philippine board'), theme: 'pinas',
    currency: { symbol: String(j.currencySymbol || '₱'), startingCash: Number(j.startingBalance), passStart: Number(j.salary) || 0 },
    rules: { brigFine: Number(j.jailFine) || 0, brigTurns: 3, doublesToBrig: 3, mortgageInterest: 0.1 },
    groups: colors.map((c, i) => { const s = P.filter(p => p.kind === 'street' && css(p.color) === c); return { id: 'set' + (i + 1), name: list(s.map(p => p.name)), color: c, buildCost: Number(s[0].housePrice) }; }),
    spaces: P.map(p => {
      const type = TYPE[p.kind], s = { id: p.id, type, name: short(p.name) }, m = MODEL[String(p.name).toLowerCase()];
      if (m) s.model = m;
      if (type === 'event') s.deck = p.kind === 'chance' ? 'chance' : 'chest';
      if (type === 'tax') s.amount = Number(p.price);
      if (['property', 'transit', 'utility'].includes(type)) { s.price = Number(p.price); s.mortgage = Number(p.mortgageValue); s[type === 'utility' ? 'multiplier' : 'rent'] = (p.rentTiers || []).map(Number); }
      if (type === 'property') s.group = 'set' + (colors.indexOf(css(p.color)) + 1);
      return s;
    }),
    decks: { chance: deck(j.chanceCards), chest: deck(j.communityChestCards) },
  };
}
