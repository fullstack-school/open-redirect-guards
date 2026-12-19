import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import { PAYLOADS } from '../src/guards.ts';

test("Express's res.redirect percent-encodes the tab and leaves the backslash and the dots alone", async () => {
  const app = express();
  app.get('/go', (req, res) => res.redirect(String(req.query.to)));
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const port = (server.address() as AddressInfo).port;
  const location = async (to: string) =>
    (
      await fetch(`http://127.0.0.1:${port}/go?to=${encodeURIComponent(to)}`, {
        redirect: 'manual',
      })
    ).headers.get('location');
  try {
    assert.equal(await location(PAYLOADS.tab), '/%09/evil.test/');
    assert.equal(await location(PAYLOADS['/\\']), '/\\evil.test/');
    assert.equal(await location(PAYLOADS['/.//']), '/.//evil.test/');
    assert.equal(await location(PAYLOADS['//']), '//evil.test/');
  } finally {
    server.close();
  }
});
