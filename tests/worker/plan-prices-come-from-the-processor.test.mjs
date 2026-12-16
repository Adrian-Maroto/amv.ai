/* PLAN PRICES COME FROM THE PROCESSOR (Build 23 audit B23-31).

   Public config publishes each configured plan price as Stripe holds it -
   amount in minor units and currency - so the plan page quotes what will be
   charged. A price whose interval does not match its cadence is not
   published, Stripe is asked once and the answer kept for six hours, and
   with Stripe unreachable nothing is published (the page then says the
   price is shown at checkout). The price ids are never sent. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(__dir, '..', '..', 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'planprices.harness.mjs');
writeFileSync(harness, src + '\nexport { publicConfig };\n');
const W = await import(harness + '?t=' + Date.now());

const mkEnv = () => { const m = new Map(); return {
  STRIPE_SECRET_KEY: 'sk_test', STRIPE_PRICE_PRO: 'price_pro_m', STRIPE_PRICE_PRO_YEAR: 'price_pro_y', STRIPE_PRICE_ELITE: 'price_elite_m',
  AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, String(v)); }, async delete(k) { m.delete(k); }, async list() { return { keys: [], list_complete: true }; } },
}; };
let asked = 0, DOWN = false;
const STRIPE = { price_pro_m: { unit_amount: 1500, currency: 'usd', recurring: { interval: 'month' } },
                 price_pro_y: { unit_amount: 15000, currency: 'usd', recurring: { interval: 'year' } },
                 price_elite_m: { unit_amount: 7500, currency: 'EUR', recurring: { interval: 'year' } } };   // wrong interval
globalThis.fetch = async (url) => {
  const m = String(url).match(/api\.stripe\.com\/v1\/prices\/(.+)$/);
  if (m) { asked++; if (DOWN) return new Response('{}', { status: 503 }); const p = STRIPE[decodeURIComponent(m[1])]; return p ? new Response(JSON.stringify(p), { status: 200 }) : new Response('{}', { status: 404 }); }
  return new Response('{}', { status: 200 });
};
const cfg = async (env) => (await W.publicConfig(new Request('https://api.amv.test/v1/public-config', { headers: { 'CF-Connecting-IP': '9.9.9.' + Math.floor(Math.random() * 200) } }), env)).json();

section('Each plan price, as Stripe holds it');
{
  const env = mkEnv(); asked = 0;
  const d = await cfg(env);
  ok(JSON.stringify(d.planPrices) === JSON.stringify({ pro: { month: { amount: 1500, currency: 'usd', exp: 2 }, year: { amount: 15000, currency: 'usd', exp: 2 } } }), 'Pro monthly and yearly are published in minor units, with the currency and how many decimals it carries', d.planPrices);
  ok(!JSON.stringify(d).includes('price_pro'), 'no price id is sent', JSON.stringify(d).slice(0, 120));
  ok(!(d.planPrices.elite), 'a price whose interval does not match its cadence is left out', d.planPrices);
  const before = asked; await cfg(env);
  ok(asked === before, 'the next read comes from the six-hour copy, not Stripe', { before, after: asked });
}
section('Stripe unreachable: nothing invented');
{
  const env = mkEnv(); DOWN = true;
  const d = await cfg(env); DOWN = false;
  ok(d.ok && !d.planPrices, 'no prices are published, and the config still answers', d);
}
section('Build 24 audit A25, A26, A29: only a price that can be quoted as it is');
{
  const env = mkEnv();
  env.STRIPE_PRICE_PRO = 'p_jpy'; env.STRIPE_PRICE_PRO_YEAR = 'p_null'; env.STRIPE_PRICE_ELITE = 'p_quarter'; env.STRIPE_PRICE_ELITE_YEAR = 'p_archived';
  env.STRIPE_PRICE_ULTRA = 'p_tiered'; env.STRIPE_PRICE_ULTRA_YEAR = 'p_odd';
  Object.assign(STRIPE, {
    p_jpy: { active: true, unit_amount: 2000, currency: 'jpy', type: 'recurring', billing_scheme: 'per_unit', recurring: { interval: 'month', interval_count: 1 } },
    p_null: { active: true, unit_amount: null, currency: 'usd', type: 'recurring', recurring: { interval: 'year', interval_count: 1 } },
    p_quarter: { active: true, unit_amount: 4000, currency: 'usd', type: 'recurring', recurring: { interval: 'month', interval_count: 3 } },
    p_archived: { active: false, unit_amount: 90000, currency: 'usd', type: 'recurring', recurring: { interval: 'year', interval_count: 1 } },
    p_tiered: { active: true, unit_amount: null, billing_scheme: 'tiered', currency: 'usd', type: 'recurring', recurring: { interval: 'month', interval_count: 1 } },
    p_odd: { active: true, unit_amount: 500, currency: 'xyz', type: 'recurring', recurring: { interval: 'year', interval_count: 1 } },
  });
  const d = await cfg(env);
  ok(d.planPrices && d.planPrices.pro && JSON.stringify(d.planPrices.pro.month) === JSON.stringify({ amount: 2000, currency: 'jpy', exp: 0 }), '2000 yen is published as 2000 with no decimals - ¥2,000, not ¥20 (A25)', d.planPrices && d.planPrices.pro);
  ok(!(d.planPrices && d.planPrices.pro && d.planPrices.pro.year), 'a price with no amount is not published as free (A26)', d.planPrices);
  ok(!(d.planPrices && d.planPrices.elite), 'a quarterly price is not quoted as monthly, an archived one not at all (A29)', d.planPrices && d.planPrices.elite);
  ok(!(d.planPrices && d.planPrices.ultra), 'a tiered price and a currency AMV does not know are left to checkout', d.planPrices && d.planPrices.ultra);
}

section('Build 24 audit A66: the prices are read together, and one refresh is shared');
{
  const realFetch = globalThis.fetch; let inflight = 0, peak = 0, calls = 0;
  globalThis.fetch = async (url) => { calls++; inflight++; peak = Math.max(peak, inflight); await new Promise(r => setTimeout(r, 100)); inflight--; return realFetch(url); };
  const env = mkEnv(); env.STRIPE_PRICE_ELITE_YEAR = 'price_pro_y'; env.STRIPE_PRICE_ULTRA = 'price_pro_m'; env.STRIPE_PRICE_ULTRA_YEAR = 'price_pro_y';
  const t0 = Date.now(); await Promise.all([cfg(env), cfg(env)]); const took = Date.now() - t0;
  globalThis.fetch = realFetch;
  ok(peak >= 4 && took < 400, 'six lookups overlap: ' + took + 'ms, at most ' + peak + ' at once', { peak, took });
  ok(calls === 6, 'and two pages asking at once share one refresh (' + calls + ' calls for six prices)', calls);
}
section('Build 24 audit A67: a plan moved to a new price is quoted at once');
{
  const env = mkEnv(); await cfg(env);
  STRIPE.price_pro_m2 = { unit_amount: 2600, currency: 'usd', recurring: { interval: 'month' } };
  env.STRIPE_PRICE_PRO = 'price_pro_m2';
  const d = await cfg(env);
  ok(d.planPrices && d.planPrices.pro.month.amount === 2600, 'the new $26 price is quoted, not the cached $15', d.planPrices && d.planPrices.pro);
}

if (report('plan-prices-come-from-the-processor') > 0) process.exitCode = 1;
done();
