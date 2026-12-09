/* A SOURCE SAYS WHAT KIND OF SITE IT IS - AND ONLY WHEN ITS ADDRESS SAYS SO.

   Audit #28: a research answer lists its sources, and a person reading it
   should be able to tell a government page from a forum post at a glance.
   AMV labels each source by the kind of site it is - Official, Academic,
   Documentation, Reference, Community, News - told from its address, which
   is all it can honestly know without reading the page, and the label says
   so. Run in the real page against its own functions:

   - the address decides, and only an exact suffix counts: gov.example.com
     is not a government, notreuters.com is not Reuters;
   - an address that matches nothing gets no label, never a guess;
   - the research panel shows the label on the source and says, on hover,
     how it was decided;
   - a finished answer shows the picture each cited page chose for itself
     (audit #27), fetched through AMV's server, and drops a card whose
     picture does not arrive. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ user: { name: 'Kim', email: 'kim@example.com', ini: 'K' }, tab: 'chat' });
const { page } = app;

section('The kind of site, from its address');
{
  const r = await page.evaluate(() => Object.fromEntries([
    'irs.gov', 'gov.uk', 'service-public.gouv.fr', 'canada.gc.ca', 'who.int',
    'mit.edu', 'ox.ac.uk', 'arxiv.org', 'ncbi.nlm.nih.gov',
    'docs.python.org', 'developer.mozilla.org', 'requests.readthedocs.io',
    'en.wikipedia.org',
    'reddit.com', 'old.reddit.com', 'stackoverflow.com',
    'reuters.com', 'bbc.co.uk',
    'gov.example.com', 'notreuters.com', 'reddit.com.evil.io', 'my-edu-site.com', 'example.com', '',
  ].map(h => [h, _rsKind(h)])));
  ok(['irs.gov', 'gov.uk', 'service-public.gouv.fr', 'canada.gc.ca', 'who.int'].every(h => r[h] === 'official'), 'governments and international bodies are Official', r);
  ok(['mit.edu', 'ox.ac.uk', 'arxiv.org', 'ncbi.nlm.nih.gov'].every(h => r[h] === 'academic'), 'universities and journals are Academic', r);
  ok(['docs.python.org', 'developer.mozilla.org', 'requests.readthedocs.io'].every(h => r[h] === 'docs'), 'documentation sites are Documentation', r);
  ok(r['en.wikipedia.org'] === 'reference', 'an encyclopedia is Reference', r['en.wikipedia.org']);
  ok(['reddit.com', 'old.reddit.com', 'stackoverflow.com'].every(h => r[h] === 'community'), 'forums are Community', r);
  ok(r['reuters.com'] === 'news' && r['bbc.co.uk'] === 'news', 'newsrooms are News', r);
  ok(['gov.example.com', 'notreuters.com', 'reddit.com.evil.io', 'my-edu-site.com'].every(h => r[h] === ''), 'a look-alike address gets no label - only an exact suffix counts', r);
  ok(r['example.com'] === '' && r[''] === '', 'and an ordinary site gets none, rather than a guess', r);
}

section('The research panel shows it, and says how it was decided');
{
  const html = await page.evaluate(() => {
    const st = { searches: 1, trail: [{ q: 'tax deadline', n: 3, hosts: [] }], cited: new Set(['https://www.irs.gov/filing']),
      sources: new Map([
        ['https://www.irs.gov/filing', { url: 'https://www.irs.gov/filing', title: 'When to file' }],
        ['https://old.reddit.com/r/tax/x', { url: 'https://old.reddit.com/r/tax/x', title: 'Thread' }],
        ['https://example.com/a', { url: 'https://example.com/a', title: 'A blog' }]]) };
    const d = document.createElement('div'); d.innerHTML = _buildResearchPanel(st, true);
    return [...d.querySelectorAll('.rsrc-chip')].map(a => ({ text: a.textContent, title: a.title, kind: (a.querySelector('.rsrc-kind') || {}).textContent || '' }));
  });
  const irs = html.find(c => /irs\.gov/.test(c.text)) || {}, red = html.find(c => /reddit/.test(c.text)) || {}, ex = html.find(c => /example\.com/.test(c.text)) || {};
  ok(irs.kind === 'Official' && red.kind === 'Community', 'each labelled source shows its kind', html);
  ok(ex.kind === '', 'an unlabelled one shows nothing', ex);
  ok(/by its address/.test(irs.title) && /cited in the answer/.test(irs.title), 'and on hover it says the label comes from the address, beside whether it was cited', irs.title);
}

section('A finished answer shows the picture each cited page chose, fetched through AMV');
{
  const r = await page.evaluate(async () => {
    const was = AMV_API.base;
    AMV_API.base = location.origin + '/api-test';
    const mk = (n) => new Map(Array.from({ length: n }, (_, i) => ['https://site' + i + '.example.com/p', { url: 'https://site' + i + '.example.com/p', title: 'Page ' + i }]));
    const st = { searches: 2, trail: [], sources: mk(7), cited: new Set(['https://site0.example.com/p', 'https://site1.example.com/p', 'https://site2.example.com/p', 'https://site3.example.com/p', 'https://site5.example.com/p']) };
    const live = document.createElement('div'); live.innerHTML = _buildResearchPanel(st, false);
    const d = document.createElement('div'); d.innerHTML = _buildResearchPanel(st, true);
    const cards = [...d.querySelectorAll('.rsrc-card')].map(a => ({ href: a.getAttribute('href'), src: a.querySelector('img').getAttribute('src'), ref: a.querySelector('img').getAttribute('referrerpolicy') }));
    /* In the page: the test server has no such route, so every picture fails and its card must go.
       A finished panel is folded (Dec 9); its pictures load when it is opened, as a person opens it. */
    document.body.appendChild(d); d.querySelector('details.rsrc-fold').open = true;
    for (let i = 0; i < 60 && d.querySelector('.rsrc-card'); i++) await new Promise(res => setTimeout(res, 100));
    const left = d.querySelectorAll('.rsrc-card').length;
    d.remove(); AMV_API.base = was;
    return { liveCards: live.querySelectorAll('.rsrc-card').length, cards, left };
  });
  ok(r.liveCards === 0, 'nothing while the research is still running', r.liveCards);
  ok(r.cards.length === 4, 'at most four, from the cited sources only', r.cards.map(c => c.href));
  ok(r.cards.every(c => /\/api-test\/v1\/source-preview\?url=https%3A%2F%2Fsite[0-35]\.example\.com%2Fp$/.test(c.src)), 'each picture comes from AMV’s own server, never from the site', r.cards.map(c => c.src));
  ok(r.cards.every(c => c.ref === 'no-referrer'), 'and sends no referrer', r.cards.map(c => c.ref));
  ok(r.left === 0, 'a card whose picture does not arrive is removed, not left as an empty frame', r.left);
}

section('One picture missing: the source keeps its name and its link (eval CHAT-E26)');
{
  /* One preview arrives (a real 1x1 PNG), one does not, and no site icon
     arrives at all. */
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  await page.route('**/api-e26/v1/source-preview?*', r => /good\.example\.com/.test(decodeURIComponent(r.request().url()))
    ? r.fulfill({ status: 200, contentType: 'image/png', body: PNG }) : r.fulfill({ status: 404, body: '' }));
  await page.route('**/api-e26/v1/site-icon?*', r => r.fulfill({ status: 404, body: '' }));
  const r = await page.evaluate(async () => {
    const was = AMV_API.base; AMV_API.base = location.origin + '/api-e26';
    const st = { searches: 1, trail: [], cited: new Set(['https://good.example.com/a', 'https://gone.example.com/b']), sources: new Map([
      ['https://good.example.com/a', { url: 'https://good.example.com/a', title: 'Good page' }],
      ['https://gone.example.com/b', { url: 'https://gone.example.com/b', title: 'Page whose picture fails' }]]) };
    const d = document.createElement('div'); d.innerHTML = _buildResearchPanel(st, true); document.body.appendChild(d); d.querySelector('details.rsrc-fold').open = true;
    for (let i = 0; i < 60 && d.querySelectorAll('.rsrc-card').length > 1; i++) await new Promise(res => setTimeout(res, 100));
    await new Promise(res => setTimeout(res, 300));
    const cards = [...d.querySelectorAll('.rsrc-card')].map(a => ({ href: a.getAttribute('href'), alt: a.querySelector('img').getAttribute('alt'), text: a.textContent }));
    const chips = [...d.querySelectorAll('.rsrc-chip')].map(a => ({ href: a.getAttribute('href'), text: a.textContent.trim(), letter: (a.querySelector('.rsrc-fav') || {}).textContent || '' }));
    d.remove(); AMV_API.base = was;
    return { cards, chips };
  });
  ok(r.cards.length === 1 && r.cards[0].href === 'https://good.example.com/a', 'the picture that arrived keeps its card; the one that failed is gone', r.cards);
  ok(r.cards.length === 1 && /Good page/.test(r.cards[0].text) && /good\.example\.com/.test(r.cards[0].text) && r.cards[0].alt === '',
     'the card names its page and site in words; the picture is the page’s own, not presented as something else', r.cards);
  const gone = r.chips.find(c => c.href === 'https://gone.example.com/b');
  ok(gone && /gone\.example\.com/.test(gone.text), 'the source whose picture failed is still listed, with its address and link', r.chips);
  ok(r.chips.length === 2 && r.chips.every(c => /^[A-Z]/.test(c.letter)), 'with no site icons at all, each source shows its initial instead', r.chips);
}

ok(app.errors.length === 0, 'no JavaScript errors', app.errors.slice(0, 3));
await app.close();
if (report('a-source-says-what-kind-of-site-it-is') > 0) process.exitCode = 1;
done();
