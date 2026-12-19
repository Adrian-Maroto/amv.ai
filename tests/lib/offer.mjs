/* WHAT A DEPLOYMENT OFFERS ON CONNECTIONS, FOR A SUITE (Build 26 audit A009).

   Connections draws only what the server's register offers - configured AND
   tested on this deployment (src/worker/09c-connection-registry.js). A suite
   that stubs the server still has to say what is offered, and it says it the
   way a deployment does: by the ids in CONNECT_VERIFIED. The list handed to
   the page is the Worker's own connOffered() for that setting, so a suite can
   never offer a record the server would not. */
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
  writeFileSync(h, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { connOffered, CONN_REGISTRY, CONN_PROVIDERS, REMOTE_APPS };\n');
  try { _mod = await import(h + '?t=' + Date.now()); } finally { try { unlinkSync(h); } catch (e) {} }
  return _mod;
}
/* Every provider configured, as a fully set-up deployment would be. */
export async function deploymentEnv(verified){
  const w = await worker();
  const env = { CONNECT_KEY: 'k'.repeat(44), CONNECT_VERIFIED: verified };
  for (const p of Object.values(w.CONN_PROVIDERS)) { env[p.idEnv] = 'id'; env[p.secretEnv] = 'secret'; }
  return env;
}
/* What publicConfig sends as `connect` for these verified ids. */
export async function offered(verified){
  const w = await worker();
  return w.connOffered(await deploymentEnv(verified));
}
/* Every id the register knows, tested - for a suite about the screen, not about
   which are offered. */
export async function allIds(){
  const w = await worker();
  return Object.keys(w.CONN_REGISTRY).concat(Object.keys(w.REMOTE_APPS).map(s => 'r:' + s)).join(',');
}
/* Hand the list to a page, as if its public config had just said so. */
export async function offerOnPage(page, verified){
  const list = await offered(verified === '*' ? await allIds() : verified);
  await page.evaluate((l) => { _CONN_OFFER = l; }, list);
  return list;
}
