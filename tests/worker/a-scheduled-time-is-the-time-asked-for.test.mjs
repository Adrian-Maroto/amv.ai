/* A SCHEDULED TIME IS THE TIME ASKED FOR (Build 24 audit D36, D37).

   D37 - of 3,888 calendar calculations in 22 zones, 76 moved EARLIER: 02:00
         in Madrid on 29 March 2026, an hour the clock skips, ran at 01:00.
         A skipped time now runs just after the gap, never before it, and a
         repeated hour runs once, at its first.
   D36 - the page worked out the next run in the device's zone and let the
         31st after January become 3 March; the server ran 28 February. The
         page now holds the Worker's own calendar, the same text. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'calendar.harness.mjs');
writeFileSync(harness, src + '\nexport { _zoneInstant, _zoneParts, _schedNextAt };\n');
const W = await import(harness + '?t=' + Date.now());
const wall = (tz, t) => { const p = W._zoneParts(tz, t); return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi); };

section('D37: every time, in 22 zones, on and around each clock change');
{
  const ZONES = ['Europe/Madrid', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'America/Sao_Paulo', 'America/Santiago', 'America/Havana', 'America/St_Johns',
    'Australia/Sydney', 'Australia/Lord_Howe', 'Australia/Adelaide', 'Pacific/Auckland', 'Pacific/Chatham', 'Asia/Tehran', 'Asia/Kolkata', 'Asia/Kathmandu', 'Asia/Tokyo',
    'Africa/Cairo', 'Asia/Jerusalem', 'Europe/Chisinau', 'America/Mexico_City', 'UTC'];
  let n = 0; const earlier = [], notFirst = [];
  for (const tz of ZONES) for (const [y, mo] of [[2026, 3], [2026, 4], [2026, 9], [2026, 10], [2026, 11], [2027, 3]]) for (let d = 1; d <= 31; d += 1) {
    if (d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) continue;
    for (const [h, mi] of [[0, 0], [1, 30], [2, 0], [2, 30], [3, 0], [12, 0], [23, 59]]) {
      n++; const want = Date.UTC(y, mo - 1, d, h, mi), t = W._zoneInstant(tz, y, mo, d, h, mi);
      /* Exactly the time asked for when the clock shows it; when it skips
         it, moved forward by the gap (RFC 5545), so never earlier and never
         more than the gap later. */
      const w = wall(tz, t), before = want - (wall(tz, want - 864e5) - (want - 864e5));
      if (w < want || (w !== want && t !== before)) earlier.push(tz + ' ' + y + '-' + mo + '-' + d + ' ' + h + ':' + mi);
      for (const back of [1800e3, 3600e3]) if (wall(tz, t - back) === want) notFirst.push(tz + ' ' + y + '-' + mo + '-' + d + ' ' + h + ':' + mi);
    }
  }
  ok(n > 5000 && earlier.length === 0, n + ' calculations: none runs before its time; one the clock skips moves forward by the gap', earlier.slice(0, 8));
  ok(notFirst.length === 0, 'an hour that repeats runs at its first', notFirst.slice(0, 8));
  const madrid = W._zoneInstant('Europe/Madrid', 2026, 3, 29, 2, 0);
  ok(new Date(madrid).toISOString() === '2026-03-29T01:00:00.000Z', 'Madrid, 29 March 2026, 02:00 runs at 03:00 local', new Date(madrid).toISOString());
  const back = W._zoneInstant('Europe/Madrid', 2026, 10, 25, 2, 30);
  ok(new Date(back).toISOString() === '2026-10-25T00:30:00.000Z', 'and 02:30 on 25 October, which happens twice, runs once, the first time', new Date(back).toISOString());
}

section('D36: the 29th to 31st in short months, the same on the page and the server');
{
  const page = readFileSync(join(ROOT, 'src', 'app', '16-palette-sched.js'), 'utf8');
  const fn = (s, name) => { const i = s.indexOf('function ' + name + '('); let k = s.indexOf('{', i), dep = 0; for (; k < s.length; k++) { if (s[k] === '{') dep++; else if (s[k] === '}' && --dep === 0) break; } return s.slice(i, k + 1); };
  for (const name of ['_zoneParts', '_zoneInstant', '_schedNextAt']) ok(fn(page, name).length > 100 && fn(page, name) === fn(src, name), name + ' is the same text on the page and in the Worker');
  const at = (dom, from, tz) => new Date(W._schedNextAt({ cad: 'monthly', dom, hour: 9, minute: 0, tz, days: [] }, from)).toISOString().slice(0, 10);
  const jan31 = Date.UTC(2027, 0, 31, 12);
  ok(at(31, jan31, 'UTC') === '2027-02-28' && at(30, jan31, 'UTC') === '2027-02-28' && at(29, jan31, 'UTC') === '2027-02-28', 'after 31 January 2027, the 29th, 30th and 31st run on 28 February');
  ok(at(31, Date.UTC(2028, 0, 31, 12), 'UTC') === '2028-02-29', 'in a leap year, on the 29th');
  ok(at(31, Date.UTC(2027, 3, 1), 'UTC') === '2027-04-30' && at(31, Date.UTC(2027, 11, 1), 'UTC') === '2027-12-31', 'April’s 30th, December’s 31st');
  ok(at(31, Date.UTC(2027, 0, 31, 12), 'Asia/Tokyo') === '2027-02-28', 'in another zone too (09:00 Tokyo is 00:00 UTC that day)');
}

report();
done();
