/* WHAT A REAL HOSTED BROWSER HAS THAT EVERY STAND-IN HERE LEFT OUT (Dec 23).

   Six suites each drew a browser of their own, and each drew one kinder than the real thing: it had a
   `launch`, its pages were waited for where the real library answers at once, there was one tab, and
   nothing behind it. All green, over a feature that could not have started once (LESSONS 794).
   smoke-browser.mjs asks a real one; these are the parts the suites need of it.

     tabs(page, hidden)  for a stand-in browser: `target()` is the browser's own gate, where what every tab
                     asks for comes by - `gate.on` counts how often it was put on, `gate.ask(url)` sends
                     a request through it the way a new tab would and says what became of it - and
                     `pages()` is the page AND the blank tab a browser starts with, listed last: the
                     order nothing may be read from. The page says that it is in front, unless `hidden()`
                     says it is not.
     realBinding(f)  a binding as a deployment has it: `fetch`, and "function" to any other name asked
                     of it, because whatever is called on it is passed on. */
export function tabs(page, hidden = () => false) {
  /* What every real page can be asked, for a stand-in page that does not say otherwise. */
  if (page) for (const [name, f] of Object.entries({ off() {}, mainFrame() { return 'main'; }, async waitForNavigation() {}, async waitForNetworkIdle() {} })) if (!page[name]) page[name] = f;
  if (page) { const own = page.evaluate; page.evaluate = async function (x, ...more) { return x === 'document.visibilityState' ? (hidden() ? 'hidden' : 'visible') : own ? own.call(this, x, ...more) : undefined; }; }
  const gate = { on: 0, hear: null, said: null, ask(url, type = 'Document') {
    gate.said = null; if (!gate.hear) return 'nobody is there';
    gate.hear({ requestId: 'r1', request: { url }, resourceType: type });
    return gate.said === 'Fetch.failRequest' ? 'stopped' : gate.said === 'Fetch.continueRequest' ? 'let through' : 'left hanging';
  } };
  const session = {
    on(what, f) { if (what === 'Fetch.requestPaused') gate.hear = f; },
    async send(what) { if (what === 'Fetch.enable') gate.on++; else gate.said = what; return {}; },
  };
  const blank = { url: () => 'about:blank', on() {}, off() {}, async setRequestInterception() {}, async setViewport() {}, async evaluate() { return 'hidden'; },
    async screenshot() { return Buffer.from('blank').toString('base64'); } };
  return { gate, target: () => ({ createCDPSession: async () => session }), pages: async () => [page, blank] };
}
export function realBinding(fetch) {
  return new Proxy({}, {
    get: (_, name) => name === 'fetch' ? fetch : typeof name === 'symbol' || name === 'then' ? undefined
      : async () => { throw new TypeError(`The RPC receiver does not implement the method "${name}".`); },
    has: () => true,
  });
}
