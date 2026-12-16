/* THE FAMILY PLAN SAYS WHAT IT COVERS - AND ONLY THAT (owner, Nov 25: $30 a
   month, up to six people, Pro for each, one shared allowance of twice Pro's).

   Every sentence about paying for somebody else is the server's answer, not
   the page's guess - the pane once told every family member "they pay for
   your AMV" while nothing in billing did. Held:
     · Family is closed to new members (owner, Build 23 audit B23-33): Plans,
       Settings and the palette offer it to nobody new; an account already on
       it sees it as its current plan and keeps its section;
     · a payer on Family is told the plan covers everyone; a parent without it
       is told plainly it does not, and is not offered a closed plan;
     · a member is told "their Family plan pays for your AMV" only when the
       server says it covers them;
     · an invitation promises cover only when the inviter has the plan. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 }, user: { name: 'Ana', email: 'ana@example.com', ini: 'A' } });
const { page, errors } = app;
await page.waitForTimeout(400);
await page.evaluate(() => document.querySelectorAll('.cc-banner').forEach(b => b.remove()));

section('Family is closed to new members (owner, Build 23 audit B23-33)');
{
  const fresh = await page.evaluate(async () => {
    saveStr('amv_plan', 'pro'); setTab('chat'); setTab('plans');
    await new Promise(r => setTimeout(r, 400));
    const row = !!document.getElementById('pl2-family');
    S.settingsPane = 'account'; setTab('settings'); await new Promise(r => setTimeout(r, 400));
    const nav = !!document.querySelector('.sn-btn[data-sp="family"]');
    const pal = _paletteCommands().some(i => i && i.id === 'set-family');
    return { row, nav, pal };
  });
  ok(!fresh.row, 'an account not on Family is not offered it on Plans', fresh);
  ok(!fresh.nav && !fresh.pal, 'nor shown a Family section in Settings or the command palette', fresh);
  const member = await page.evaluate(async () => {
    saveStr('amv_plan', 'family'); setTab('chat'); setTab('plans');
    await new Promise(r => setTimeout(r, 400));
    const row = document.getElementById('pl2-family');
    S.settingsPane = 'account'; setTab('settings'); await new Promise(r => setTimeout(r, 400));
    const out = { row: row && row.innerText.replace(/\s+/g, ' '), disabled: row && row.disabled, inFamily: _inFamily(), nav: !!document.querySelector('.sn-btn[data-sp="family"]') };
    saveStr('amv_plan', 'pro');
    return out;
  });
  ok(member.row && /Family/.test(member.row) && /Your current plan/.test(member.row) && member.disabled && member.inFamily && member.nav, 'an account already on Family still sees it as its current plan, and keeps its Family section', member);
  const per = await page.evaluate(() => _msg5hLabel('family') === _msg5hLabel('pro'));
  ok(per, 'its five-hour window is still Pro’s, per person');
}

section('The Family pane says what the server says');
const pane = async (state, pending) => page.evaluate(async ([st, pend]) => {
  _FAM_STATE = st; _FAM_PENDING = pend || { invitations: [] };
  S.settingsPane = 'family'; setTab('settings'); renderSetPane();
  for (let i = 0; i < 40 && !document.querySelector('[data-fam-pane]'); i++) await new Promise(r => setTimeout(r, 50));
  _FAM_STATE = st; _FAM_PENDING = pend || { invitations: [] };
  _renderFamilyPane(document.querySelector('[data-fam-pane]'));
  return (document.querySelector('[data-fam-pane]').innerText || '').replace(/\s+/g, ' ');
}, [state, pending]);
const payer = await pane({ ok: true, payer: true, parentOf: { id: 'f', members: [{ email: 'kid@example.com', role: 'child', limits: {} }], max: 5, covered: true }, childOf: null });
ok(/Your Family plan covers everyone here/.test(payer), 'a payer on Family: the plan covers everyone', payer.slice(0, 200));
const parent = await pane({ ok: true, payer: false, parentOf: { id: 'f', members: [{ email: 'kid@example.com', role: 'child', limits: {} }], max: 5, covered: false }, childOf: null });
ok(!/covers everyone/.test(parent) && /their own plan/.test(parent) && !/Family plan covers up to six people/.test(parent), 'a parent without it: told plainly it is not covered, and not offered a plan that is closed', parent.slice(0, 300));
const kidCovered = await pane({ ok: true, parentOf: null, childOf: { parent: 'mum@example.com', limits: { monthlyUSD: 5 }, covered: true, canSee: [], cannotSee: [] } });
ok(/Their Family plan pays for your AMV/.test(kidCovered), 'a covered member is told the plan pays for them', kidCovered.slice(0, 200));
const kidNot = await pane({ ok: true, parentOf: null, childOf: { parent: 'mum@example.com', limits: { monthlyUSD: 5 }, covered: false, canSee: [], cannotSee: [] } });
ok(!/pays for your AMV/.test(kidNot) && /They set limits on your account/.test(kidNot), 'a member who is not covered is never told it is paid for', kidNot.slice(0, 200));
const inv = await pane({ ok: true, parentOf: null, childOf: null }, { invitations: [{ id: 'i1', from: 'a@example.com', pays: true }, { id: 'i2', from: 'b@example.com', pays: false }] });
ok(/a@example.com wants to add you to their family. Their Family plan would pay for your AMV/.test(inv), 'an invitation from a payer says the plan would pay', inv.slice(0, 300));
ok(/b@example.com wants to add you to their family. They would set what your AMV may spend/.test(inv) && !/b@example.com wants to add you to their family. Their Family/.test(inv), 'one from somebody without the plan does not');

section('Build 24 audit A35: an old link to Family, for an account not in one');
{
  const none = await pane({ ok: true, payer: false, parentOf: null, childOf: null });
  ok(/Family is no longer offered/.test(none) && /Families already on it keep it/.test(none) && /See Team/.test(none), 'it says Family has closed and points to Team', none.slice(0, 300));
  const form = await page.evaluate(() => ({ invite: !!document.getElementById('fam-inv-send'), add: /Add someone to your family/.test(document.querySelector('[data-fam-pane]') ? document.querySelector('[data-fam-pane]').innerText : document.body.innerText) }));
  ok(!form.invite && !form.add, 'and offers no way to start a family', form);
  ok(/Your Family plan covers everyone here/.test(payer) && /Add someone to your family/.test(payer), 'a family on the plan keeps every control, adding people included');
  const down = await page.evaluate(async () => {
    Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
    _FAM_STATE = { parentOf: null, childOf: null, failed: true }; _FAM_PENDING = { invitations: [] };
    _renderFamilyPane(document.querySelector('[data-fam-pane]'));
    return (document.querySelector('[data-fam-pane]').innerText || '').replace(/\s+/g, ' ');
  });
  ok(!/no longer offered/.test(down), 'when the server could not be reached, nobody is told Family has closed', down.slice(0, 160));
  ok(/Their Family plan pays for your AMV/.test(kidCovered) && /wants to add you to their family/.test(inv), 'a member and somebody with an invitation keep theirs too');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
await app.close();
done();
