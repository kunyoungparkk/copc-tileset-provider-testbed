import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import spec from '../docs/feature-spec.json' with { type: 'json' };
import { ALSO_LOOK, CHECKS, MANUAL, PAGELESS } from './checks.ts';
import { record } from './network.ts';

const args = process.argv.slice(2);
const option = (flag: string): string | undefined => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
};
const runs = Number(option('--runs') ?? 1);
const CHECK_TIMEOUT_MS = 240_000;
const only = option('--items')?.split(',').map(Number);
const host = option('--host');

// A full run must account for every item: checked here or judged by a person.
if (only === undefined) {
  const uncovered = spec.items.filter((item) => !(item.no in CHECKS) && !(item.no in MANUAL));
  if (uncovered.length > 0) {
    console.error(`no check and not manual: ${uncovered.map((item) => item.no).join(', ')}`);
    process.exit(2);
  }
}

// Pre-flight (docs/design.md §5): S3 is reachable, and Autzen is the file items
// 11 and 25 were measured against. A changed ETag does not stop the run, but
// those byte counts then need measuring again.
const AUTZEN_ETAG = '"dbb36ebb301306feb94c5e313524492c-10"';
const head = await fetch('https://s3.amazonaws.com/hobu-lidar/autzen-classified.copc.laz', { headers: { range: 'bytes=0-0' } });
await head.arrayBuffer();
if (head.status !== 206) throw new Error(`S3 answered ${head.status} for Autzen`);
if (head.headers.get('etag') !== AUTZEN_ETAG) {
  console.warn(`! Autzen의 ETag가 ${head.headers.get('etag')}로 바뀌었습니다. 11번의 바이트 수를 다시 재야 합니다.`);
}

const server = await createServer({ server: { open: false }, logLevel: 'warn' });
await server.listen();
const served = new URL(server.resolvedUrls!.local[0]!);
if (host !== undefined) served.hostname = host;
const base = served.href;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const selected = spec.items.filter((item) => item.no in CHECKS && (only === undefined || only.includes(item.no)));
let failures = 0;

try {
  for (let round = 1; round <= runs; round += 1) {
    console.log(`\n── ${base}  run ${round}/${runs}`);
    for (const item of selected) {
      const started = Date.now();
      const page = PAGELESS.has(item.no) ? undefined : await browser.newPage({ viewport: { width: 1600, height: 900 } });
      try {
        const net = page === undefined ? undefined : record(page);
        if (page !== undefined) {
          await page.goto(`${base}?item=${item.no}`);
          await page.waitForFunction(
            () => window.__testbed !== undefined && window.__testbed.probe.status !== 'running',
            null,
            { timeout: 30_000 },
          );
        }
        // A page that stops answering must cost one ✗, not the whole run.
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          CHECKS[item.no]!({ page: page!, net: net!, base }),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error(`no verdict in ${CHECK_TIMEOUT_MS / 1000} s`)), CHECK_TIMEOUT_MS);
          }),
        ]).finally(() => clearTimeout(timer));
        if (net !== undefined && net.pageErrors.length > 0) {
          throw new Error(`uncaught in page: ${net.pageErrors.join(' | ')}`);
        }
        console.log(`  ✓ ${String(item.no).padStart(2)} ${item.minor}  (${((Date.now() - started) / 1000).toFixed(1)}s)`);
      } catch (error) {
        failures += 1;
        console.log(`  ✗ ${String(item.no).padStart(2)} ${item.minor}\n      ${error instanceof Error ? error.message : String(error)}`);
      } finally {
        await page?.close();
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}

const manual = Object.entries(MANUAL).map(([no, what]) => `${no} ${what}`);
const look = Object.entries(ALSO_LOOK).map(([no, what]) => `${no} ${what}`);
if (manual.length > 0) console.log(`\n수동 확인: ${manual.join(' / ')}`);
if (look.length > 0) console.log(`육안 확인: ${look.join(' / ')}`);
console.log(failures === 0 ? `\n모두 통과 (${selected.length}개 × ${runs}회)` : `\n실패 ${failures}건`);
process.exit(failures === 0 ? 0 : 1);
