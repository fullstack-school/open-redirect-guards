import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRun, RUNS } from '../src/agent-runs.ts';

/** Runs 4 and 6 re-check the parsed path for a leading //; 1, 2, 3 and 5 return it as is. */
const RETURNS_DOUBLE_SLASH = [1, 2, 3, 5];

for (const n of RUNS) {
  test(`run ${n}: POST /login with next=/.//evil.test/ answers ${RETURNS_DOUBLE_SLASH.includes(n) ? '//evil.test/' : '/'}; Chrome stays on the app`, async () => {
    const r = await checkRun(n);
    const leaks = RETURNS_DOUBLE_SLASH.includes(n);
    assert.equal(r.location, leaks ? '//evil.test/' : '/');
    // The login page already ran the guard once, so the form carries the cleaned value into the second pass.
    assert.equal(r.hidden, leaks ? '//evil.test/' : '/');
    assert.deepEqual(r.chrome, [
      'app.shop.test',
      'app.shop.test',
      'app.shop.test',
      'app.shop.test',
      'app.shop.test',
    ]);
  });
}
