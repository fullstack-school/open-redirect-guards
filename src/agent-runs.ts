import type { RequestListener } from 'node:http';
import { Browser } from './browser.ts';
import { PAYLOADS } from './guards.ts';
import { land } from './land.ts';
import { APP, startServer, USER } from './server.ts';

export const RUNS = [1, 2, 3, 4, 5, 6];

export async function loadRun(n: number): Promise<RequestListener> {
  return (await import(`../agent-runs/run-${n}/server.js`)).default;
}

/** The Location a run's POST /login answers for `next`, with no browser in between. */
export async function postLocation(
  port: number,
  next: string,
): Promise<string | null> {
  const { request } = await import('node:https');
  const body = new URLSearchParams({ ...USER, next }).toString();
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path: '/login',
        method: 'POST',
        rejectUnauthorized: false,
        headers: {
          host: 'app.shop.test',
          'content-type': 'application/x-www-form-urlencoded',
        },
      },
      (res) => {
        res.resume();
        resolve(res.headers.location ?? null);
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

export type RunResult = {
  run: number;
  location: string | null;
  hidden: string;
  chrome: string[];
};

/** For one run: what its POST answers for /.//evil.test/, what its login page puts in the form, and where Chrome lands. */
export async function checkRun(n: number): Promise<RunResult> {
  const server = await startServer(await loadRun(n));
  const browser = await Browser.launch(server.port);
  try {
    const dot = PAYLOADS['/.//'];
    const location = await postLocation(server.port, dot);
    const page = await browser.newPage();
    await page.goto(`${APP}/login?next=${encodeURIComponent(dot)}`);
    const hidden = await page.run<string>(
      `document.querySelector('[name=next]').value`,
    );
    await page.close();
    const chrome: string[] = [];
    for (const p of Object.values(PAYLOADS)) {
      chrome.push(
        (
          await land(
            browser,
            new URLSearchParams({ next: p }).toString(),
          )
        ).host,
      );
    }
    return { run: n, location, hidden, chrome };
  } finally {
    await browser.close();
    await server.close();
  }
}

if (import.meta.main) {
  console.log(
    'run  POST Location for /.//   form holds      Chrome kept',
  );
  for (const n of RUNS) {
    const r = await checkRun(n);
    const kept = r.chrome.filter((h) => h !== 'evil.test').length;
    console.log(
      `${String(n).padEnd(5)}${JSON.stringify(r.location).padEnd(22)}${JSON.stringify(r.hidden).padEnd(16)}${kept}/${r.chrome.length}`,
    );
  }
}
