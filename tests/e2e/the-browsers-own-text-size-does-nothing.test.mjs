/* SET YOUR TEXT TO "VERY LARGE" AND NOTHING HAPPENED.

   Measured: with the root font at 24px and then 32px - Chrome's Large and Very
   Large, and the equivalent on a phone - the average size of text across
   thirty-one sampled elements stayed at 11.79px. Exactly the same page. Every
   step of the type scale was a hard `px`, so the one setting somebody with low
   vision changes ONCE, for everything, reached nothing.

   AMV has its own Small/Default/Large/Largest control and it works. That is
   not a substitute: a person should not have to discover a per-app setting, or
   know AMV has one, to get the size they already asked their browser for.

   The scale is in rem now. Every value is the same number of pixels at the
   default root of 16px, so nothing moves for anybody who has not changed the
   setting - which is what the first section here checks, because a fix that
   silently resizes the whole product for everyone is a different change from
   the one intended. */
import { ok, section, report, done } from '../lib/assert.mjs';
import { bootApp } from '../lib/harness.mjs';

const TABS = ['chat', 'build', 'crew', 'tasks', 'plans', 'settings', 'market', 'teams'];

/* The steps as they must render at the default root, in px. */
const EXPECTED = {
  /* Dec 22 (owner): no tiny text. The three steps under 12px were 9, 10 and 11. */
  '--t-3xs': 11, '--t-2xs': 11, '--t-xs': 12, '--t-sm': 12, '--t-base': 13.5,
  '--t-md': 14, '--t-prose': 15, '--t-lg': 16, '--t-xl': 20, '--t-2xl': 26, '--t-3xl': 34,
};

const app = await bootApp({ tab: 'chat', user: { name: 'Ada', email: 'a@x.com', ini: 'A' },
                            viewport: { width: 390, height: 844 } });
try {
  section('At the default setting, every step is the pixel size it always was');
  /* The whole risk of this change. A rem conversion that is off by a rounding
     step resizes the entire product for every user who never asked. */
  {
    const got = await app.page.evaluate((EXPECTED) => {
      const out = {};
      const probe = document.createElement('div');
      document.body.appendChild(probe);
      for (const k of Object.keys(EXPECTED)) {
        probe.style.fontSize = 'var(' + k + ')';
        out[k] = parseFloat(getComputedStyle(probe).fontSize);
      }
      probe.remove();
      return out;
    }, EXPECTED);
    for (const [k, want] of Object.entries(EXPECTED)) {
      ok(Math.abs(got[k] - want) < 0.02, k + ' is still ' + want + 'px', got[k]);
    }
  }

  const measure = (page) => page.evaluate(async () => {
    saveStr('amv_fs', ''); _applyFontSize();
    const c = newConvObj('Read'); c.msgs = [{ r: 'u', c: 'A question' }, { r: 'a', c: 'An answer.\n\n- one item', model: S.model }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
    await new Promise(r => setTimeout(r, 200));
    const px = (sel) => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize);
    const probe = document.createElement('div'); document.body.appendChild(probe); probe.style.fontSize = 'var(--t-md)';
    const out = { answer: px('#cm .mb.ai p'), item: px('#cm .mb.ai li'), mine: px('#cm .mb.u'), token: parseFloat(getComputedStyle(probe).fontSize), at: {} };
    for (const v of ['13', '14', '16', '18']) { saveStr('amv_fs', v); _applyFontSize(); out.at[v] = [px('#cm .mb.ai p'), parseFloat(getComputedStyle(probe).fontSize)]; }
    saveStr('amv_fs', ''); _applyFontSize(); out.back = px('#cm .mb.ai p'); out.backToken = parseFloat(getComputedStyle(probe).fontSize);
    probe.remove(); return out;
  });
  const near = (a, b) => Math.abs(a - b) < 0.05;
  /* What somebody chose is the same size on every device, and the same it was before the names moved. */
  const chosen = (r) => ['13', '14', '16', '18'].every(v => near(r.at[v][0], 16 * v / 14) && near(r.at[v][1], +v));

  section('On a phone what people read is 17px by default (owner, B23-16; 17 since the Dec 16 design audit, A141); the controls keep their size');
  {
    const r = await measure(app.page);
    ok([r.answer, r.item, r.mine].every(v => near(v, 17)) && near(r.token, 14), 'an answer, its lists and your own message are 17px with nothing chosen, the controls 14', r);
    ok(chosen(r) && near(r.back, 17) && near(r.backToken, 14), 'a size chosen in Appearance scales it, and going back takes effect at once', r);
  }

  section('On a computer it is 18px, and the controls 16 (owner, Dec 23: "large should be the normal one")');
  {
    const pc = await bootApp({ tab: 'chat', user: { name: 'Ada', email: 'a@x.com', ini: 'A' }, viewport: { width: 1280, height: 860 } });
    const r = await measure(pc.page);
    ok([r.answer, r.item, r.mine].every(v => near(v, 18.286)) && near(r.token, 16), 'an answer, its lists and your own message, and the text of the controls', r);
    ok(near(r.answer, r.at['16'][0]) && near(r.token, r.at['16'][1]) && chosen(r), 'it is the size that was called Large; whoever had chosen another keeps exactly that one', r);
    ok(near(r.back, 18.286) && near(r.backToken, 16) && !pc.errors.length, 'and going back to Default takes effect at once', [r.back, r.backToken, pc.errors.slice(0, 2)]);
    await pc.close();
  }

  section('And the browser setting now reaches the text');
  {
    const sizes = await app.page.evaluate(async () => {
      const sample = () => {
        const out = [];
        for (const el of document.querySelectorAll('#app *')) {
          const t = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('');
          if (t.length < 3) continue;
          const b = el.getBoundingClientRect(); if (b.width < 4 || b.height < 4) continue;
          out.push(parseFloat(getComputedStyle(el).fontSize));
          if (out.length > 60) break;
        }
        return out.reduce((a, b) => a + b, 0) / (out.length || 1);
      };
      const at = {};
      for (const px of [16, 24, 32]) {
        document.documentElement.style.fontSize = px + 'px';
        await new Promise(r => setTimeout(r, 120));
        at[px] = +sample().toFixed(2);
      }
      document.documentElement.style.fontSize = '';
      return at;
    });
    ok(sizes[24] > sizes[16] * 1.4, 'Large really is larger (' + sizes[16] + ' -> ' + sizes[24] + ')', sizes);
    ok(sizes[32] > sizes[16] * 1.9, 'and Very Large is nearly double (' + sizes[32] + ')', sizes);
  }

  section('Nothing scrolls sideways at any of those sizes');
  /* Text that grows and a layout that does not is how a resize setting becomes
     a broken page - which is the reason most products give for not honouring
     it. Measured on a phone-width viewport, where there is least room. */
  {
    const bad = await app.page.evaluate(async (TABS) => {
      const out = [];
      for (const px of [24, 32]) {
        document.documentElement.style.fontSize = px + 'px';
        for (const tab of TABS) {
          try { setTab(tab); } catch (e) { continue; }
          await new Promise(r => setTimeout(r, 200));
          const de = document.documentElement;
          const over = Math.round(de.scrollWidth - de.clientWidth);
          if (over > 2) out.push(px + 'px/' + tab + ' overflows by ' + over);
        }
      }
      document.documentElement.style.fontSize = '';
      return out;
    }, TABS);
    ok(bad.length === 0, 'no screen overflows at Large or Very Large', bad.slice(0, 5));
  }

  section('The in-app control still multiplies on top of it');
  /* Both settings are real and they compose: somebody on Large in the browser
     who also picks Largest in AMV gets both. */
  {
    const r = await app.page.evaluate(async () => {
      const probe = document.createElement('div');
      document.body.appendChild(probe);
      probe.style.fontSize = 'var(--t-md)';
      const read = () => parseFloat(getComputedStyle(probe).fontSize);
      const plain = read();
      document.documentElement.classList.add('fs-scaled');
      document.documentElement.style.setProperty('--fs-scale', '1.25');
      await new Promise(r => setTimeout(r, 60));
      const scaled = read();
      document.documentElement.style.fontSize = '32px';
      await new Promise(r => setTimeout(r, 60));
      const both = read();
      document.documentElement.style.fontSize = '';
      document.documentElement.style.removeProperty('--fs-scale');
      document.documentElement.classList.remove('fs-scaled');
      probe.remove();
      return { plain, scaled, both };
    });
    ok(Math.abs(r.scaled - r.plain * 1.25) < 0.3, 'the app setting alone scales', r);
    ok(Math.abs(r.both - r.plain * 1.25 * 2) < 0.6, 'and the two multiply rather than one replacing the other', r);
  }

  ok(app.errors.length === 0, 'and no page error was thrown throughout', app.errors);
} finally {
  await app.close();
}

report();
done();
