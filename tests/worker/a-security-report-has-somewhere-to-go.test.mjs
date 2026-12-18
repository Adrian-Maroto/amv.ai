/* A SECURITY REPORT HAS SOMEWHERE TO GO (RFC 9116, security.txt; Nov 29 2026).

   Every large service publishes /.well-known/security.txt: the one place a
   researcher who finds a hole looks for who to tell. AMV publishes it from
   config/security-contact.json, and only when an address is there - a file
   that names nobody sends a report nowhere. Checked here: the file the build
   would write for an address, the rules RFC 9116 sets for it (Contact is a
   mailto: or https: address, Expires is required and under a year away), and
   that what is published matches the config - there now, or absent. */
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { securityTxt } from '../../build.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

section('With an address, a file RFC 9116 accepts');
{
  const now = Date.UTC(2026, 10, 29);
  ok(/^Expires: \d{4}-\d\d-\d\dT00:00:00\.000Z$/m.test(securityTxt({ contact: ['mailto:a@example.com'] }, now + 12345678)), 'Expires is to the day, so two builds on one day publish the same file');
  const t = securityTxt({ contact: ['mailto:security@example.com', 'https://example.com/report'], policy: 'https://example.com/security', languages: 'en, es' }, now);
  const lines = t.trim().split('\n');
  ok(lines.filter(l => l.startsWith('Contact: ')).length === 2, 'every address is a Contact line', lines);
  const exp = Date.parse((lines.find(l => l.startsWith('Expires: ')) || '').slice(9));
  ok(exp > now && exp - now < 365 * 864e5, 'Expires is there and under a year away', new Date(exp).toISOString());
  ok(lines.includes('Policy: https://example.com/security') && lines.includes('Preferred-Languages: en, es'), 'with the policy and the languages', lines);
}

section('Nothing that is not an address gets in');
{
  ok(securityTxt({ contact: [] }) === null, 'no address: no file');
  ok(securityTxt({ contact: ['security@example.com', 'http://example.com', 'javascript:alert(1)'] }) === null, 'a bare email, plain http or a script is not an address');
  const t = securityTxt({ contact: ['mailto:a@example.com'], policy: 'http://example.com/p', languages: 'en; DROP' });
  ok(!/Policy:/.test(t) && !/Preferred-Languages/.test(t), 'and a policy or language that is not one is left out', t);
}

section('What is published is what the config says');
{
  const cfg = JSON.parse(readFileSync(join(ROOT, 'config', 'security-contact.json'), 'utf8'));
  const want = securityTxt(cfg);
  const path = join(ROOT, 'public', '.well-known', 'security.txt');
  /* The owner named the address Dec 18 (Build 24 audit A74): from now on
     an empty config is a regression, not a choice. */
  ok(!!want, 'an address is configured, so a researcher has somewhere to report', cfg.contact);
  if (!want) ok(!existsSync(path), 'no address configured, so no file is published');
  else {
    const got = existsSync(path) ? readFileSync(path, 'utf8') : '';
    ok(got.replace(/^Expires: .*$/m, '') === want.replace(/^Expires: .*$/m, ''), 'the published file names the configured addresses');
  }
}

report();
done();
