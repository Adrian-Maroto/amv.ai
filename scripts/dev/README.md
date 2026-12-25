# Helpers used while working (not part of the product, never published)

Everything they write goes to `$AMV_SCRATCH` (default `/tmp/amv-dev`).

| Helper | What it does |
|---|---|
| `some.sh 4 suite-a suite-b` | browser suites side by side, failures only (names without `.test.mjs`; `LINES_MAX=14 W=900` shows more) |
| `wk.sh 3 tests/worker/x.test.mjs …` | Worker suites side by side, failures only |
| `pushrun.sh message-file name` | one commit with your work on top of `main` (or of what waits on the branch, `AMV_BRANCH`), and the complete run asked for |
| `watch.sh "$(cat /tmp/amv-dev/name.commit)"` | waits for that run and says what failed (run it in the background) |
| `tomain.sh name` | moves `main` forward to exactly that commit, once its complete run is green; the branch and `main` are then the same |
| `fails.py folder 300` | every failing check of a run once, from the logs `watch.sh` saved |
| `brkone.py tree list.json` | breaks protections on purpose, one at a time, and says which suite noticed (`[{name,f,a,b,s}]`) |
| `tr-load.py file.txt` then `tr-mixed.py` then `tr-add.py` | new sentences in the 17 languages: blocks of `@ English` and 17 lines (es zh hi ar pt fr de ja ru id bn ur tr vi it ko ta), checked for placeholders, alphabets and formality, then added to the newest `src/i18n/` file (a new file starts at a megabyte); after it `node build.mjs` and `node scripts/i18n-approve.mjs --check` |
| `mail-add.py . file.txt` | the same for the server's emails (`76-email-words.js`): 18 lines, English first |
| `look.mjs "English"` | what a sentence says today in all seventeen |
| `gone.mjs [from] [to]` | which names and which wording a change took out that a suite still uses, and which suites cut out a function that changed (run it before the push) |
| `press.mjs <screens>` | presses every control of the screens named once, as somebody signed in, and lists what errors, does nothing, is covered or does not close |
| `css-gone.py <commit>` | which style rules of that commit are gone and still had a living name in them (run it after taking styles out) |
| `have.mjs` | reads sentences from standard input and says which are new |
| `said.mjs file` | which sentences of a file (one a line) are in all seventeen languages, and which are in none |
