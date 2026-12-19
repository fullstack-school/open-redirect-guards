import fs from 'node:fs';
import { Browser } from './browser.ts';
import { PAYLOADS } from './guards.ts';
import { guardQuery } from './land.ts';
import { APP, startServer, USER } from './server.ts';

/** Signs in through the engines' recommended guard with /.//evil.test/ and photographs the page Chrome lands on. */
const out = process.argv[2] ?? 'results/landed.png';
const server = await startServer();
const browser = await Browser.launch(server.port);
const page = await browser.newPage();
await page.goto(
  `${APP}/login?${guardQuery('parsed-path', 'server', PAYLOADS['/.//'])}`,
);
const arrived = page.loaded();
await page.run(`(() => {
  document.querySelector('[name=email]').value = ${JSON.stringify(USER.email)};
  document.querySelector('[name=password]').value = ${JSON.stringify(USER.password)};
  document.querySelector('form').requestSubmit();
})()`);
await arrived;
fs.mkdirSync('results', { recursive: true });
await page.screenshot(out, 640, 240);
console.log(`${await page.run<string>('location.href')} -> ${out}`);
await browser.close();
await server.close();
