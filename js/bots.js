// Computer players: what they do next, what they bid and which deals they take.
import { bidStep, botAction, tradeProblem } from './engine.js';
const setOf = (b, g) => b.spaces.flatMap((s, i) => (s.group === g ? [i] : []));
/** What deed i is worth to player p, given who owns what in `own`. */
function value(st, b, own, i, p) {
  const s = b.spaces[i], face = st.deeds[i]?.mortgaged ? s.mortgage : s.price; if (!s.group) return face * (1 + .15 * Object.keys(own).filter(k => own[k] === p && b.spaces[k].type === s.type).length);
  const all = setOf(b, s.group), mine = all.filter(k => own[k] === p).length; return face * (mine === all.length ? 2.1 : mine > 1 ? 1.35 : 1.05);
}
/** Would player o.to, run by the computer, take this deal? */
export function takesDeal(st, b, o) {
  if (tradeProblem(st, b, o)) return false;
  const now = Object.fromEntries(Object.entries(st.deeds).map(([i, d]) => [i, d.owner])), then = { ...now }; for (const i of o.give.deeds) then[i] = o.to; for (const i of o.get.deeds) then[i] = o.from;
  const pass = b.rules.brigFine, sum = (own, L, p) => L.reduce((t, i) => t + value(st, b, own, i, p), 0), me = st.players[o.to], keep = b.currency.startingCash * .05;
  if (o.get.cash > 0 && me.cash - o.get.cash + o.give.cash < keep) return false;
  const got = sum(then, o.give.deeds, o.to) + o.give.cash + o.give.passes * pass * .8, lost = sum(now, o.get.deeds, o.to) + o.get.cash + o.get.passes * pass;
  const helps = o.get.deeds.filter(i => { const g = b.spaces[i].group; return g && setOf(b, g).every(k => then[k] === o.from); }).reduce((t, i) => t + b.spaces[i].price * .7, 0); // finishing a rival's set costs extra
  return got >= (lost + helps) * 1.05;
}
/** The next move for any seat in `bots`, or null while a person has to act. */
export function botNext(st, b, bots, rnd = Math.random) {
  if (!st || st.phase === 'over' || st.mini) return null;
  if (st.debts?.length) return bots.includes(st.debts[0].p) ? { type: 'settle', p: st.debts[0].p, auto: true } : null;
  if (st.auction) {
    const a = st.auction, who = a.in.filter(p => bots.includes(p) && p !== a.by); if (!who.length) return null;
    const p = who[Math.floor(rnd() * who.length)], own = Object.fromEntries(Object.entries(st.deeds).map(([i, d]) => [i, d.owner])); own[a.i] = p;
    const next = a.bid + bidStep(b), most = Math.min(st.players[p].cash - b.currency.startingCash * .06, value(st, b, own, a.i, p) * .92);
    return next <= most ? { type: 'bid', p, amount: next } : { type: 'drop', p };
  }
  return bots.includes(st.turn) && ['roll', 'buy', 'manage'].includes(st.phase) ? { ...botAction(st, b), p: st.turn } : null;
}
export const BOT_NAMES = ['Aling Nena', 'Mang Boy', 'Kuya Jun', 'Ate Girlie', 'Tito Rey', 'Lola Basyang'];
