/* A LONG ANSWER OPENS WITH ITS CONTENTS (Dec 8; a report with a table of
   contents). Four or more section headings get a list at the top of the
   answer, each a jump to its section; fewer get nothing; heading text is
   text; whoever was reading at the bottom stays there. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp();
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

section('Four headings or more: a contents list');
{
  const r = await page.evaluate(async () => {
    const para = ('A sentence of the report. ').repeat(30);
    const long = ['## Summary', para, '## Findings', para, '### Costs', para, '## <img src=x onerror=alert(1)> Risks', para, '## Next steps', para].join('\n\n');
    const short = ['## One', 'a', '## Two', 'b', '## Three', 'c'].join('\n\n');
    const c = newConvObj('Toc'); c.msgs = [{ r: 'u', c: 'Report' }, { r: 'a', c: long, model: S.model }, { r: 'u', c: 'Short' }, { r: 'a', c: short, model: S.model }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat');
    /* Safari keeps no scroll anchor: what holds the bottom there is AMV, not the engine. */
    document.getElementById('cm').style.overflowAnchor = 'none';
    renderChatMsgs();
    for (let i = 0; i < 50 && !document.querySelector('#cm .ans-toc'); i++) await new Promise(x => setTimeout(x, 100));
    await new Promise(x => setTimeout(x, 100));
    const cm = document.getElementById('cm');
    const atBottom = cm.scrollHeight - cm.scrollTop - cm.clientHeight < 8;
    const [a1, a2] = [...document.querySelectorAll('#cm .mb.ai')];
    const nav = a1.querySelector(':scope > .ans-toc');
    const items = nav ? [...nav.querySelectorAll('.ans-toc-i')] : [];
    const out = { first: a1.firstElementChild === nav, items: items.map(b => b.textContent), sub: items.map(b => b.classList.contains('sub')), img: !!nav?.querySelector('img'),
                  label: nav?.getAttribute('aria-label'), shortToc: !!a2.querySelector('.ans-toc'), atBottom };
    const target = [...a1.querySelectorAll('h2')].find(h => h.textContent === 'Next steps');
    items[items.length - 1].click(); await new Promise(x => setTimeout(x, 900));
    const tr = target.getBoundingClientRect(), cr = cm.getBoundingClientRect();
    out.jumped = tr.top >= cr.top - 2 && tr.top < cr.top + cr.height / 3;
    renderChatMsgs(); await new Promise(x => setTimeout(x, 300));
    out.once = document.querySelectorAll('#cm .mb.ai')[0].querySelectorAll('.ans-toc').length;
    return out;
  });
  ok(r.first && r.label === 'Contents', 'the list opens the answer, named for a screen reader', r);
  ok(r.items.join('|') === 'Summary|Findings|Costs|<img src=x onerror=alert(1)> Risks|Next steps' && !r.img, 'every heading in order, a heading holding markup as text', r.items);
  ok(r.sub.join() === 'false,false,true,false,false', 'a sub-heading indented under its section', r.sub);
  ok(!r.shortToc, 'three headings: no list', r.shortToc);
  ok(r.atBottom, 'the reader at the bottom stays at the bottom', r.atBottom);
  ok(r.jumped, 'an entry jumps to its section', r.jumped);
  ok(r.once === 1, 'one list after a redraw, not two', r.once);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-long-answer-opens-with-its-contents') > 0) process.exitCode = 1;
done();
