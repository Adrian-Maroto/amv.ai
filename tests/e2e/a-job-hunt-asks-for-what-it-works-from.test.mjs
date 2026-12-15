/* A JOB HUNT ASKS FOR WHAT IT WORKS FROM (owner, Dec 15, queue 50: "how does
   a find-a-job thing have a working website as a connector? It should just
   need your cover letter and resume, you specify what jobs you want and
   where to search - LinkedIn etc.").

   The job's window listed "Connects to: Job hunt profile" and "The web -
   Built in". The web is how AMV works, not something to connect, so it is
   listed on no job any more. A job hunt says what it works from - your CV, a
   cover letter, the jobs you want, where, and which sites to search - each
   done or to add, and each "Add" opens the profile at that very field. Your
   name and email come from your account. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 }, user: { name: 'Sam Lee', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); store('amv_jobhunt', null); setTab('crew'); });
await page.waitForFunction(() => document.querySelectorAll('.cj-card').length > 3, null, { timeout: 45000 });
const win = () => page.evaluate(() => ({
  heads: [...document.querySelectorAll('.cj-p .cj-p-k')].map(e => e.textContent.trim()),
  rows: [...document.querySelectorAll('.cj-p [data-jh-part]')].map(b => ({ k: b.dataset.jhPart, btn: b.textContent.trim(), row: b.closest('.cwp-u').querySelector('.cwp-u-t').textContent.trim() })),
  web: [...document.querySelectorAll('.cj-p .cwp-u')].some(li => /The web|Built in/.test(li.textContent)),
  how: (document.querySelector('.cj-p .cwp-how .cj-p-v') || {}).textContent || '' }));

section('The job hunt says what it works from');
await page.evaluate(() => cwPeek('job_hunt')); await page.waitForTimeout(400);
let w = await win();
ok(w.heads.includes('What it works from') && !w.heads.includes('Connects to'), 'it lists what it works from, and connects to nothing', w.heads);
ok(w.rows.map(r => r.k).join() === 'resume,cover,roles,where,sites', 'your CV, a cover letter, the jobs, where, and where to search - in that order', w.rows);
ok(w.rows.every(r => r.btn === 'Add'), 'each to add, at first', w.rows.map(r => r.btn));
ok(!w.web, 'and "The web" is not listed as something to connect');
ok(/job sites you choose/.test(w.how) && /CV and cover letter/.test(w.how), 'how it works says it plainly', w.how);
await page.screenshot({ path: '/tmp/claude-0/s/637679912587/scratchpad/jobhunt-window.png' });

section('Add opens the profile at that field');
await page.click('.cj-p [data-jh-part="cover"]'); await page.waitForSelector('#jh-cover', { timeout: 20000 }); await page.waitForTimeout(200);
const f = await page.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, name: (document.getElementById('jh-name') || {}).value, email: (document.getElementById('jh-email') || {}).value,
  sites: [...document.querySelectorAll('#jh-sites .jh-site-c')].map(x => x.value) }));
ok(f.focus === 'jh-cover', 'pressing Add on the cover letter lands in the cover letter', f.focus);
ok(f.name === 'Sam Lee' && f.email === 'sam@example.com', 'your name and email are filled in from your account', f);
ok(f.sites.join() === 'LinkedIn,Indeed,Glassdoor,local', 'where to search offers LinkedIn, Indeed, Glassdoor and your country\'s own sites', f.sites);
await page.fill('#jh-resume', 'Sam Lee - product designer, 6 years.');
await page.fill('#jh-cover', 'Dear hiring team, I design products people enjoy.');
await page.fill('#jh-roles', 'Product Designer, UX Lead');
await page.fill('#jh-loc', 'London');
await page.check('#jh-sites .jh-site-c[value="LinkedIn"]');
await page.check('#jh-sites .jh-site-c[value="local"]');
await page.fill('#jh-sites-o', 'Otta');
await page.click('#jh-save'); await page.waitForTimeout(700);

section('Saved, the window says each is done');
await page.evaluate(() => { if (!document.querySelector('.cj-p')) cwPeek('job_hunt'); }); await page.waitForTimeout(400);
w = await win();
ok(w.rows.every(r => r.btn === 'Change'), 'all five done', w.rows);
ok(w.rows.find(r => r.k === 'sites').row.includes('LinkedIn, Local job sites, Otta'), 'and where to search says which', w.rows.find(r => r.k === 'sites'));
const need = await page.evaluate(() => CW_NEEDS_CHECK['Job hunt profile'].has());
ok(need === true, 'so nothing is missing for the job to run', need);
const saved = await page.evaluate(() => load('amv_jobhunt'));
ok(saved.cover && saved.targets.sites.join() === 'LinkedIn,local,Otta', 'kept in the profile, which travels with the account', saved.targets.sites);

section('A job that only searches the web lists nothing to connect');
await page.evaluate(() => { closeOvr(); cwPeek('weather_day'); }); await page.waitForTimeout(400);
w = await win();
ok(!w.web && !w.heads.includes('Connects to'), 'no "The web - Built in" row', w.heads);

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-job-hunt-asks-for-what-it-works-from') > 0) process.exitCode = 1;
done();
