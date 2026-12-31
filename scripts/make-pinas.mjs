import { readFileSync, writeFileSync } from 'node:fs';
import { fromByahe } from '../public/js/byahe.js';
import { checkBoard } from '../public/js/engine.js';
const b = fromByahe(JSON.parse(readFileSync(new URL('byahe-source.json', import.meta.url)))); b.name = 'Biyahe Pinas';
const e = checkBoard(b); if (e.length) throw new Error(e.join('\n'));
writeFileSync(new URL('../public/boards/biyahe-pinas.json', import.meta.url), JSON.stringify(b, null, 1) + '\n');
console.log('ok', b.groups.map(g => g.name), b.spaces.filter(s => !s.model).map(s => s.name));
