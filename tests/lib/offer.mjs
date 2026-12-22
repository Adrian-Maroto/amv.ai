/* WHAT A DEPLOYMENT OFFERS ON CONNECTIONS, FOR A SUITE.

   Connections draws what the server says is set up here and not switched off
   (src/worker/09c-connection-registry.js). A suite that stubs the server still
   has to say what that is, and it says it with the Worker's own connOffered()
   for a deployment with every provider's keys - so a suite can never offer a
   record the server would not. By name to keep a screen small, '*' for all; 'mail'
   and 'bank' are AMV's own two ways in (connOwnOffered). */
import { readFileSync, writeFileSync, mkdirSync, unlinkSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
let _mod = null;
async function worker(){
  if (_mod) return _mod;
  const dir = join(ROOT, 'tests/e2e/.build');
  mkdirSync(dir, { recursive: true });
  const h = join(dir, 'offer.' + process.pid + '.harness.mjs');
  writeFileSync(h, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { connOffered, connOwnOffered, CONN_PROVIDERS };\n');
  try { _mod = await import(h + '?t=' + Date.now()); } finally { try { unlinkSync(h); } catch (e) {} }
  return _mod;
}
/* What a deployment with everything set up has: a key to seal sign-ins with and one for
   mail passwords, an address to come back to, every provider's app and a bank-data account. */
export async function deploymentEnv(){
  const w = await worker();
  const env = { CONNECT_KEY: 'k'.repeat(44), APP_URL: 'https://amv.test', MAIL_CRED_KEY: 'suite-only-7Qm2xV9cRt4LpZ8w', FINANCE_CLIENT_ID: 'id', FINANCE_SECRET: 'secret' };
  for (const p of Object.values(w.CONN_PROVIDERS)) { env[p.idEnv] = 'id'; env[p.secretEnv] = 'secret'; }
  return env;
}
const OWN = ['mail', 'bank'];
/* What publicConfig sends as `connect` there, or only the ones named. */
export async function offered(ids){
  const all = (await worker()).connOffered(await deploymentEnv());
  if (ids === '*') return all;
  const want = String(ids).split(',').map(x => x.trim()).filter(x => x && !OWN.includes(x)), got = all.filter(r => want.includes(r.id));
  if (got.length !== want.length) throw new Error('not a connection the server knows: ' + want.filter(w => !got.some(r => r.id === w)).join(', '));
  return got;
}
/* Hand it to a page, as if its public config had just said so. `listed` is whether the
   services of the long list can be connected too (publicConfig.connectListed). */
export async function offerOnPage(page, ids, listed){
  const list = await offered(ids), own = (await worker()).connOwnOffered(await deploymentEnv()).filter(w => ids === '*' || String(ids).split(',').includes(w));
  await page.evaluate(([l, more, ways]) => { _CONN_OFFER = l; _CONN_LISTED = more; _CONN_OWN = ways; }, [list, listed === true, own]);
  return list;
}
