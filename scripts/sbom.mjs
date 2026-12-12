/* THE SOFTWARE BILL OF MATERIALS (Dec 12, research F095).

   Writes docs/SBOM.json - CycloneDX 1.5, from package-lock.json - listing
   every package AMV installs with its exact version, package URL, licence,
   and whether it reaches production:
     · "required": runtime dependencies (the Worker bundles them) and the
       packages the build publishes to visitors (KaTeX);
     · "excluded": development tooling - tests, build, deploy - that never
       leaves the developer's machine or CI.
   The cloud computer's own package (cloud/package.json) has no lockfile;
   its pins are listed as declared, and marked so.

   Deterministic (no timestamps), so `node scripts/sbom.mjs --check` can say
   whether the committed file still matches the lockfile. The licence policy
   is enforced by tests/worker/every-dependency-has-a-licence-we-accept. */
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
/* Development dependencies that the build nonetheless publishes to visitors. */
export const SHIPPED_DEV = ['katex'];
/* Packages with no lockfile entry (cloud/package.json), with the licence as
   the registry states it for that exact version, and when it was read. */
export const DECLARED = { '@cloudflare/containers@0.3.7': { license: 'MIT OR Apache-2.0', source: 'npm registry, read 2026-12-12; it has no dependencies of its own' } };

export function buildSbom(){
  const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'));
  const comps = [];
  for (const [path, p] of Object.entries(lock.packages || {})) {
    if (!path) continue;
    const name = path.replace(/^.*node_modules\//, '');
    const shipped = !p.dev || SHIPPED_DEV.includes(name);
    comps.push({ type: 'library', name, version: p.version || '',
      purl: 'pkg:npm/' + name.replace(/^@/, '%40') + '@' + (p.version || ''),
      scope: shipped ? 'required' : 'excluded',
      licenses: p.license ? [{ expression: String(p.license) }] : [],
      properties: [{ name: 'amv:path', value: path }].concat(p.optional ? [{ name: 'amv:optional', value: 'true' }] : []) });
  }
  let cloud = {};
  try { cloud = JSON.parse(readFileSync(join(ROOT, 'cloud', 'package.json'), 'utf8')).dependencies || {}; } catch (e) { cloud = {}; }
  for (const [name, version] of Object.entries(cloud)) {
    comps.push({ type: 'library', name, version: String(version), purl: 'pkg:npm/' + name.replace(/^@/, '%40') + '@' + version,
      scope: 'required', licenses: DECLARED[name + '@' + version] ? [{ expression: DECLARED[name + '@' + version].license }] : [],
      properties: [{ name: 'amv:path', value: 'cloud/package.json' }, { name: 'amv:declared-only', value: DECLARED[name + '@' + version] ? DECLARED[name + '@' + version].source : 'no lockfile, and no licence recorded for this version' }] });
  }
  comps.sort((a, b) => (a.name + '@' + a.version + a.properties[0].value).localeCompare(b.name + '@' + b.version + b.properties[0].value));
  return { bomFormat: 'CycloneDX', specVersion: '1.5', version: 1,
    metadata: { component: { type: 'application', name: 'amv', version: JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version || '' } },
    components: comps };
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const text = JSON.stringify(buildSbom(), null, 1) + '\n';
  const out = join(ROOT, 'docs', 'SBOM.json');
  if (process.argv.includes('--check')) {
    let now = ''; try { now = readFileSync(out, 'utf8'); } catch (e) {}
    if (now !== text) { console.error('docs/SBOM.json does not match package-lock.json - run node scripts/sbom.mjs'); process.exit(1); }
    console.log('docs/SBOM.json matches package-lock.json');
  } else { writeFileSync(out, text); console.log('wrote docs/SBOM.json (' + buildSbom().components.length + ' components)'); }
}
