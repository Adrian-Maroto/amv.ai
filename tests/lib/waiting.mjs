/* What the suites about waiting messages share (src/chat/waiting.js): people with the real server and an engine
   the suite writes, the list as somebody reads it, and an allowance that is used up on the server itself. */
import { wholeSite } from './whole-site.mjs';
import { makeEngine } from './engine.mjs';
import { ok, section, report, done } from './assert.mjs';

const HOUR = 3600000;
export async function waiting(env = {}) {
  const L = await wholeSite({ env: { AMV_MODEL_KEY: 'test-model-key-never-real', MODEL_API_URL: 'https://model.example', ...env } });
  const all = makeEngine(L.outbound, { who: L.asking, aside: (b) => b.max_tokens <= 300 ? { text: b.max_tokens <= 30 ? 'A short name' : '{}' } : null }), parts = [];
  const plan = (email) => L.env.AMV_KV.put('ent:' + email, JSON.stringify({ plan: 'pro', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
  const W = {
    L, all, gate: all.gate,
    async person(name, tab = 'chat', opt) {
      const v = await L.visitor(name + '@example.com', opt); await plan(v.email);
      await v.page.evaluate(async (tab) => { closeOvr(); await syncEntitlement(); closeOvr(); setTab(tab); }, tab); await v.calm(300);
      return Object.assign(v, W.hands(v.page), { E: all.of(v.email) });
    },
    /* The five-hour window on the server: full, and open again in so many seconds. */
    full: (email, secs) => L.env.AMV_KV.put('ses:msgs5h:' + email, JSON.stringify({ start: Date.now() - 5 * HOUR + secs * 1000, count: 1e9 })),
    /* And open again now, on the server and on the page's own clock: hours are not waited for in a suite. */
    async back(v, page = v.page, ms = 900) { await W.full(v.email, ms / 1000 - 0.4); await page.evaluate((ms) => { _quotaLockUntil = 0; quotaLock(Date.now() + ms, _quotaMsg); }, ms); },
    credit: async (email, usd, mode) => { await L.env.AMV_KV.put('ctr:creditbuy:' + email, String(usd)); await L.env.AMV_KV.put('creditpref:' + email, JSON.stringify({ mode, at: Date.now() })); },
    hands: (page) => ({
      /* As somebody types and sends it. */
      say: async (text, box = '#mta') => { await page.fill(box, text); await page.press(box, 'Enter'); },
      list: (host = '#chat-q') => page.evaluate((h) => { const q = document.querySelector(h); if (!q || q.hidden || !q.offsetParent) return null;
        return { rows: [...q.querySelectorAll('.wq-row')].map(r => (r.querySelector('.wq-w') || r.querySelector('.wq-e')).textContent || (r.querySelector('.wq-e') || {}).value || ''),
          files: [...q.querySelectorAll('.wq-f')].map(f => f.textContent), press: [...q.querySelectorAll('.wq-go')].filter(b => !b.hidden).map(b => b.textContent), says: q.querySelector('.wq-s').textContent }; }, host),
      /* Waits until so many stand in the list: 0 is a list that is gone. */
      stands: (n, host = '#chat-q') => page.waitForFunction(([h, n]) => { const q = document.querySelector(h); return q && (q.hidden ? 0 : q.querySelectorAll('.wq-row').length) === n; }, [host, n], { timeout: 15000 }),
      row: (n, what, host = '#chat-q') => page.click(host + ' .wq-row:nth-child(' + n + ') ' + what),
      /* The one button under them: Send now, or Send. */
      go: (host = '#chat-q') => page.click(host + ' .wq-go'),
      idle: () => page.waitForFunction(() => !_TURNS.size, null, { timeout: 20000 }),
      out: () => page.waitForSelector('#quota-notice', { timeout: 15000 }),
      asked: () => page.evaluate(() => getMsgs().filter(m => m.r === 'u').map(m => String(m.d || m.c))),
      paste: (box, name, type, words) => page.evaluate(([box, name, type, words]) => { const dt = new DataTransfer(); dt.items.add(new File([words], name, { type }));
        const b = document.querySelector(box); b.focus(); b.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, [box, name, type, words]),
      toasts: () => page.evaluate(() => [...document.getElementById('toast-wrap').children].filter(t => !t.classList.contains('out')).map(t => t.innerText).join(' | ')),
    }),
    part: (title, run) => parts.push({ title, run }),
    async run() {
      const said = parts.map(() => []);
      await Promise.all(parts.map(async (p, i) => { try { await p.run((...a) => said[i].push(a)); } catch (e) { said[i].push([false, 'it ran to its end', String((e && e.stack) || e).slice(0, 700)]); } }));
      parts.forEach((p, i) => { section(p.title); said[i].forEach(a => ok(...a)); });
      await L.close(); report(); done();
    },
  };
  return W;
}
/* The words the engine was handed with a request: the person's last message, files named. */
export const handed = (q) => { const m = (q && q.messages) || [], c = (m[m.length - 1] || {}).content;
  return Array.isArray(c) ? c.map(b => b.type === 'document' ? 'pdf:' + Buffer.from(b.source.data, 'base64').toString().slice(9) : b.type === 'text' ? b.text : b.type).join(' ') : String(c); };
