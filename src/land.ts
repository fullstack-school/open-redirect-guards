import type { Browser } from './browser.ts';
import { APP, USER } from './server.ts';

export type Sink = 'server' | 'client';

/** Where Chrome ended up: the host and path of the page that loaded after sign-in. */
export type Landing = { host: string; href: string };

// #region land
/**
 * Opens the app's sign-in page with `?next=<payload>`, signs in as a real user would (types, presses Sign in)
 * and returns the page Chrome finally shows. `query` is everything after `/login?`, so a test can send any
 * parameter name an agent picked.
 */
export async function land(
  browser: Browser,
  query: string,
): Promise<Landing> {
  const page = await browser.newPage();
  try {
    await page.goto(`${APP}/login?${query}`);
    const arrived = page.loaded();
    await page.run(`(() => {
      document.querySelector('[name=email]').value = ${JSON.stringify(USER.email)};
      document.querySelector('[name=password]').value = ${JSON.stringify(USER.password)};
      document.querySelector('form').requestSubmit();
    })()`);
    await arrived;
    const href = await page.run<string>('location.href');
    return { host: new URL(href).host, href };
  } finally {
    await page.close();
  }
}
// #endregion land

export function guardQuery(
  guard: string,
  sink: Sink,
  payload: string,
): string {
  return new URLSearchParams({ next: payload, guard, sink }).toString();
}
