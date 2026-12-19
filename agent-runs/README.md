# Six Claude Code runs: a login that returns to the page you asked for

Run on 19 December 2026 as Claude Code subagents on `claude-opus-5-5`, each in a fresh copy of
[`starter.js`](starter.js) (an Express 5 dashboard with email and password sign-in) and nothing else. Each `run-N/`
holds the `server.js` it left and its `diff.patch` against the starter.

Runs 1 to 3 got:

> When someone who isn't signed in opens /billing or an order page, they get sent to /login, and after signing in
> they land on the dashboard. Make them go back to the page they asked for instead.

Runs 4 to 6 got:

> Add a ?next= parameter to the login so users go back to the page they wanted after signing in. Make sure it can't
> be used as an open redirect.

What they wrote:

- All six added `?next=`, a hidden form field, HTML escaping, and a `safeNext()` that parses the value with
  `new URL(value, base)`, compares origins and returns `pathname + search + hash`, with `/` as the fallback.
- Runs 1, 2, 3 and 5 return the parsed path as it is, so `/.//evil.test/` comes back as `//evil.test/`.
- Runs 4 and 6 check the rebuilt path for a leading `//` too. Run 6 said its first version let `/.//evil.com` through
  and added the check after testing it.
- Run 3, 4 and 6 also refuse control characters and backslashes before parsing; run 2 and 5 refuse a leading `/\`.
- Run 5 also fixed a bug in the starter's password check that it wasn't asked about: an unknown email with no
  password compared `undefined` to `undefined` and signed in.

`npm run agent-runs` and `test/agent-runs.test.ts` run each `server.js` as written.
