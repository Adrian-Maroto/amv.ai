/* node look.mjs "English" …: what the dictionary says today, in all seventeen */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url'; const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const L = 'es zh hi ar pt fr de ja ru id bn ur tr vi it ko ta'.split(' ');
const packs = Object.fromEntries(L.map(l => [l, JSON.parse(readFileSync(ROOT + '/public/i18n/' + l + '.json', 'utf8'))]));
for (const en of process.argv.slice(2)) console.log('@ ' + en + '\n  ' + L.map(l => l + ': ' + (packs[l][en] === undefined ? '-' : packs[l][en])).join(' | '));
