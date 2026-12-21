/* VS CODE HELP LIVES IN CODE (Build 26 audit A019, A021, A022).

   VS Code was a Set up card on Connections, which made a download, a key and
   a computer look like an account sign-in. It is not one: there is no pairing
   AMV can read back (A020 stays open until there is). So:
     - Connections has no VS Code card, even with every id offered;
     - Coding's More menu opens the help, where the extension, its key and the
       folder-on-your-computer road are explained;
     - the help's close button is inside its panel, 44px, at 320, 390 and
       1440 - it used to sit against the window, 434px past the panel's edge;
     - the panel gives its contents 16px on a phone and 24px on a desktop;
     - nobody is told to install a package AMV does not own, and nothing says
       there is no extension. */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const app = await bootApp({ tab: 'chat', user: { name: 'V', email: 'v@x.com', ini: 'V' } });
const { page, errors } = app;

section('Connections has no VS Code card');
{
  await offerOnPage(page, '*');
  await page.evaluate(() => setTab('integrations'));
  await page.waitForSelector('#int-catalog', { timeout: 15000 });
  const r = await page.evaluate(() => ({ use: !!document.querySelector('#int-catalog [data-int-use="vscode"]'), named: [...document.querySelectorAll('#int-catalog .int-name')].some(n => /VS Code/.test(n.textContent)) }));
  ok(!r.use && !r.named, 'no Set up, no VS Code row', r);
}

section('Coding’s More menu opens the help');
{
  await page.evaluate(() => _wsLibrary('script'));
  await page.waitForSelector('#ws-side [data-ws="more"]', { timeout: 15000 });
  await page.click('#ws-side [data-ws="more"]');
  const item = await page.evaluate(() => [...document.querySelectorAll('.ws-menu [role="menuitem"]')].map(b => b.textContent.trim()));
  ok(item.includes('AMV in VS Code'), 'More lists AMV in VS Code', item);
  await page.evaluate(() => [...document.querySelectorAll('.ws-menu [role="menuitem"]')].find(b => b.textContent.trim() === 'AMV in VS Code').click());
  await page.waitForSelector('#vsc-bg', { timeout: 10000 });
  const t = await page.textContent('#vsc-bg');
  ok(/Download the extension/.test(t) && /Connect your computer/.test(t), 'it offers the real extension, and the whole folder through your computer', t.slice(0, 120));
  ok(!/@amv\/cli|npm install|amv code \./.test(t), 'no install command for a package AMV does not own', t.slice(0, 120));
}

section('The close button is inside the panel, and the panel has room');
for (const [w, h, pad] of [[320, 568, 16], [390, 844, 16], [1440, 900, 24]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => { document.getElementById('ovr').innerHTML = ''; return _devConnectVSCode(); });
  await page.waitForSelector('#vsc-x', { timeout: 10000 });
  await page.waitForTimeout(500);   // past the opening animation, which scales the panel
  const g = await page.evaluate(() => {
    const d = document.querySelector('#vsc-bg [role="dialog"]').getBoundingClientRect(), x = document.getElementById('vsc-x').getBoundingClientRect();
    const first = document.getElementById('vsc-get').getBoundingClientRect(), t = document.getElementById('vsc-t').getBoundingClientRect();
    return { inside: x.left >= d.left && x.right <= d.right && x.top >= d.top && x.bottom <= d.bottom, w: x.width, h: x.height,
             padL: Math.round(first.left - d.left), apart: x.left - t.right >= 0 };
  });
  /* 43.99994 is 44: a browser places boxes in 64ths of a pixel. */
  ok(g.inside && Math.round(g.w) >= 44 && Math.round(g.h) >= 44, w + 'px: the close button is inside the panel and 44px', g);
  ok(g.padL >= pad && g.apart, w + 'px: the first action starts ' + g.padL + 'px in, and the title never runs under the close button', g);
}

section('Nothing says there is no extension');
{
  const bundle = readFileSync(join(ROOT, 'app.js'), 'utf8') + readFileSync(join(ROOT, 'src', 'api', 'api-keys.js'), 'utf8');
  ok(!/no AMV extension for VS Code|No editor extension yet|Notify me about the extension/i.test(bundle) && !/@amv\/cli/.test(bundle.replace(/\/\*[\s\S]*?\*\//g, '')), 'no screen says there is no extension, or names a package AMV does not own', true);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('vs-code-help-lives-in-code') > 0) process.exitCode = 1;
done();
