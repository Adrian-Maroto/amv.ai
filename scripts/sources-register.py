"""THE CANDIDATE SOURCES, CLASSIFIED AND MAPPED (owner's collection, Dec 9).

Reads data/sources/candidates.json - the 147 candidate resources from the
owner's AMV Intelligence Infrastructure Collection, merged from its nine
registries - and writes docs/SOURCES.md: each one in one of the ten classes
the directive names, what AMV already has in its place, and the decision.

Nothing here enables anything. Every candidate stays `enabled: false` until
its licence, commercial use, access, cost and the owner's approval are
recorded; the-candidate-sources-stay-off checks that, and that the page is
this script's output. Run: python3 scripts/sources-register.py
"""
import json, os, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = json.load(open(os.path.join(ROOT, 'data', 'sources', 'candidates.json'), encoding='utf-8'))

CLASSES = ['Knowledge dataset', 'Academic resource', 'Live API', 'Software library', 'Documentation',
           'Computational tool', 'Evaluation benchmark', 'Infrastructure service', 'Security framework',
           'Design and rendering resource']

# (class, what AMV has in its place today, decision)
SAME = {}
def put(names, cls, today, decision):
    for n in names.split('|'):
        SAME[n] = (cls, today, decision)

put('Wikipedia dumps|Wikidata|Project Gutenberg|OpenStax|MIT OCW|Open Textbook Library|OAPEN|DOAB|Smithsonian Open Access|Europeana|CommonLit|WordNet|Universal Dependencies|OPUS|Our World in Data|UN Data|FAOSTAT|WHO data|OpenStreetMap|CERN',
    'Knowledge dataset', 'Wikidata is already read, selectively, by the country-data workflow (scripts/country-data.mjs). Nothing else is stored; facts come from the engine and live web search.',
    'Shared collection candidate. Needs the owner: storage and licence per source, and a shared index separate from people\'s own files. No bulk download (BULK_DATA_NOTES).')
put('arXiv|OpenAlex|Semantic Scholar|PubMed|Crossref|CORE|Europe PMC|DataCite|Unpaywall|DOAJ|NASA',
    'Academic resource', 'Research runs through the engine\'s web search and page reading; no academic API is called directly.',
    'First adapters to propose: free metadata APIs (Crossref, OpenAlex, arXiv, PubMed, Europe PMC) would give real DOIs, dates and authors for citations. Needs: terms checked, polite-use limits, the owner\'s approval.')
put('FRED|World Bank|IMF|OECD|SEC EDGAR|BLS|Eurostat|Alpha Vantage|BIS|US Census API|NOAA|USGS|ClinicalTrials.gov|GovInfo|Library of Congress|CourtListener|Congress|Open Library|GDELT',
    'Live API', 'Current figures come from web search; no statistics API is called directly.',
    'Prefer live API over storage (the directive). Each needs its terms, any key and its limits checked; propose after the academic adapters. Any paid tier needs approval first.')
put('Stanford Encyclopedia|Internet Encyclopedia|National Archives|Avalon Project|EUR-Lex|Purdue OWL',
    'Knowledge dataset', 'Read through web search when relevant.',
    'Read selectively by search and page reading; no copy kept. Each site\'s terms are checked before anything from it is stored.')
put('Brave Search|Tavily|Exa|Firecrawl',
    'Live API', 'Web search and page reading are the engine provider\'s own server tools (findings 12-13 in docs/CHAT-AUDIT.md), metered per search.',
    'Not adopted now: a second search provider duplicates the first. Revisit only if measured research quality or cost calls for it; each has its own pricing, so approval first.')
put('RSS|Schema.org',
    'Documentation', 'Pages are read as pages; feeds and page metadata are not parsed separately today.',
    'Standards, nothing to enable.')
put('LanguageTool',
    'Software library', 'Grammar and spelling are the engine\'s, checked by the writing rules.',
    'Not adopted: a separate grammar server adds a host and a cost for little over the engine.')
put('SymPy|NumPy|SciPy|Pandas|Matplotlib',
    'Software library', 'Python runs in the code sandbox (Pyodide in a sandboxed frame with no network but the runtime host); packages a program imports are loaded on demand.',
    'In use through the sandbox. To verify: each loads and runs there (a suite per package), with timeouts.')
put('Lean Mathlib|NIST DLMF|Wolfram',
    'Computational tool', 'Maths is worked by the engine and checked by the sandbox where a program can run it.',
    'Wolfram\'s API has its own terms and pricing: approval first. Lean needs a server to run proofs: not now. DLMF is a reference to cite.')
put('Jupyter|Hypothesis|DuckDB|PyMuPDF|Docling|Tika|Tesseract|OpenPyXL|python-docx|PptxGenJS|ReportLab|FFmpeg',
    'Software library', 'Files are read in the page (05b-file-reader.js) and written by office.js; PDFs and pictures are read by the engine page by page.',
    'Not adopted while the page reads and writes these formats itself; each would be a dependency or a server. Revisit per measured failure (a file AMV cannot read).')
put('KaTeX|MathJax',
    'Design and rendering resource', 'KaTeX renders maths, fetched only when a formula appears.',
    'KaTeX in use; MathJax would duplicate it.')
put('Plotly|ECharts|D3|Mermaid|Vega-Lite|Observable Plot',
    'Design and rendering resource', 'Charts, graphs, histograms, waterfalls, formulas with sliders, flowcharts and timelines are drawn by pieces.js from checked data (finding 15).',
    'Not adopted: each is a large dependency on every answer with a chart, and the drawings it adds are being built in pieces.js. Revisit for maps and network diagrams.')
put('WCAG|CommonMark|Unicode CLDR',
    'Documentation', 'Accessibility suites, the answer renderer and the language packs follow these.',
    'Standards, nothing to enable.')
put('MDN|GitHub|Python|TypeScript|React|Node.js|PostgreSQL|OpenAI API docs|Anthropic docs',
    'Documentation', 'Read when needed; GitHub is used through the person\'s own grant.',
    'Documentation, nothing to enable. AMV has no React or TypeScript by design.')
put('OWASP|OWASP GenAI|NIST AI RMF|SLSA|OpenSSF|OAuth specifications|Model Context Protocol',
    'Security framework', 'Security is measured by breaking it (docs/TRUST-AUDIT.md); connectors are MCP; sign-in follows OAuth and OpenID Connect.',
    'Frameworks to audit against; nothing to enable.')
put('gVisor|Firecracker|Playwright',
    'Infrastructure service', 'Programs run in the browser sandbox; the cloud computer runs in a container; AMV\'s own browser is Playwright on the person\'s machine.',
    'In use where named; a micro-VM per run would need infrastructure the owner approves.')
put('pgvector|Qdrant|Pinecone|OpenSearch|Redis|S3|R2|Temporal|LlamaIndex|Langfuse|OpenTelemetry|k6',
    'Infrastructure service', 'Storage is KV and R2; each account\'s files are in a Vectorize index filtered to that account (87-file-index.js); search by meaning with a multilingual model (79-meaning.js); scheduled work runs on the cron.',
    'Not adopted while Cloudflare\'s services cover it. k6 for staged load tests is the first to propose; a separate vector or workflow service only on measured need.')
put('MATH|GSM8K|SWE-bench|HumanEval|MMLU-Pro|GPQA|BIG-Bench Hard|IFEval|TruthfulQA|SimpleQA|LiveCodeBench|LongBench|RULER|GAIA|MMMU|ChartQA|DocVQA|MT-Bench|HELM|Inspect AI|Ragas|promptfoo',
    'Evaluation benchmark', 'AMV\'s own 308-prompt set (tests/bench) with the brief\'s rubric.',
    'Held out: never in any index AMV answers from. Running any needs the engine key. Licence and access terms are checked per set before use; some sets are gated.')

def main():
    rows = []
    missing = [r['name'] for r in SRC if r['name'] not in SAME]
    if missing:
        raise SystemExit('not classified: ' + ', '.join(missing))
    by = collections.defaultdict(list)
    for r in SRC:
        cls, today, decision = SAME[r['name']]
        by[cls].append((r, today, decision))
    out = ['# Candidate sources: classified, mapped, all off', '',
           'From the owner\'s AMV Intelligence Infrastructure Collection (Dec 9): ' + str(len(SRC)) + ' candidate resources across nine registries, merged in `data/sources/candidates.json`. The collection is a registry, not data: nothing was downloaded, and **every source is off** (`enabled: false`). A source is switched on only with its licence, commercial use, access method, cost limit and the owner\'s approval recorded beside it (the form in `data/sources/source_review_template.json`, from the collection), and `the-candidate-sources-stay-off` fails otherwise.', '',
           'Generated by `scripts/sources-register.py`; edit the script, not this page.', '',
           '| Class | Sources |', '|---|---|']
    for c in CLASSES:
        out.append('| ' + c + ' | ' + str(len(by.get(c, []))) + ' |')
    out.append('')
    for c in CLASSES:
        items = by.get(c, [])
        if not items: continue
        out += ['## ' + c, '']
        groups = collections.OrderedDict()
        for r, today, decision in sorted(items, key=lambda x: x[0]['name'].lower()):
            groups.setdefault((today, decision), []).append(r)
        for (today, decision), rs in groups.items():
            out.append('**' + ', '.join('[' + r['name'] + '](' + r['url'] + ')' for r in rs) + '**')
            out.append('')
            out.append('- AMV today: ' + today)
            out.append('- Decision: ' + decision)
            out.append('')
    open(os.path.join(ROOT, 'docs', 'SOURCES.md'), 'w', encoding='utf-8').write('\n'.join(out))
    print(len(SRC), 'sources;', ', '.join(c + ' ' + str(len(by.get(c, []))) for c in CLASSES))

if __name__ == '__main__':
    main()
