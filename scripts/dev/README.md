# Helpers used while working (not part of the product, never published)

Everything they write goes to `$AMV_SCRATCH` (default `/tmp/amv-dev`).

| Helper | What it does |
|---|---|
| `some.sh 4 suite-a suite-b` | browser suites side by side, failures only (names without `.test.mjs`; `LINES_MAX=14 W=900` shows more) |
| `wk.sh 3 tests/worker/x.test.mjs …` | Worker suites side by side, failures only |
| `pushrun.sh "message" name` | puts the last local commit's tree on the working branch and asks GitHub for the complete run |
| `watch.sh "$(cat /tmp/amv-dev/name.commit)"` | waits for that run and says what failed (run it in the background) |
| `tomain.sh name message-file` | puts exactly the tree that passed on `main`, fast-forward only |
| `fails.py folder 300` | every failing check of a run once, from the logs `watch.sh` saved |
| `brkone.py tree list.json` | breaks protections on purpose, one at a time, and says which suite noticed (`[{name,f,a,b,s}]`) |
| `tr-load.py file.txt` then `tr-mixed.py` then `tr-add.py` | new sentences in the 17 languages: blocks of `@ English` and 17 lines (es zh hi ar pt fr de ja ru id bn ur tr vi it ko ta), checked for placeholders, alphabets and formality, then added to `src/i18n/code-18.json`; after it `node build.mjs` and `node scripts/i18n-approve.mjs --check` |
| `mail-add.py . file.txt` | the same for the server's emails (`76-email-words.js`): 18 lines, English first |
| `look.mjs "English"` | what a sentence says today in all seventeen |
| `have.mjs` | reads sentences from standard input and says which are new |
| `english-only.json` | sentences found in the source without a translation, by file (Dec 22; some are not for people - read before translating) |
