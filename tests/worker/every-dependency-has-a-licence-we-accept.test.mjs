/* EVERY DEPENDENCY HAS A LICENCE WE ACCEPT (Dec 12; research register F095:
   "SBOM and licence check"). docs/SBOM.json is the CycloneDX bill of
   materials written by scripts/sbom.mjs from package-lock.json. Here:
     · it matches the lockfile as committed - a dependency added without
       regenerating it fails;
     · everything that reaches production (runtime dependencies, what the
       build publishes to visitors, the cloud computer's package) has a
       permissive licence - MIT, Apache-2.0, BSD, ISC, 0BSD, CC0, Unlicense;
     · development tooling may also be LGPL, which binds only distribution
       and it is never distributed;
     · nothing anywhere is GPL, AGPL or SSPL, and nothing has no licence. */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { buildSbom, SHIPPED_DEV } from '../../scripts/sbom.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const committed = JSON.parse(readFileSync(join(ROOT, 'docs', 'SBOM.json'), 'utf8'));
const now = buildSbom();
const PERMISSIVE = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'CC0-1.0', 'Unlicense']);
const WEAK = new Set(['LGPL-2.1-only', 'LGPL-2.1-or-later', 'LGPL-3.0-only', 'LGPL-3.0-or-later']);
/* An SPDX expression is acceptable when, reading OR as a choice and AND as
   a requirement, some choice uses only allowed licences. */
const accepts = (expr, allowed) => String(expr || '').split(/\s+OR\s+/).some(alt => alt.replace(/[()]/g, '').split(/\s+AND\s+/).every(l => allowed.has(l.trim())));
const expr = (c) => (c.licenses[0] || {}).expression || '';

section('The bill of materials is current');
ok(JSON.stringify(committed) === JSON.stringify(now), 'docs/SBOM.json matches package-lock.json and cloud/package.json - run node scripts/sbom.mjs after changing a dependency', { committed: committed.components.length, now: now.components.length });
ok(now.bomFormat === 'CycloneDX' && now.specVersion === '1.5' && now.components.every(c => /^pkg:npm\//.test(c.purl) && c.version), 'CycloneDX 1.5, every component with a version and a package URL', now.components.length);
const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'));
ok(now.components.filter(c => c.properties[0].value !== 'cloud/package.json').length === Object.keys(lock.packages).filter(Boolean).length, 'every package in the lockfile is listed');

section('What reaches production is permissive');
{
  const req = now.components.filter(c => c.scope === 'required');
  const bad = req.filter(c => !accepts(expr(c), PERMISSIVE)).map(c => c.name + '@' + c.version + ' ' + expr(c));
  ok(req.length > 10 && bad.length === 0, 'runtime, published and cloud packages: permissive only', bad);
  ok(SHIPPED_DEV.every(n => req.some(c => c.name === n)), 'the dev packages the build publishes to visitors are counted as production', SHIPPED_DEV);
  ok(req.some(c => c.name === '@cloudflare/containers' && expr(c)), 'the cloud computer’s package is listed with its licence', req.find(c => c.name === '@cloudflare/containers'));
}

section('Tooling may be weak copyleft; nothing is strong copyleft or unlicensed');
{
  const all = now.components;
  const strong = all.filter(c => /\b(A?GPL|SSPL)/.test(expr(c).replace(/LGPL/g, ''))).map(c => c.name + ' ' + expr(c));
  const none = all.filter(c => !expr(c)).map(c => c.name + '@' + c.version);
  const devBad = all.filter(c => c.scope === 'excluded' && !accepts(expr(c), new Set([...PERMISSIVE, ...WEAK]))).map(c => c.name + ' ' + expr(c));
  ok(strong.length === 0, 'no GPL, AGPL or SSPL anywhere', strong);
  ok(none.length === 0, 'no package without a licence', none);
  ok(devBad.length === 0, 'development tooling: permissive or LGPL', devBad);
}

section('The policy reads licence expressions correctly');
ok(accepts('MIT OR Apache-2.0', PERMISSIVE) && accepts('Apache-2.0 AND MIT', PERMISSIVE) && !accepts('Apache-2.0 AND LGPL-3.0-or-later', PERMISSIVE) && !accepts('GPL-3.0-only', PERMISSIVE) && accepts('(MIT OR GPL-2.0)', PERMISSIVE), 'OR is a choice, AND is a requirement');

await report('every-dependency-has-a-licence-we-accept');
done();
