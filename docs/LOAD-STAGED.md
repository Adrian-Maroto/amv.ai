# Staged load test

Measured 2026-12-13 with `node scripts/load-staged.mjs --stages=50,100,200,400,800 --msgs=10 --write`, Node v22.23.5.

Each stage is a fresh run of `scripts/load-1000.mjs` at that size: everybody signs up and signs in, sends their messages, a tenth of them make a Crew job, and the scheduler runs them. **What this measures is AMV's own code** - the real Worker and the real counter object in one process - with the model, mail and payments answering at once. It is not a measure of Cloudflare's network, a provider's latency or capacity, or many machines. Here every request shares one process and one CPU, so the time per message grows with the crowd; that rise is this machine queueing, and the column to read is the one that must not move - every check held and no server error.

| People | Messages each | Checks held | Server errors | Message p50 / p95 / max (ms) | Sign-up p95 (ms) | Deepest queue | Run (s) |
|---|---|---|---|---|---|---|---|
| 50 | 10 | 7 of 7 | 0 | 59.1 / 108.4 / 146.8 | 555.8 | 2 | 4.8 |
| 100 | 10 | 7 of 7 | 0 | 127.9 / 272.3 / 349.1 | 760.7 | 2 | 7 |
| 200 | 10 | 7 of 7 | 0 | 251.6 / 464.3 / 546.1 | 1380.6 | 2 | 11.4 |
| 400 | 10 | 7 of 7 | 0 | 407.7 / 638.3 / 783.2 | 2194.8 | 2 | 22.2 |
| 800 | 10 | 7 of 7 | 0 | 518.7 / 691.3 / 867.5 | 1560.3 | 2 | 42.1 |

**Peak measured:** 800 people at once with every check held and no server error.
