// Ready-made characters, for players who do not scan and for computer players. The face is invented; it is nobody's scan.
import { unpack, repack } from './facemath.js';
export const TONES = ['maputi', 'morena', 'kayumanggi', 'moreno'], SHAPES = ['oval', 'round', 'long', 'square'];
/** Seat by seat defaults, so six players never look alike. */
export const CAST = [
  { tone: 'kayumanggi', shape: 'oval', hair: 'short', hairColor: '#1d1614', wear: 'jersey', extra: 'none' }, { tone: 'morena', shape: 'round', hair: 'long', hairColor: '#241914', wear: 'terno', extra: 'none' },
  { tone: 'maputi', shape: 'square', hair: 'fringe', hairColor: '#3b2417', wear: 'barong', extra: 'glasses' }, { tone: 'moreno', shape: 'oval', hair: 'curly', hairColor: '#1d1614', wear: 'hoodie', extra: 'none' },
  { tone: 'morena', shape: 'long', hair: 'bun', hairColor: '#3b2417', wear: 'tee', extra: 'none' }, { tone: 'kayumanggi', shape: 'square', hair: 'cap', hairColor: '#1d1614', wear: 'jersey', extra: 'shades' },
];
let base; const load = () => (base ||= fetch(new URL('cast.json', import.meta.url)).then(r => r.json()));
export async function castFace(c) {
  const b = await load(), t = b.tones[c.tone], { p } = unpack(b), q = Int16Array.from(p);
  for (let k = 0; k < q.length; k += 3) { // y runs about -10000 (chin) to 10000 (brow)
    const y = q[k + 1] / 10000, s = { oval: [1, 1], round: [1.09 + .05 * Math.max(0, -y), .94], long: [.93, 1.06], square: [1.02 + .13 * Math.max(0, -y) ** 1.2, .97] }[c.shape]; q[k] *= s[0]; q[k + 1] *= s[1];
  }
  return { v: 1, p: repack(q), uv: b.uv, i: b.i, tex: t.tex, look: { hair: c.hair, hairColor: c.hairColor, wear: c.wear, extra: c.extra, skin: t.skin }, cast: { tone: c.tone, shape: c.shape } };
}
