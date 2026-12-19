import assert from 'node:assert/strict';
import type { RequestListener } from 'node:http';
import { after, before, test } from 'node:test';
import { Browser } from '../src/browser.ts';
import { PAYLOADS } from '../src/guards.ts';
import { land } from '../src/land.ts';
import { format, type Row, runMatrix } from '../src/matrix.ts';
import { startServer } from '../src/server.ts';

/** Payloads that end on evil.test, per sink and guard. Every other cell stays on app.shop.test. */
const ESCAPES: Record<string, string[]> = {
  'server slash': ['//', '/\\'],
  'server no-double': ['/\\'],
  'server no-backslash': [],
  'server prefix-origin': ['@'],
  'server parsed-path': ['/.//'],
  'server parsed-href': [],
  'client slash': ['//', '/\\', 'tab'],
  'client no-double': ['/\\', 'tab'],
  'client no-backslash': ['tab'],
  'client prefix-origin': ['@'],
  'client parsed-path': ['/.//'],
  'client parsed-href': [],
};

let rows: Row[];
before(async () => {
  ({ rows } = await runMatrix());
  console.log(format(rows));
});

for (const [key, escapes] of Object.entries(ESCAPES)) {
  test(`${key}: ${escapes.length ? escapes.join(' ') : 'no payload'} reaches evil.test in Chrome`, () => {
    const [sink, guard] = key.split(' ');
    const row = rows.find((r) => r.sink === sink && r.guard === guard);
    assert.ok(row, key);
    const got = Object.entries(row.landed)
      .filter(([, host]) => host === 'evil.test')
      .map(([name]) => name);
    assert.deepEqual(got, escapes);
  });
}

test('every payload beats at least one guard; only parsed-href keeps all ten on the app', () => {
  for (const name of Object.keys(PAYLOADS)) {
    assert.ok(
      rows.some((r) => r.landed[name] === 'evil.test'),
      name,
    );
  }
  const clean = rows.filter((r) =>
    Object.values(r.landed).every((h) => h === 'app.shop.test'),
  );
  assert.deepEqual(
    clean.map((r) => `${r.sink} ${r.guard}`),
    ['server no-backslash', 'server parsed-href', 'client parsed-href'],
  );
});

let raw: Awaited<ReturnType<typeof startServer>>;
let browser: Browser;
before(async () => {
  // No framework: the guard's output goes into Location as is, the way a hand-rolled handler or a proxy writes it.
  const handler: RequestListener = (req, res) => {
    const url = new URL(req.url ?? '/', 'https://app.shop.test');
    if (url.pathname === '/login' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => {
        body += c;
      });
      req.on('end', () => {
        const next = new URLSearchParams(body).get('next') ?? '/';
        const ok =
          next.startsWith('/') &&
          !next.startsWith('//') &&
          !next.includes('\\');
        res.writeHead(302, { location: ok ? next : '/' });
        res.end();
      });
      return;
    }
    if (url.pathname === '/login') {
      res.writeHead(200, { 'content-type': 'text/html' });
      const next = (url.searchParams.get('next') ?? '/').replace(
        /"/g,
        '&quot;',
      );
      res.end(
        `<form method="post" action="/login"><input type="hidden" name="next" value="${next}"><input name="email"><input name="password"></form>`,
      );
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('app.shop.test');
  };
  raw = await startServer(handler);
  browser = await Browser.launch(raw.port);
});
after(async () => {
  await browser?.close();
  await raw?.close();
});

test('without Express encoding it, the tab beats the no-backslash check on the server too', async () => {
  const landed = await land(
    browser,
    new URLSearchParams({ next: PAYLOADS.tab }).toString(),
  );
  assert.equal(landed.host, 'evil.test');
});
