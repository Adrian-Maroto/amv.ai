/* TWO FILES WITH ONE NAME STAY TWO FILES (Build 21 audit AMV21-47).

   Attached Office files were held by NAME, so two different "Report.docx" -
   one attached in chat A, one in chat B - were one file with one history:
   an edit asked for in B was made on top of A's file. Each upload is now its
   own record with an id and the chat it was attached in. Driven through the
   real file picker and the real edit tool with a real Word file. */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const FIX = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'office');
const lease = readFileSync(join(FIX, 'lease-docx.docx'));
const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

const attachIn = async (chat) => {
  await page.evaluate((id) => { if (!S.convs.some(c => c.id === id)) { const c = newConvObj(id); c.id = id; S.convs.unshift(c); } loadConv(id); S.att = null; }, chat);
  await page.setInputFiles('#fi', [{ name: 'Report.docx', mimeType: 'application/octet-stream', buffer: lease }]);
  await page.waitForFunction(() => S.att && S.att.format, null, { timeout: 15000 });
  return page.evaluate(() => S.att.officeId);
};
const idA = await attachIn('cA');
const idB = await attachIn('cB');

section('Each upload is its own file, belonging to its chat');
{
  const r = await page.evaluate(([a, b]) => ({ a, b, inA: _officeFilesIn('cA').map(h => h.id), inB: _officeFilesIn('cB').map(h => h.id),
    offeredA: (officeToolsOffered('cA')[0] || {}).input_schema.properties.file.enum, offeredB: (officeToolsOffered('cB')[0] || {}).input_schema.properties.file.enum }), [idA, idB]);
  ok(r.a && r.b && r.a !== r.b, 'two uploads named Report.docx have two ids', [r.a, r.b]);
  ok(r.inA.length === 1 && r.inA[0] === r.a && r.inB.length === 1 && r.inB[0] === r.b, 'and each chat holds only its own', r);
  ok(JSON.stringify(r.offeredA) === '["Report.docx"]' && JSON.stringify(r.offeredB) === '["Report.docx"]', 'each chat is offered one file, its own', r);
}

section('An edit in chat B changes B\'s file only');
{
  const r = await page.evaluate(async ([a, b]) => {
    const out = await _officeEditTool({ file: 'Report.docx', changes: [{ find: '12 months', with: '24 months' }] }, 'cB');
    const A = _OFFICE_FILES.get(a), B = _OFFICE_FILES.get(b);
    return { said: String(out.text).slice(0, 80), aVersions: A.versions.length, bVersions: B.versions.length };
  }, [idA, idB]);
  ok(/^Edited Report\.docx/.test(r.said), 'the edit was made', r.said);
  ok(r.bVersions === 2 && r.aVersions === 1, 'B has a new version; A is exactly as it was attached', r);
}

section('A second edit in B builds on B, and A can still be edited on its own');
{
  const r = await page.evaluate(async ([a, b]) => {
    await _officeEditTool({ file: 'Report.docx', changes: [{ find: '24 months', with: '36 months' }] }, 'cB');
    const outA = await _officeEditTool({ file: 'Report.docx', changes: [{ find: '24 months', with: 'x' }] }, 'cA');
    return { aSaid: String(outA.text).slice(0, 60), aVersions: _OFFICE_FILES.get(a).versions.length, bVersions: _OFFICE_FILES.get(b).versions.length };
  }, [idA, idB]);
  ok(r.bVersions === 3, 'B now has three versions, each on the last', r);
  ok(/^NOTHING was changed/.test(r.aSaid) && r.aVersions === 1, 'A never received B\'s "24 months" - looking for it in A finds nothing', r);
}

section('A chat cannot reach another chat\'s file, even by its id');
{
  const r = await page.evaluate(async ([a]) => { const out = await _officeEditTool({ file: a, changes: [{ find: '12 months', with: '99 months' }] }, 'cB'); return { said: String(out.text).slice(0, 60), aVersions: _OFFICE_FILES.get(a).versions.length }; }, [idA]);
  ok(/^No file called/.test(r.said) && r.aVersions === 1, 'chat B naming A\'s file id is told there is no such file, and A is untouched', r);
}

section('Two files with one name in the SAME chat are told apart');
{
  const idA2 = await attachIn('cA');
  const r = await page.evaluate(() => (officeToolsOffered('cA')[0] || {}).input_schema.properties.file.enum);
  ok(r.length === 2 && r[0] !== r[1] && r.every(x => /^Report\.docx \[/.test(x)), 'each is offered under its own label', r);
  const e = await page.evaluate(async ([a, a2, lbl]) => { const out = await _officeEditTool({ file: lbl, changes: [{ find: '12 months', with: '18 months' }] }, 'cA');
    return { said: String(out.text).slice(0, 40), a: _OFFICE_FILES.get(a).versions.length, a2: _OFFICE_FILES.get(a2).versions.length }; }, [idA, idA2, r[1]]);
  ok(/^Edited/.test(e.said) && e.a2 === 2 && e.a === 1, 'editing one by its label changes that one only', e);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
