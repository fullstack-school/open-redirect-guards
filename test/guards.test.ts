import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GUARDS, PAYLOADS } from '../src/guards.ts';

const ORIGIN = 'https://app.shop.test';
const safe = GUARDS['parsed-href'];

test('the parsed path of /.//evil.test/ is //evil.test/, on the right origin', () => {
  const url = new URL(PAYLOADS['/.//'], ORIGIN);
  assert.equal(url.origin, ORIGIN);
  assert.equal(url.pathname, '//evil.test/');
  assert.equal(
    GUARDS['parsed-path'](PAYLOADS['/.//'], ORIGIN),
    '//evil.test/',
  );
});

test('the URL parser reads /\\ and a tab as //, so the origin check sees evil.test', () => {
  assert.equal(
    new URL(PAYLOADS['/\\'], ORIGIN).origin,
    'https://evil.test',
  );
  assert.equal(
    new URL(PAYLOADS.tab, ORIGIN).origin,
    'https://evil.test',
  );
});

// #region safeRedirectTest
test('the fix keeps every payload on the app', () => {
  for (const payload of Object.values(PAYLOADS)) {
    assert.equal(
      new URL(safe(payload, ORIGIN)).origin,
      ORIGIN,
      payload,
    );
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
  assert.equal(
    safe('/orders/42?tab=items#top', ORIGIN),
    `${ORIGIN}/orders/42?tab=items#top`,
  );
  assert.equal(safe('/billing', ORIGIN), `${ORIGIN}/billing`);
});
// #endregion safeRedirectTest
