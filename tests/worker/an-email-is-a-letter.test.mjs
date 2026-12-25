/* AN EMAIL IS A LETTER (owner, Dec 23: "a quieter email design").

   AMV's emails came in a grey page with a white card, a dark band, a purple square and a purple
   button, and the owner's own weekly one with a yellow box shouting in capitals. Each body had
   sizes and greys of its own, some at under 3:1 on white.

   Every email AMV sends is taken here as it leaves, from the code that sends it, and held to the
   same few rules; and no file may bring colours of its own back into one. */
import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ok, section, report, done } from '../lib/assert.mjs';
import { accounts } from '../lib/accounts.mjs';

const { W, world } = await accounts('letter', '_emailShell, _autoEmailResult, _autoEmailBatch, _sendSignInCodeEmail, _securityNoticeMail, sendTaskAssignedEmail, _emP, _emCode');
const KEYS = { EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hi@amv.test>' };

const lum = (h) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const grey = (h) => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v) <= 8; };

const mails = {};
section('Every kind of email AMV sends');
{
  const w = await world('letters@test.com', KEYS); w.here();
  const take = (name) => { const m = w.own.pop(); mails[name] = m && m.html; };
  await W._sendSignInCodeEmail(w.env, 'letters@test.com', '482913', 'signin', 'en'); take('a sign-in code');
  await W._autoEmailResult(w.env, 'letters@test.com', { detail: 'Parking rules', lang: 'en' }, '## Today\n\nThe fee is **$42** now, says [the city](https://www.city.example/p).'); take('a job’s result');
  await W._autoEmailBatch(w.env, 'letters@test.com', [{ item: { detail: 'One', lang: 'ar' }, out: 'A.' }, { item: { detail: 'Two', lang: 'ar' }, out: 'B.' }]); take('several results in one');
  /* The job's own name heads its part, never the instruction it runs on (Dec 25). */
  await W._autoEmailBatch(w.env, 'letters@test.com', [{ item: { title: 'Rent in Lisbon', detail: 'Every morning, open the listings and compare them with yesterday’s' }, out: 'A.' }, { item: { detail: 'Two' }, out: 'B.' }]);
  { const m = w.own.pop(); ok(m && m.html.includes('Rent in Lisbon') && m.text.includes('— Rent in Lisbon') && !/open the listings/.test(m.html + m.text) && m.html.includes('Two'), 'several results in one: each under its job’s name', m && m.text); }
  await W.sendTaskAssignedEmail(w.env, 'letters@test.com', { assignerName: 'Dana', taskTitle: 'Send the <b>invoice</b>', priority: 'high', teamName: 'North', appUrl: 'https://amv.test', lang: 'en' }); take('a task from the team');
  mails['a security notice'] = W._securityNoticeMail(w.env, 'password_changed', { at: 1767225600000, dev: 'Chrome on Mac', country: 'US' }, 'en').html;
  ok(Object.values(mails).filter(Boolean).length === 5, 'all five are sent and read here', Object.entries(mails).map(([k, v]) => k + ': ' + (v || '').length));
}

section('White paper, one column, nothing around it');
for (const [name, html] of Object.entries(mails)) {
  const h = String(html || ''), body = h.slice(h.indexOf('<body'));
  const colours = [...new Set((body.match(/#[0-9a-f]{3,8}\b/gi) || []).map(c => c.toLowerCase()))];
  ok(colours.length > 0 && colours.every(c => c.length === 7 && grey(c)), name + ': black, white and greys, no colour', colours);
  const text = [...body.matchAll(/(?:^|[;"])color:(#[0-9a-f]{6})/gi)].map(m => m[1].toLowerCase()).filter(c => c !== '#ffffff');
  ok(text.length > 0 && text.every(c => contrast(c, '#ffffff') >= 5), '  every word reads on white', text.map(c => c + ' ' + contrast(c, '#ffffff').toFixed(1)));
  ok(!/box-shadow|linear-gradient|text-transform|border-left|border:1px/i.test(body), '  no shadow, no box, no capitals', true);
  ok(!/font-weight:(?!400|500|600|700)/.test(body) && (body.match(/font-size:(\d+)px/g) || []).every(s => +s.match(/\d+/)[0] >= 12), '  nothing smaller than 12', body.match(/font-size:\d+px/g));
  ok(/<html[^>]*lang="[a-z]{2}"/.test(h) && /name="viewport"/.test(h) && /name="color-scheme"/.test(h), '  it says its language and that it can be dark', h.slice(0, 200));
}

section('The same letter at night');
{
  const h = mails['a job’s result'], css = (h.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
  const used = new Set([...h.slice(h.indexOf('<body')).matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(' ')));
  ok([...used].every(c => css.includes('.' + c + '{')) && used.size >= 6, 'every piece it is made of has a dark side', [...used]);
  const dark = Object.fromEntries([...css.matchAll(/\.(m-[a-z]+)\{(background|color):(#[0-9a-f]{6})/g)].map(m => [m[1], m[3]]));
  ok(contrast(dark['m-tx'], dark['m-bg']) >= 7 && contrast(dark['m-mu'], dark['m-bg']) >= 5 && contrast(dark['m-btx'], dark['m-bt']) >= 7 && contrast(dark['m-tx'], dark['m-box']) >= 7, 'and reads there', dark);
}

section('What it carries is still safe');
{
  ok(mails['a task from the team'].includes('Send the &lt;b&gt;invoice&lt;/b&gt;') && !mails['a task from the team'].includes('Send the <b>'), 'a title somebody typed is text, not markup', true);
  const m = W._emailShell('A "<title>"', W._emP('x'), { label: '<i>Go</i>', url: 'https://a.test/?a=1&b="2"' }, '', '<u>foot</u>', 'en');
  ok(!/<i>Go|<u>foot|<title>"/.test(m) && m.includes('&quot;2&quot;'), 'and so are the title, the button, its address and the foot', true);
  ok(/dir="ltr"[^>]*>482913</.test(mails['a sign-in code']), 'a code reads left to right in every language and is one run of digits', (mails['a sign-in code'].match(/<div[^>]*>482913/) || [])[0]);
}

section('Nobody brings a colour of their own');
{
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src/worker');
  const off = readdirSync(dir).flatMap(f => {
    const s = readFileSync(join(dir, f), 'utf8');
    return [...s.matchAll(/_emailShell\(/g)].flatMap(m => { const part = s.slice(m.index, m.index + 900).split(/\n\}/)[0]; return /style="[^"]*#[0-9a-f]{3,6}/i.test(part) && !/function _emailShell/.test(s.slice(m.index - 9, m.index + 14)) ? [f + ': ' + (part.match(/style="[^"]*#[0-9a-f]{3,6}/i) || [])[0].slice(0, 80)] : []; });
  });
  ok(off.length === 0, 'an email is made of the shared pieces', off);
}

report(); done();
