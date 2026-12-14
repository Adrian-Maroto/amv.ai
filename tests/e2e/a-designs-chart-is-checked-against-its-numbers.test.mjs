/* A DESIGN'S CHART IS CHECKED AGAINST ITS NUMBERS (research F074: "values
   and units accurate, sample data labelled"; release case T022: "values and
   units correct; missing values labelled").

   Studio's checks read every chart a design draws with the pinned Chart.js,
   from the chart itself, and speak only when something is wrong:
     · figures that are not among the numbers the person gave, and are not
       marked as sample data, are counted;
     · with no numbers given, figures need a "sample data" line or a source;
     · labels and values that do not pair up, values that are not numbers,
       and gaps the page never mentions are named;
     · a chart that matches what was given says nothing. */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const CHART_JS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'studio-libs', 'chart-4.4.1.umd.js'));
const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
await page.context().route('https://cdn.jsdelivr.net/npm/chart.js@4.4.1/**', (route) => route.fulfill({ status: 200, body: CHART_JS, headers: { 'Content-Type': 'application/javascript', 'Access-Control-Allow-Origin': '*' } }));

const tag = await page.evaluate(() => { const l = window._studioLibList.find(x => /chart\.js/.test(x[1])); return '<script src="' + l[1] + '" integrity="' + l[2] + '" crossorigin="anonymous"></script>'; });
const design = (title, labels, values, extra) => '<!doctype html><html lang="en"><head><style>body{font-family:sans-serif;margin:24px}canvas{max-width:640px}</style></head><body><h1>' + title + '</h1>' + (extra || '') + '<canvas id="c" aria-label="' + title + '"></canvas>' + tag
  + '<script>new Chart(document.getElementById("c"),{type:"bar",data:{labels:' + JSON.stringify(labels) + ',datasets:[{label:"Sales",data:' + JSON.stringify(values) + '}]},options:{animation:false,plugins:{title:{display:true,text:' + JSON.stringify(title) + '}}}});</script></body></html>';
const notes = (html, brief, name) => page.evaluate(async ([html, brief, name]) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact(name, 'page', brief); _studioSetHTML(html, brief, a);
  _studioShowCanvas('x'); _studioRenderPreview(html); _studioRenderArtifacts();
  await new Promise(x => setTimeout(x, 1500));
  for (let i = 0; i < 300; i++) { const n = document.querySelector('#st-log .st-notes'); if (n && n.dataset.checked) break; await new Promise(x => setTimeout(x, 100)); }
  return [...document.querySelectorAll('#st-log .st-notes .st-note-bad')].map(x => x.textContent);
}, [html, brief, name]);
const chartLines = (n) => n.filter(t => /figures|labels but|not numbers|missing values/.test(t));

section('A chart that shows the numbers given says nothing');
{
  const n = await notes(design('Quarterly sales', ['Q1', 'Q2', 'Q3'], [120, 1850, 150]), 'A bar chart of our sales: Q1 120, Q2 1,850, Q3 150', 'Sales');
  ok(chartLines(n).length === 0, 'Q1 120, Q2 1,850 (written with a comma), Q3 150: nothing to say', n);
}

section('A figure that is not among the numbers given is counted');
{
  const n = await notes(design('Quarterly sales', ['Q1', 'Q2', 'Q3'], [120, 1850, 999]), 'A bar chart of our sales: Q1 120, Q2 1,850, Q3 150', 'Sales wrong');
  ok(n.some(t => t === '“Quarterly sales”: 1 of its figures are not among the numbers you gave, and are not marked as sample data.'), 'the 999 that nobody gave is said, by chart', n);
}

section('With no numbers given, figures need a sample-data line or a source');
{
  const n = await notes(design('Coffee sales', ['Mon', 'Tue'], [40, 55]), 'A chart of coffee sales this week', 'Coffee');
  ok(n.some(t => t === '“Coffee sales”: its figures are not marked as sample data and give no source.'), 'invented figures with nothing said about them', n);
  const m = await notes(design('Coffee sales', ['Mon', 'Tue'], [40, 55], '<p>Sample data - replace with your own.</p>'), 'A chart of coffee sales this week', 'Coffee marked');
  ok(chartLines(m).length === 0, 'and the same chart marked as sample data says nothing', m);
  const s = await notes(design('Coffee sales', ['Mon', 'Tue'], [40, 55], '<p>Source: till records, week 50.</p>'), 'A chart of coffee sales this week', 'Coffee sourced');
  ok(chartLines(s).length === 0, 'nor does one that names where its figures come from', s);
}

section('Labels and values that do not pair up, and gaps nobody mentions');
{
  const n = await notes(design('Visitors', ['Jan', 'Feb', 'Mar', 'Apr'], [10, null, 30], '<p>Sample data.</p>'), 'A visitors chart', 'Visitors');
  ok(n.some(t => t === '“Visitors” has 4 labels but 3 values (“Sales”).'), 'four months and three values', n);
  ok(n.some(t => t === '“Visitors” has missing values the page does not mention (1).'), 'and a gap that is never mentioned', n);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-designs-chart-is-checked-against-its-numbers') > 0) process.exitCode = 1;
done();
