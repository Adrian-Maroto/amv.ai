/* A LISTING FITS WHERE IT WILL BE POSTED (DETAILS 435, "Product description").

   A product description is written for somewhere - an Etsy shop, eBay, a
   Google Shopping feed - and each has hard limits. A model cannot count its
   own characters reliably, so the page counts: every field against the
   platform's own documented limit, anything over shown over and by how much,
   never cut. Where the limit is not settled (Amazon's title, which depends on
   the category and changed in 2025), no number is claimed.

   Limits, from each platform's own documentation, read Dec 8 2026 (the row in
   docs/RESEARCH.md): eBay title 80; Etsy title 140, 13 tags of up to 20
   characters, letters, numbers and spaces; Google Merchant Center title 150,
   description 5,000. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { readFileSync } from 'node:fs';

const x = (n) => 'x'.repeat(n);
const fits = { platform: 'etsy', product: 'Mug', listing_title: 'Hand-thrown stoneware mug, speckled glaze, 12 oz',
  bullets: ['Holds 12 oz', 'Dishwasher safe'], description: 'Thrown by hand in small batches.\nEach one differs a little.',
  tags: ['stoneware mug', 'gift for her', "potter's mug"] };
const over = { platform: 'etsy', listing_title: x(152), description: 'Short.',
  tags: ['ok tag', 'a tag that is far too long', '#hashtag', ...Array.from({ length: 11 }, (_, i) => 'tag ' + i)] };
const ebay = { platform: 'ebay', listing_title: 'Vintage Leica M3 rangefinder camera body, serviced, with original strap and case' };
const google = { platform: 'google', listing_title: 'Ceramic mug', description: x(5003) };
const amazon = { platform: 'amazon', listing_title: 'Stainless steel water bottle, 1 litre, keeps drinks cold for 24 hours' };
const general = { listing_title: 'A lamp', description: 'Warm light.' };

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
const drawn = await page.evaluate(async (specs) => {
  const c = newConvObj('Listings');
  c.msgs = [{ r: 'u', c: 'Listings' }, { r: 'a', c: specs.map(s => '```listing\n' + JSON.stringify(s) + '\n```').join('\n\nNext.\n\n'), model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 200 && document.querySelectorAll('#cm .gui-lazy[data-kind="listing"][data-done]').length < specs.length; i++) await new Promise(r => setTimeout(r, 100));
  return document.querySelectorAll('#cm .gui-lazy[data-kind="listing"][data-done]').length;
}, [fits, over, ebay, google, amazon, general]);
const read = (n) => page.evaluate((n) => {
  const r = document.querySelectorAll('#cm .gui-lazy[data-kind="listing"]')[n];
  return { for: (r.querySelector('.pc-ls-for') || {}).textContent,
    fields: [...r.querySelectorAll('.pc-ls-f')].map(f => ({ label: f.querySelector('.pc-ls-l').textContent, count: (f.querySelector('.pc-ls-n') || {}).textContent || '', over: !!f.querySelector('.pc-ls-n.over'), text: (f.querySelector('.pc-ls-t') || {}).textContent || '' })),
    tags: [...r.querySelectorAll('.pc-ls-tag')].map(t => ({ t: t.textContent, over: t.classList.contains('over') })),
    status: r.querySelector('.pc-ls-st').textContent, cls: r.querySelector('.pc-ls-st').className };
}, n);

section('A listing for Etsy is counted against Etsy’s limits');
ok(drawn === 6, 'every listing is drawn', drawn);
const a = await read(0);
ok(a.for === 'For Etsy', 'it says which platform it is for', a.for);
const t = a.fields.find(f => f.label === 'Title');
ok(t && t.count === Array.from(fits.listing_title).length + ' / 140' && !t.over, 'the title shows its length against Etsy’s 140', t);
ok(a.fields.some(f => f.label === 'Key points') && a.fields.some(f => f.label === 'Description' && /Each one differs/.test(f.text)), 'key points and the description are there, as written');
ok(a.fields.find(f => f.label === 'Tags').count === '3 / 13' && a.tags.every(x => !x.over), 'tags are counted against Etsy’s 13, an apostrophe inside a tag is fine', a.tags);
ok(/^Fits Etsy’s limits\.$/.test(a.status) && /ok/.test(a.cls), 'and it says plainly that it fits', a.status);

section('Anything over is shown over, by how much, and never cut');
const b = await read(1);
const bt = b.fields.find(f => f.label === 'Title');
ok(bt.over && bt.count === '152 / 140 · 12 over' && bt.text.length === 152, 'a long title keeps every character and says 12 over', bt.count);
ok(b.fields.find(f => f.label === 'Tags').count === '14 / 13', 'fourteen tags are counted against thirteen');
ok(b.tags.find(x => x.t === 'a tag that is far too long').over && b.tags.find(x => x.t === '#hashtag').over && !b.tags.find(x => x.t === 'ok tag').over, 'a tag over 20 characters and one with a symbol are marked; a good one is not', b.tags.slice(0, 3));
ok(/Not ready for Etsy:/.test(b.status) && /Title is 12 characters over Etsy’s 140/.test(b.status) && /14 tags - Etsy takes 13/.test(b.status)
  && /Tag “a tag that is far too long” is 26 characters - Etsy takes 20/.test(b.status) && /Tag “#hashtag” has characters Etsy does not take/.test(b.status), 'and every problem is listed by name', b.status);

section('Each platform’s own limits');
const e = await read(2);
ok(e.for === 'For eBay' && e.fields[0].count === '80 / 80' && /Fits eBay’s limits/.test(e.status), 'eBay: a title of exactly 80 fits', e);
const g = await read(3);
ok(g.fields.find(f => f.label === 'Description').count === '5003 / 5000 · 3 over' && /Not ready for Google Merchant Center/.test(g.status), 'Google: a description over 5,000 is three over', g.fields.map(f => f.count));
const am = await read(4);
ok(am.fields[0].count === '69 characters' && /depends on the category and changed in 2025/.test(am.status) && !/Fits/.test(am.status), 'Amazon: the length is shown, no limit is claimed, and the person is told where to check', am);
const gn = await read(5);
ok(gn.for === 'Product listing' && /No platform was named, so no limits are checked\./.test(gn.status), 'no platform: nothing is claimed either way', gn);

section('Each field can be copied as it is');
const copied = await page.evaluate(async () => {
  const r = document.querySelectorAll('#cm .gui-lazy[data-kind="listing"]')[0];
  const got = []; const real = navigator.clipboard.writeText.bind(navigator.clipboard);
  navigator.clipboard.writeText = (t) => { got.push(t); return Promise.resolve(); };
  r.querySelector('.pc-ls-f .pc-ls-c').click();
  [...r.querySelectorAll('button')].find(b => b.textContent === 'Copy all').click();
  await new Promise(x => setTimeout(x, 50));
  const label = r.querySelector('.pc-ls-f .pc-ls-c').textContent;
  navigator.clipboard.writeText = real; return { got, label };
});
ok(copied.got[0] === fits.listing_title, 'Copy takes the title exactly', copied.got[0]);
ok(copied.got[1] === [fits.listing_title, '• Holds 12 oz\n• Dishwasher safe', fits.description, fits.tags.join(', ')].join('\n\n'), 'Copy all takes every field in order', copied.got[1]);
ok(copied.label === 'Copied', 'and says it copied', copied.label);

section('The engine is told how, with an example that parses');
/* The instructions carry their examples escaped, as every piece's example is. */
const ex = await page.evaluate(async () => { const m = /```listing\\n([\s\S]*?)\\n```/.exec(await _sysWorkspace()); try { return JSON.parse(m[1].replace(/\\"/g, '"')); } catch (e) { return String(m && m[1]); } });
ok(ex && ex.platform === 'etsy' && ex.listing_title && Array.isArray(ex.tags), 'the example in the instructions is valid', ex);
const sys = readFileSync(new URL('../../src/prompt/workspace-prompt.js', import.meta.url), 'utf8');
ok(/never claim a count yourself/.test(sys) && /Describe only what they told you about the product/.test(sys), 'it is told the page counts, and to invent nothing about the product');
const reg = readFileSync(new URL('../../docs/RESEARCH.md', import.meta.url), 'utf8');
ok(/Product listing limits/.test(reg), 'the limits have their row in the research register');

ok(errors.length === 0, 'no console errors along the way', errors);
if (report('a-listing-fits-where-it-will-be-posted') > 0) process.exitCode = 1;
done();
