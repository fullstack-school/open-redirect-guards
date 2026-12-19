import { Browser } from './browser.ts';
import { GUARDS, PAYLOADS } from './guards.ts';
import { guardQuery, land, type Sink } from './land.ts';
import { startServer } from './server.ts';

export const SINKS: Sink[] = ['server', 'client'];

export type Row = {
  sink: Sink;
  guard: string;
  landed: Record<string, string>;
};

/** Every guard, payload and sink through a real sign-in in headless Chrome: the host each one ended on. */
export async function runMatrix(): Promise<{
  rows: Row[];
  chrome: string;
}> {
  const server = await startServer();
  const browser = await Browser.launch(server.port);
  const rows: Row[] = [];
  try {
    for (const sink of SINKS) {
      for (const guard of Object.keys(GUARDS)) {
        const landed: Record<string, string> = {};
        for (const [name, payload] of Object.entries(PAYLOADS)) {
          landed[name] = (
            await land(browser, guardQuery(guard, sink, payload))
          ).host;
        }
        rows.push({ sink, guard, landed });
      }
    }
    return { rows, chrome: browser.version };
  } finally {
    await browser.close();
    await server.close();
  }
}

export function format(rows: Row[]): string {
  const names = Object.keys(PAYLOADS);
  const lines = [
    `sink    guard         ${names.map((n) => n.padEnd(7)).join('')}kept`,
  ];
  for (const r of rows) {
    const cells = names.map((n) =>
      r.landed[n] === 'evil.test' ? '✖ evil ' : '✔ app  ',
    );
    const kept = names.filter(
      (n) => r.landed[n] !== 'evil.test',
    ).length;
    lines.push(
      `${r.sink.padEnd(8)}${r.guard.padEnd(14)}${cells.join('')}${kept}/${names.length}`,
    );
  }
  return lines.join('\n');
}

if (import.meta.main) {
  const { rows, chrome } = await runMatrix();
  console.log(format(rows));
  console.log(`\n${chrome}, Node ${process.version}`);
}
