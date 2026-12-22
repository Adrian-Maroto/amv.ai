/* Approve the translations of AMV's critical copy (Nov 1 audit OPS-009).

   Sign-in, money and privacy sentences are the ones where a wrong word costs
   somebody an account, a payment or their data. Each one's translation in
   every language is recorded here by a short fingerprint, so a translation
   that changes - by hand or by a regenerated pack - fails
   `tests/worker/critical-copy-is-approved-in-every-language` until somebody
   has read the new wording and run this again:

     node scripts/i18n-approve.mjs            approve the packs as they are now
     node scripts/i18n-approve.mjs --check    say what changed, write nothing */
import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LANGS = ['es', 'zh', 'hi', 'ar', 'pt', 'fr', 'de', 'ja', 'ru', 'id', 'bn', 'ur', 'tr', 'vi', 'it', 'ko', 'ta'];
export const CRITICAL = /\b(password|passkey|passkeys|recovery codes?|authenticator|sign out everywhere|refund(ed|s)?|charged?|billing|payment|subscription|cancel (your|the) (plan|subscription)|delete (your|the|this) account|erase|privacy|personal data|withdraw(al)?|payout|card)\b/i;
export const FILE = join(ROOT, 'docs', 'i18n-critical.json');
export const fp = (t) => createHash('sha256').update(String(t)).digest('hex').slice(0, 12);

/* What a country's own jobs say ("Boletos and PIX due this week") is in the languages of
   that country only (src/i18n/local). They describe somebody's bills, not what AMV does
   with their money, and a-countrys-own-jobs-are-in-its-language reads every one. */
export const LOCAL = {};
for (const f of readdirSync(join(ROOT, 'src/i18n/local'))) if (f !== 'spoken.json') for (const k of Object.keys(JSON.parse(readFileSync(join(ROOT, 'src/i18n/local', f), 'utf8')))) (LOCAL[k] = LOCAL[k] || []).push(f.slice(0, -5));

export function current(){
  const packs = Object.fromEntries(LANGS.map(l => [l, JSON.parse(readFileSync(join(ROOT, 'i18n', l + '.json'), 'utf8'))]));
  const keys = new Set();
  for (const l of LANGS) for (const k of Object.keys(packs[l])) if (CRITICAL.test(k) && !(LOCAL[k] && LANGS.some(x => !(k in packs[x])))) keys.add(k);
  const out = {};
  for (const k of [...keys].sort()) out[k] = Object.fromEntries(LANGS.map(l => [l, packs[l][k] == null ? null : fp(packs[l][k])]));
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('i18n-approve.mjs')) {
  /* Approving is the one thing this does by default, so a word it does not
     know must not count as a yes: `--help` used to approve everything. */
  const odd = process.argv.slice(2).filter(a => a !== '--check');
  if (odd.length) { console.error('Unknown: ' + odd.join(' ') + '. Nothing was approved.\n  node scripts/i18n-approve.mjs --check    say what changed, write nothing\n  node scripts/i18n-approve.mjs            approve the packs as they are now'); process.exit(2); }
  const now = current();
  let was = {}; try { was = JSON.parse(readFileSync(FILE, 'utf8')).approved || {}; } catch (e) {}
  const changed = Object.keys(now).filter(k => JSON.stringify(now[k]) !== JSON.stringify(was[k]));
  /* One that has gone is a change too: it said "Nothing changed" while the
     suite failed on a sentence no page shows any more. */
  const gone = Object.keys(was).filter(k => !(k in now));
  console.log([changed.length ? 'Changed or new:\n' + changed.join('\n') : '', gone.length ? 'No longer shown:\n' + gone.join('\n') : ''].filter(Boolean).join('\n') || 'Nothing changed.');
  if (!process.argv.includes('--check')) {
    writeFileSync(FILE, JSON.stringify({ _about: 'Fingerprints of the approved translation of every sign-in, money and privacy sentence, in every language. Regenerate with node scripts/i18n-approve.mjs after reading the new wording.', approved: now }, null, 1) + '\n');
    console.log('Approved ' + Object.keys(now).length + ' sentences in ' + LANGS.length + ' languages.');
  }
}
