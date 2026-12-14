/* PLUGINS STAY WHERE YOU ARE (owner, Dec 13, queue items 12-14).

   12. Importing a plugin from Coding or Studio's own Plugins page sent the
       person to Settings: every action redrew the list by opening Settings.
       It redraws where it is now.
   13. A GitHub repository that holds several plugins offers them to choose
       from, and the one chosen is read.
   14. "Make a plugin from your own skills and prompts" is gone; Import and
       From GitHub stay. */
import { writeFileSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const dir = mkdtempSync(join(tmpdir(), 'amv-pl-'));
const file = join(dir, 'tidy-writer.json');
writeFileSync(file, JSON.stringify({ format: 'amv-plugin', name: 'Tidy writer', desc: 'Plain writing.',
  skills: [{ name: 'plain', when: 'Use when asked to simplify prose', instr: 'Rewrite in plain English.', mode: 'auto' }], prompts: [], apps: [] }));

const app = await bootApp({ tab: 'chat', user: { name: 'T', email: 't@x.com', ini: 'T' } });
const { page, errors } = app;
await page.setViewportSize({ width: 1280, height: 860 });
const where = () => page.evaluate(() => ({ tab: S.tab, settings: !!document.getElementById('set-modal'), page: !!document.querySelector('.ws-plugins #pl-import'),
  names: [...document.querySelectorAll('.ws-plugins .pl-row .skill-name')].map(x => x.firstChild ? x.firstChild.textContent.trim() : '') }));

section('Studio’s Plugins page: Import and From GitHub, and nothing to make one');
{
  await page.evaluate(async () => { _wsLibrary('studio'); for (let i = 0; i < 50 && !window._wsNew; i++) await new Promise(r => setTimeout(r, 100)); });
  await page.click('#ws-side .ws-nav-i[data-ws="plugins"]');
  await page.waitForSelector('.ws-plugins #pl-import', { timeout: 10000 });
  const s = await page.evaluate(() => ({ imp: !!document.getElementById('pl-import'), gh: !!document.getElementById('pl-gh'), make: !!document.querySelector('.pl-make:not(.rl-team)'),
    text: document.querySelector('.ws-plugins').textContent }));
  ok(s.imp && s.gh, 'Import and From GitHub are there', s);
  ok(!s.make && !/Make a plugin from your own skills/.test(s.text), 'and "Make a plugin from your own skills and prompts" is gone', s.make);
}

section('Importing a plugin keeps you on the page you are on');
{
  await page.setInputFiles('#pl-file', file);
  await page.waitForSelector('#pla-yes', { timeout: 5000 });
  await page.click('#pla-yes');
  await page.waitForTimeout(500);
  const w = await where();
  ok(w.tab === 'studio' && !w.settings && w.page, 'still on Studio’s Plugins page - not sent to Settings', w);
  ok(w.names.includes('Tidy writer'), 'with the plugin listed', w.names);
}

section('Adding a ready-made one and removing one stay here too');
{
  const pre = await page.$('[data-pl-preset]');
  if (pre) {
    await pre.click();
    await page.waitForSelector('#pla-yes', { timeout: 5000 }).then(() => page.click('#pla-yes')).catch(() => {});
    await page.waitForTimeout(500);
    const w = await where();
    ok(w.tab === 'studio' && !w.settings && w.page, 'adding a ready-made plugin stays here', w);
  } else ok(true, 'no ready-made plugin left to add');
  await page.evaluate(() => { const r = [...document.querySelectorAll('.ws-plugins .pl-row')].find(x => /Tidy writer/.test(x.textContent)); r.querySelector('details').open = true; });
  await page.click('.ws-plugins .pl-row:has-text("Tidy writer") [data-pl-del]');
  /* It asks first, as removing should. */
  await page.waitForSelector('#cfm-yes', { timeout: 5000 });
  await page.click('#cfm-yes');
  await page.waitForTimeout(600);
  const w = await where();
  ok(w.tab === 'studio' && !w.settings && w.page && !w.names.includes('Tidy writer'), 'removing one stays here, and it is gone', w);
}

section('A GitHub repository of several plugins: choose one, and that one is read');
{
  await page.evaluate(() => {
    AMV_API.base = 'https://engine.test';
    window.__asked = [];
    AMV_API._fetch = async (path, init) => {
      const body = JSON.parse((init && init.body) || '{}'); window.__asked.push(body.url);
      if (/plugins\/writer/.test(body.url)) return new Response(JSON.stringify({ ok: true, plugin: { format: 'amv-plugin', name: 'Writer', desc: '', skills: [{ name: 'plain', when: 'Use to simplify prose', instr: 'Rewrite plainly.', mode: 'auto' }], prompts: [], apps: [], jobs: [] },
        source: { repo: 'acme/skills', url: 'https://github.com/acme/skills' }, skipped: [], cautions: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
      return new Response(JSON.stringify({ error: 'pick_one', message: 'That repository holds 2 plugins.', plugins: [
        { name: 'writer', desc: 'Writing help', url: 'https://github.com/acme/skills/tree/' + 'a'.repeat(40) + '/plugins/writer' },
        { name: 'reviewer', desc: '', url: 'https://github.com/acme/skills/tree/' + 'a'.repeat(40) + '/plugins/reviewer' }] }), { status: 422, headers: { 'content-type': 'application/json' } });
    };
  });
  await page.click('#pl-gh');
  await page.waitForSelector('#modal-input', { timeout: 5000 });
  await page.fill('#modal-input', 'github.com/acme/skills');
  await page.click('#modal-ok');
  await page.waitForSelector('.pl-pick-one', { timeout: 5000 });
  const offered = await page.evaluate(() => [...document.querySelectorAll('.pl-pick-one .skill-name')].map(x => x.textContent));
  ok(offered.join() === 'writer,reviewer', 'the plugins in it are offered, by name', offered);
  await page.click('.pl-pick-one:has-text("writer")');
  await page.waitForSelector('#pla-yes', { timeout: 5000 });
  await page.click('#pla-yes');
  await page.waitForTimeout(500);
  const asked = await page.evaluate(() => window.__asked);
  ok(asked.length === 2 && /plugins\/writer$/.test(asked[1]), 'the one chosen is the one read', asked);
  const w = await where();
  ok(w.names.includes('Writer') && w.tab === 'studio' && !w.settings, 'it is added, and the page stays', w);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
