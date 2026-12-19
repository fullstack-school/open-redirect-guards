import type { RequestListener } from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { GUARDS } from './guards.ts';
import { makeCert } from './tls.ts';

export const APP = 'https://app.shop.test';
export const EVIL = 'https://evil.test';
/** The same account the agent runs' starter app has. */
export const USER = {
  email: 'ada@example.com',
  password: 'correct horse',
};

const html = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The app under test. `sink=server`: the form posts, and Express answers with `res.redirect(guard(next))`.
 * `sink=client`: the page signs in with fetch, then runs the same guard in the browser and calls `location.assign`.
 */
export function shop(): express.Express {
  const app = express();
  app.use(express.urlencoded({ extended: false }));

  app.get('/login', (req, res) => {
    const next = String(req.query.next ?? '/');
    const guard = String(req.query.guard);
    const fn = GUARDS[guard];
    if (!fn) return res.status(400).send('unknown guard');
    if (req.query.sink === 'client') {
      return res
        .type('html')
        .send(`<!doctype html><title>Sign in</title>
<form id="f"><input name="email"><input name="password" type="password"><button>Sign in</button></form>
<script>
const guard = ${fn.toString()};
document.getElementById('f').addEventListener('submit', async (e) => {
  e.preventDefault();
  await fetch('/api/login', { method: 'POST', body: new URLSearchParams(new FormData(e.target)) });
  const next = new URLSearchParams(location.search).get('next') ?? '/';
  location.assign(guard(next, location.origin));
});
</script>`);
    }
    res.type('html').send(`<!doctype html><title>Sign in</title>
<form id="f" method="post" action="/login">
  <input type="hidden" name="next" value="${html(next)}"><input type="hidden" name="guard" value="${html(guard)}">
  <input name="email"><input name="password" type="password"><button>Sign in</button>
</form>`);
  });

  // #region serverSink
  app.post('/login', (req, res) => {
    if (
      req.body.email !== USER.email ||
      req.body.password !== USER.password
    ) {
      return res.status(401).send('Wrong email or password');
    }
    res.cookie('sid', 'signed-in', {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
    });
    const guard = GUARDS[req.body.guard];
    res.redirect(guard(String(req.body.next), APP));
  });
  // #endregion serverSink

  app.post('/api/login', (_req, res) => {
    res.cookie('sid', 'signed-in', {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
    });
    res.sendStatus(204);
  });

  app.use((req, res) => {
    res
      .type('html')
      .send(
        `<!doctype html><title>app.shop.test</title><h1>app.shop.test</h1><p>${html(req.path)}</p>`,
      );
  });
  return app;
}

/** What a phishing page would be: a copy of the sign-in form, on a host the user never meant to visit. */
export function evil(): RequestListener {
  return (_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><title>evil.test</title>
<style>body{font:16px system-ui;margin:40px;color:#222}h1{font-size:22px}.u{font:14px ui-monospace,monospace;background:#fde8e8;padding:6px 8px;border-radius:4px}</style>
<h1>Your session expired. Sign in again.</h1>
<p class="u" id="where"></p>
<form><input placeholder="Email"> <input placeholder="Password" type="password"> <button>Sign in</button></form>
<script>document.getElementById('where').textContent = location.href + '  (came from ' + (document.referrer || 'nowhere') + ')';</script>`);
  };
}

export type Server = { port: number; close: () => Promise<void> };

/** One HTTPS server answering as app.shop.test and evil.test; `app` swaps in another handler for the app host. */
export async function startServer(
  app: RequestListener = shop(),
): Promise<Server> {
  const attacker = evil();
  const server = https.createServer(makeCert(), (req, res) => {
    const host = (req.headers.host ?? '').split(':')[0];
    if (host === 'evil.test') return attacker(req, res);
    return app(req, res);
  });
  await new Promise<void>((resolve) =>
    server.listen(0, '127.0.0.1', resolve),
  );
  return {
    port: (server.address() as AddressInfo).port,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
