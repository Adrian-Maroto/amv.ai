import { readFileSync } from 'fs';
import { fileURLToPath } from 'url'; const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const es = JSON.parse(readFileSync(ROOT + '/public/i18n/es.json', 'utf8')), ta = JSON.parse(readFileSync(ROOT + '/public/i18n/ta.json', 'utf8'));
for (const w of readFileSync(0, 'utf8').split('\n').filter(Boolean)) console.log((es[w] && ta[w] ? 'have ' : 'NEW  ') + w + (es[w] ? '  = ' + es[w] : ''));
