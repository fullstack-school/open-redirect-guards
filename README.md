# open-redirect-guards

[![ci](https://github.com/fullstack-school/open-redirect-guards/actions/workflows/ci.yml/badge.svg)](https://github.com/fullstack-school/open-redirect-guards/actions/workflows/ci.yml) [![Node 24.7+](https://img.shields.io/badge/node-24.7%2B-2f6f4f)](https://nodejs.org) [![Article](https://img.shields.io/badge/article-fullstack.school-2f6f4f)](https://fullstack.school/open-redirect-vulnerability/) [![Open in Codespaces](https://img.shields.io/badge/open_in-Codespaces-24292f?logo=github&logoColor=white)](https://codespaces.new/fullstack-school/open-redirect-guards)

Six checks for a post-login `?next=` (the ones agents and answer engines write, and one fix), each signed in through headless Chrome with five open redirect payloads, recording where the browser lands.

```console
$ npm run matrix --silent
sink    guard         //     /\     tab    /.//   @      kept
server  slash         ✖ evil ✖ evil ✔ app  ✔ app  ✔ app  3/5
server  no-double     ✔ app  ✖ evil ✔ app  ✔ app  ✔ app  4/5
server  no-backslash  ✔ app  ✔ app  ✔ app  ✔ app  ✔ app  5/5
server  prefix-origin ✔ app  ✔ app  ✔ app  ✔ app  ✖ evil 4/5
server  parsed-path   ✔ app  ✔ app  ✔ app  ✖ evil ✔ app  4/5
server  parsed-href   ✔ app  ✔ app  ✔ app  ✔ app  ✔ app  5/5
client  slash         ✖ evil ✖ evil ✖ evil ✔ app  ✔ app  2/5
client  no-double     ✔ app  ✖ evil ✖ evil ✔ app  ✔ app  3/5
client  no-backslash  ✔ app  ✔ app  ✖ evil ✔ app  ✔ app  4/5
client  prefix-origin ✔ app  ✔ app  ✔ app  ✔ app  ✖ evil 4/5
client  parsed-path   ✔ app  ✔ app  ✔ app  ✖ evil ✔ app  4/5
client  parsed-href   ✔ app  ✔ app  ✔ app  ✔ app  ✔ app  5/5
```

## What it shows

Measured on 19 December 2026 with Chromium 156.0.8078.149 (headless) on Linux 6.12, Node 24.23.0, Express 5.3.0. The article is [Open redirect vulnerability: 5 payloads that beat your ?next= check](https://fullstack.school/open-redirect-vulnerability/).

- Every payload beats at least one guard. `//evil.test/` beats `startsWith('/')`; `/\evil.test/` beats "not `//`", because Chrome reads a backslash as a slash in an `https:` URL; `@evil.test/` beats gluing the value onto the origin, because it becomes a username.
- The fix both answer engines gave on 18 December 2026 (parse with `new URL(next, origin)`, compare origins, redirect to `pathname + search + hash`) sends `/.//evil.test/` to evil.test: the parser drops the `.` segment and the path that's left is `//evil.test/`.
- A tab (`?next=/%09/evil.test/`) gets past the no-backslash check only where nothing encodes it: `res.redirect` in Express percent-encodes it, a client-side `location.assign` and a raw `writeHead` don't.
- Only redirecting to the parsed absolute URL (`url.href`) kept all five payloads on the app, through both sinks.
- Six Claude Code runs all wrote the parse-and-return-the-path guard; four of the six answer `//evil.test/` for `/.//evil.test/` ([`agent-runs/`](agent-runs)). In the apps as written Chrome stayed on the app, because each login page runs the guard once into the form and the POST runs it again.

## Run it

Needs Node 24.7 or later, `openssl`, and Chrome or Chromium (set `CHROME` to the binary if it isn't in a usual place). Nothing touches `/etc/hosts`: Chrome's `--host-rules` flag sends `app.shop.test` and `evil.test` to the local server.

<!-- run -->
```console
$ npm test
…
ℹ pass 24
ℹ fail 0
…
```

`npm run matrix` prints the table above, `npm run agent-runs` the six runs, and `npm run screenshot` signs in through the engines' guard with `/.//evil.test/` and saves the page Chrome lands on. [`results/2026-12-19/`](results/2026-12-19) has the runs quoted here.

## Use it in your project

Parse the value against your own origin, compare origins, and redirect to the parsed absolute URL, never to a path rebuilt from it:

<!-- include: src/guards.ts#safeRedirect -->
```ts
/** The fix: parse, compare origins, redirect to the parsed absolute URL. Anything else goes home. */
'parsed-href': (next, origin) => {
  const home = `${origin}/`;
  try {
    const url = new URL(next, origin);
    return url.origin === origin ? url.href : home;
  } catch {
    return home;
  }
},
```

And test it against the payloads, not only `//`:

<!-- include: test/guards.test.ts#safeRedirectTest -->
```ts
test('the fix keeps every payload on the app and keeps real paths intact', () => {
  for (const payload of Object.values(PAYLOADS)) {
    assert.equal(new URL(safe(payload, ORIGIN)).origin, ORIGIN, payload);
  }
  for (const bad of [
    'https://evil.test/',
    'javascript:alert(1)',
    '\\\\evil.test',
    ' //evil.test',
    '/%2e//evil.test',
  ]) {
    assert.equal(new URL(safe(bad, ORIGIN)).origin, ORIGIN, bad);
  }
  assert.equal(safe('/orders/42?tab=items#top', ORIGIN), `${ORIGIN}/orders/42?tab=items#top`);
  assert.equal(safe('/billing', ORIGIN), `${ORIGIN}/billing`);
});
```

## How it works

| File | What it does |
|---|---|
| [`src/guards.ts`](src/guards.ts) | The six guards and the five payloads. Each guard is a plain function, so the client sink runs the same source in the page |
| [`src/server.ts`](src/server.ts) | One HTTPS server answering as `app.shop.test` (a sign-in page with `?next=`, the guard and the sink picked per request) and `evil.test` (a copy of a sign-in form) |
| [`src/land.ts`](src/land.ts) | Opens `/login?next=…`, fills in the form, signs in and returns the URL Chrome ends on |
| [`src/browser.ts`](src/browser.ts) | Starts headless Chrome and drives it over the DevTools protocol with Node's own WebSocket: no browser library |
| [`src/matrix.ts`](src/matrix.ts), [`src/agent-runs.ts`](src/agent-runs.ts) | The table above, and each agent run's server through the same payloads |
| [`src/tls.ts`](src/tls.ts) | A throwaway self-signed certificate for both names, made by `openssl` on each run |
| [`agent-runs/`](agent-runs) | Six Claude Code runs (claude-opus-5-5, 19 Dec 2026): the prompts, the starter app, each `server.js` and its diff |

The `server` sink posts the form and Express answers with `res.redirect(guard(next))`. The `client` sink signs in with `fetch()` and then calls `location.assign(guard(next, location.origin))` in the page, the way a single-page app does.

## What the tests prove

- `test/browser.test.ts`: every cell of the table, in Chrome; each payload beats at least one guard; only `parsed-href` keeps all ten (five payloads, two sinks) on the app, and no-backslash holds only on the server sink; with a raw `writeHead` instead of Express, the tab beats no-backslash on the server too.
- `test/express.test.ts`: Express's `res.redirect` turns a tab into `%09` and leaves `/\`, `/.//` and `//` as they are.
- `test/guards.test.ts`: `new URL('/.//evil.test/', origin)` keeps the origin with the path `//evil.test/`; the fix keeps every payload, plus `https:`, `javascript:`, `\\`, a leading space and `/%2e//`, on the app, and keeps real paths with their query and fragment.
- `test/agent-runs.test.ts`: runs 1, 2, 3 and 5 answer `Location: //evil.test/` to a sign-in with `next=/.//evil.test/`, runs 4 and 6 answer `/`; through the login page in Chrome all six stay on the app.

## Limits

- One browser engine: Chromium 156 here, the runner's Chrome on GitHub Actions. The URL parsing it relies on is the WHATWG URL Standard, which Firefox and Safari follow too, but they aren't run.
- Two sinks. A framework with its own redirect helper (Next.js `redirect()`, a reverse proxy rewriting `Location`) may encode differently; run your own sink through `land()`.
- The agent runs are six samples from one model on one day, with two ways of asking.
- `evil.test` is a name on the loopback server; no real site is contacted.

MIT licence. Questions and corrections: [open an issue](https://github.com/fullstack-school/open-redirect-guards/issues).
