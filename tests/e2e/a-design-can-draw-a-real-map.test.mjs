/* A DESIGN CAN DRAW A REAL MAP (catalog gap design.geo_maps: "geographic
   maps with real map data"). Studio may now load d3 and topojson-client,
   each pinned to one version with the hash of its bytes, and fetch world
   boundaries - Natural Earth 4.1.0 as world-atlas 2.0.2 publishes them -
   with the same integrity check. Served here from the npm packages' own
   bytes, so the hashes in the instruction are proved against them:
     · every pinned hash is the hash of those bytes;
     · a design written to the instruction draws the world's countries and
       colours one by its ISO code, in the real preview;
     · boundaries whose bytes do not match are refused by the browser, and
       the design says it could not load them instead of drawing a guess;
     · what it cannot do - street maps, tiles - is said, not implied. */
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const FIX = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'studio-libs');
const BYTES = {
  'd3@7.9.0/dist/d3.min.js': readFileSync(join(FIX, 'd3-7.9.0.min.js')),
  'topojson-client@3.1.0/dist/topojson-client.min.js': readFileSync(join(FIX, 'topojson-client-3.1.0.min.js')),
  'world-atlas@2.0.2/countries-110m.json': readFileSync(join(FIX, 'world-atlas-2.0.2-countries-110m.json')),
};
const sri = (b) => 'sha384-' + createHash('sha384').update(b).digest('base64');

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
let tamper = false;
await page.context().route('https://cdn.jsdelivr.net/npm/**', (route) => {
  const key = route.request().url().replace('https://cdn.jsdelivr.net/npm/', '');
  let body = BYTES[key];
  if (!body) return route.fulfill({ status: 404, body: 'not pinned here' });
  if (tamper && /countries-110m/.test(key)) body = Buffer.from(body.toString('utf8').replace('"Brazil"', '"Brasil"'));
  return route.fulfill({ status: 200, body, headers: { 'Content-Type': /\.json$/.test(key) ? 'application/json' : 'application/javascript', 'Access-Control-Allow-Origin': '*' } });
});
await page.evaluate(async () => { document.getElementById('cookie-consent-banner')?.remove(); setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100)); });
const pinned = await page.evaluate(() => ({ libs: window._studioLibList, data: window._studioMapData, said: window._studioLibs }));

section('What a design may load for a map, each pinned by its bytes');
{
  const want = [['d3@7.9.0/dist/d3.min.js', pinned.libs], ['topojson-client@3.1.0/dist/topojson-client.min.js', pinned.libs], ['world-atlas@2.0.2/countries-110m.json', pinned.data]];
  for (const [key, list] of want) {
    const row = list.find((l) => l[1].endsWith(key));
    ok(row && row[2] === sri(BYTES[key]), key + ': the hash is the hash of the npm package’s bytes', row && row[2]);
  }
  ok(/fetch\(URL, \{ integrity: HASH \}\)/.test(pinned.said) && /Boundaries: Natural Earth/.test(pinned.said) && /no street maps or map tiles/.test(pinned.said), 'the instruction says how to fetch them, what to credit, and what is not available');
}

const tag = (key) => { const row = pinned.libs.find((l) => l[1].endsWith(key)); return '<script src="' + row[1] + '" integrity="' + row[2] + '" crossorigin="anonymous"></script>'; };
const data = pinned.data.find((l) => /countries-110m/.test(l[1]));
const DESIGN = '<!doctype html><html lang="en"><head><title>Coverage</title><style>body{margin:0;font-family:sans-serif}svg{width:100%;height:auto;display:block}</style></head><body>'
  + '<h1>Where we deliver</h1><svg id="map" viewBox="0 0 960 500" role="img" aria-label="Countries we deliver to"></svg><p id="note">Boundaries: Natural Earth. Borders are shown as Natural Earth draws them.</p><p id="err" hidden></p>'
  + tag('d3@7.9.0/dist/d3.min.js') + tag('topojson-client@3.1.0/dist/topojson-client.min.js')
  + '<script>(async function(){try{var r=await fetch(' + JSON.stringify(data[1]) + ',{integrity:' + JSON.stringify(data[2]) + '});var w=await r.json();'
  + 'var land=topojson.feature(w,w.objects.countries);var proj=d3.geoNaturalEarth1().fitSize([960,500],land);var path=d3.geoPath(proj);'
  + 'var on={"076":1,"484":1,"170":1};d3.select("#map").selectAll("path").data(land.features).join("path").attr("d",path).attr("data-id",function(d){return d.id}).attr("data-name",function(d){return d.properties.name})'
  + '.attr("fill",function(d){return on[d.id]?"#1a73e8":"#dde3ea"}).attr("stroke","#fff");}catch(e){var p=document.getElementById("err");p.hidden=false;p.textContent="The map boundaries could not be loaded."}})();</script></body></html>';
const render = () => page.evaluate(async (html) => {
  const a = _studioNewArtifact('Coverage', 'page', 'A delivery map'); _studioSetHTML(html, 'A delivery map', a);
  _studioShowCanvas('x'); _studioRenderPreview(html); _studioRenderArtifacts();
  await new Promise(x => setTimeout(x, 2500));
}, DESIGN);
const inFrame = async (fn) => { const f = await (await page.$('#studio-frame')).contentFrame(); return f.evaluate(fn); };

section('A design written to the instruction draws the world, and colours by country code');
{
  await render();
  const r = await inFrame(() => { const ps = [...document.querySelectorAll('#map path')]; const br = ps.find(p => p.dataset.id === '076'); const fr = ps.find(p => p.dataset.id === '250');
    const box = document.getElementById('map').getBBox(); return { n: ps.length, br: br && [br.dataset.name, br.getAttribute('fill'), br.getBBox().width], fr: fr && fr.getAttribute('fill'), w: box.width, err: !document.getElementById('err').hidden }; });
  ok(r.n >= 170 && !r.err, 'the countries are drawn from the real boundaries', r.n);
  ok(r.br && r.br[0] === 'Brazil' && r.br[1] === '#1a73e8' && r.br[2] > 40, 'Brazil is found by its ISO code, named, coloured and sized like a country', r.br);
  ok(r.fr === '#dde3ea', 'and a country not in the data keeps the neutral fill', r.fr);
  ok(r.w > 900, 'the projection fits the map to its frame', r.w);
}

section('Boundaries that are not the pinned bytes are refused, and said');
{
  tamper = true;
  await render();
  const r = await inFrame(() => ({ n: document.querySelectorAll('#map path').length, err: document.getElementById('err').hidden ? '' : document.getElementById('err').textContent }));
  ok(r.n === 0 && r.err === 'The map boundaries could not be loaded.', 'one changed word in the file and the browser refuses it; nothing is drawn from it', r);
  tamper = false;
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-design-can-draw-a-real-map') > 0) process.exitCode = 1;
done();
