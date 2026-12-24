/* THE PERMISSION QUESTION SAYS WHICH ONE, AND WHEN, IN WORDS THE PERSON READS (Dec 22).

   This dialog is the last thing between what an engine asked for and it happening,
   and the request can come from a page AMV read rather than from the person. So it
   has to be answerable. It was not, in four ways:

     · "Delete one of your background jobs for good?" - and nothing said which;
     · a job for the 14th of each month was shown as "every day", and one that
       starts now as "every day" too;
     · a watch on a repository was described as reading the person's mail;
     · in every language but English, all of it was in English. Agreeing to what
       you cannot read is not agreeing.

   The real dialog is opened here and read, in all eighteen languages. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Kim', email: 'kim@example.com', ini: 'K' } });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  /* The jobs this account has, as the server lists them. */
  window.__jobs = [{ id: 'j1', detail: 'Check the rent and tell me', repeat: 'weekly', active: true, sched: { cad: 'weekly', days: [5], hour: 18, minute: 30, tz: 'UTC' } }, { id: 'j2', detail: 'Summarise the news', repeat: 'daily', active: true }];
  window._autoApi = async () => ({ items: window.__jobs.map(j => ({ ...j })) });
});
/* Ask it for real; read what is on the screen; answer. */
const ask = async (name, input, answer) => page.evaluate(async ([n, i, a]) => {
  const p = window._confirmModelTool(n, i);
  for (let k = 0; k < 200 && !document.getElementById('modal-box'); k++) await new Promise(r => setTimeout(r, 25));
  const box = document.getElementById('modal-box'); if (!box) return { none: true };
  const out = { title: box.querySelector('h2').textContent, body: box.querySelector('.ob-sub').textContent, buttons: [...box.querySelectorAll('button.btn')].map(b => b.textContent) };
  if (a === 'escape') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); else document.getElementById(a === 'yes' ? 'modal-ok' : 'modal-cancel').click();
  out.said = await p; out.input = i; return out;
}, [name, input, answer || 'no']);

section('It names the job, the memory or the draft - and that one is what is acted on');
{
  const r = await ask('crew_remove', { match: 'rent' }, 'yes');
  ok(r.title === 'Delete one of your background jobs for good?' && r.body.includes('The job: Check the rent and tell me'), 'which job, in its own words', r);
  ok(r.said === true && r.input.id === 'j1', 'and saying yes is yes to that one: it is pinned by its id', r.input);
  await page.evaluate(() => { S.memory = [{ id: 'm1', text: 'Allergic to nuts' }, { id: 'm2', text: 'Lives in Leeds' }]; });
  const m = await ask('memory_forget', { match: 'nuts' });
  ok(m.body.includes('What AMV remembers: Allergic to nuts') && !m.body.includes('Leeds'), 'which memory', m.body);
  const t = await ask('crew_add', { title: 'Rent watch', detail: 'Every morning check the rent and tell me.', repeat: 'daily', time: '08:00' });
  ok(/Title: Rent watch/.test(t.body) && t.body.includes('Every morning check the rent and tell me.'), 'a new job is asked about by its name and its instruction', t.body);
  const u = await ask('crew_remove', { match: 'nothing like it' });
  ok(u.body.includes('AMV could not look up which one this is. Press Deny unless you are sure.'), 'and when it cannot be found, that is said', u.body);
}

section('It says when a job will run, as it will really be set');
{
  const when = async (input) => (await ask('crew_add', { detail: 'Water the plants', approval: 'require', ...input })).body.split('\n').find(l => l.startsWith('When it runs')) || '';
  ok(await when({ repeat: 'monthly', day_of_month: 14, time: '07:30' }) === 'When it runs: Day 14 of each month at 7:30 AM', 'the 14th of each month', await when({ repeat: 'monthly', day_of_month: 14, time: '07:30' }));
  ok(await when({ repeat: 'weekly', days: ['mon'] }) === 'When it runs: Every Monday at 9:00 AM', 'a day with no time is that day, at nine', await when({ repeat: 'weekly', days: ['mon'] }));
  ok(await when({ repeat: 'weekly', days: ['mon', 'thu'], time: '18:15' }) === 'When it runs: Every Monday and Thursday at 6:15 PM', 'two days are both named', await when({ repeat: 'weekly', days: ['mon', 'thu'], time: '18:15' }));
  ok(await when({ repeat: 'weekly', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '08:00' }) === 'When it runs: Every weekday at 8:00 AM', 'the working week', '');
  ok(await when({ repeat: 'hourly' }) === 'When it runs: Every hour', 'every hour', '');
  ok(/^When it runs: once, starting within about a minute$/.test(await when({ repeat: 'now' })), 'one that starts now', await when({ repeat: 'now' }));
  /* A change shows what the job will be, and what it does not change stays. */
  const c = await ask('crew_update', { id: 'j1', days: ['tue'] });
  ok(c.body.includes('The job: Check the rent and tell me') && c.body.includes('When it runs: Every Tuesday at 6:30 PM'), 'a new day keeps the time the job has', c.body);
}

section('A watch is described by what it really looks at');
{
  const w = async (input) => (await ask('crew_watch', { detail: 'Tell me', ...input })).body;
  const g = await w({ source: 'github', repo: 'ana/site', events: ['pull_request'] });
  ok(/It reads the repository; it cannot comment, merge or push\./.test(g) && /ana\/site/.test(g) && !/mail/i.test(g), 'a repository, not the mailbox', g);
  const h = await w({ source: 'hook' });
  ok(/AMV gives this job an address of its own/.test(h) && !/new mail/.test(h), 'an address of its own, not the mailbox', h);
  const m = await w({ source: 'mail', from: 'landlord@example.com' });
  ok(/Sender: landlord@example\.com/.test(m) && /it never sends or replies/.test(m), 'and the mailbox, when it is the mailbox', m);
  const two = await w({ source: 'mail', from: ['ana@example.com', '@school.org'], subject: ['invoice'], words: ['overdue'] });
  ok(/Sender: ana@example\.com, @school\.org\nSubject contains: invoice\nIt mentions: overdue/.test(two), 'with every condition it will be held to, a line each', two);
}

section('Only pressing Allow is a yes');
{
  const no = await ask('crew_ceiling', { ceiling: 'auto' });
  const esc = await ask('crew_ceiling', { ceiling: 'auto' }, 'escape');
  ok(no.said === false && esc.said === false, 'Deny and Escape both leave it alone', [no.said, esc.said]);
}

section('In every language, none of it is in English');
{
  const CALLS = [
    ['deploy_site', { title: 'Zed' }], ['run_command', { command: 'ls' }], ['run_code', { code: 'x' }], ['write_file', { path: 'a.txt' }],
    ['crew_add', { detail: 'Zed', repeat: 'monthly', day_of_month: 14, time: '07:30', approval: 'auto' }], ['crew_add', { detail: 'Zed', repeat: 'now' }],
    ['crew_add', { detail: 'Zed', repeat: 'weekly', days: ['mon', 'thu'], time: '18:15', approval: 'suggest' }],
    ['crew_update', { id: 'j1', days: ['tue'], detail: 'Zed' }], ['crew_remove', { id: 'j1' }], ['crew_resume', { id: 'j2' }], ['crew_standing', { standing: 'Zed' }], ['crew_standing', {}],
    ['crew_ceiling', { ceiling: 'auto' }], ['crew_ceiling', { ceiling: 'suggest' }], ['crew_steps', { steps: [{ title: 'Zed', detail: 'Zed' }, { title: 'Zed', detail: 'Zed', after: 0 }] }],
    ['crew_watch', { source: 'mail', from: 'a@b.co', detail: 'Zed' }], ['crew_watch', { source: 'page', url: 'https://a.co', appears: ['Zed'], detail: 'Zed' }],
    ['crew_watch', { source: 'github', repo: 'a/b', events: ['pull_request'], detail: 'Zed' }], ['crew_watch', { source: 'calendar', words: ['Zed'], detail: 'Zed' }], ['crew_watch', { source: 'hook', detail: 'Zed' }],
    ['memory_add', { text: 'Zed' }], ['memory_forget', { id: 'm1' }], ['paper_order', { side: 'buy', symbol: 'ZED', qty: 2, type: 'market' }], ['approval_act', { id: 'x', action: 'reject' }],
  ];
  /* The words themselves, without the person's own and without the digits. */
  const lines = (r) => (r.title + '\n' + r.body + '\n' + r.buttons.join('\n')).split('\n').map(l => l.trim()).filter(l => /[A-Za-z]{3}/.test(l.replace(/Zed|ZED/g, '')));
  const en = []; for (const [n, i] of CALLS) en.push(await ask(n, JSON.parse(JSON.stringify(i))));
  ok(en.every(r => r.title && r.body.length > 60), 'every one of them asks something', en.filter(r => !r.title).length);
  const LANGS = 'es zh hi ar pt fr de ja ru id bn ur tr vi it ko ta'.split(' ');
  for (const l of LANGS) {
    await page.evaluate(async (l) => { saveStr('amv_lang', l); await _i18nLoadPack(l); }, l);
    const left = [];
    for (let k = 0; k < CALLS.length; k++) {
      const r = await ask(CALLS[k][0], JSON.parse(JSON.stringify(CALLS[k][1]))), was = new Set(lines(en[k]));
      for (const x of lines(r)) if (was.has(x) && !/^(The job|What AMV)/.test(x) && !/^(Allergic|Check the rent|Summarise)/.test(x)) left.push(CALLS[k][0] + ': ' + x);
      if (r.title === en[k].title) left.push('title: ' + r.title);
    }
    ok(left.length === 0, l + ': the question, the time, the reach and both buttons', left.slice(0, 6));
  }
  /* The day named is the day meant. In Chinese "every Sunday" read "every day",
     and the other six "every one", "every two"; in Tamil none was a word. */
  const bad = await page.evaluate(async (LANGS) => {
    const out = [];
    for (const l of LANGS) {
      saveStr('amv_lang', l); await _i18nLoadPack(l);
      const said = [0, 1, 2, 3, 4, 5, 6].map(d => _schedSaid({ cad: 'weekly', days: [d], hour: 8, minute: 0 })), daily = _schedSaid({ cad: 'daily', hour: 8, minute: 0 });
      if (new Set(said.concat(daily)).size !== 8) out.push(l + ': not eight different sentences: ' + said.join(' | '));
      said.forEach((s, d) => {
        const at = new Date(2024, 0, 7 + d), names = ['long', 'short'].map(w => at.toLocaleDateString(l, { weekday: w }).replace(/^ال/, '').replace(/[.]/g, '').toLowerCase());
        /* The word may be inflected, so its beginning is what has to be there. */
        if (!names.some(nm => s.toLowerCase().includes(nm.slice(0, /[\u0900-\u0dff\u0600-\u06ff]/.test(nm) ? 3 : /[\u3040-\u9fff\uac00-\ud7af]/.test(nm) ? nm.length : 4)))) out.push(l + ' day ' + d + ': ' + s + ' (' + names.join(', ') + ')');
      });
    }
    return out;
  }, LANGS);
  ok(bad.length === 0, 'and each weekday is called by its own name in all of them', bad.slice(0, 8));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-permission-question-says-which-one-and-when') > 0) process.exitCode = 1;
done();
