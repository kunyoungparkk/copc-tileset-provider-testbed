import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { isData, type NetLog } from './network.ts';

export interface Run {
  readonly page: Page;
  readonly net: NetLog;
  /** The dev server's address, e.g. http://127.0.0.1:5173/ */
  readonly base: string;
}
export type Check = (run: Run) => Promise<void>;

const AUTZEN_BYTES = 81_123_042;
/** A change on 0.5% of the canvas or more counts as visible. */
const VISIBLE = 0.005;

interface ProbeView {
  status: string;
  error: { name: string; code: string | undefined; message: string; isCopcError: boolean } | undefined;
  openSnapshot: { requests: number; bytesRequested: number } | undefined;
  fetchCalls: number;
  tileFailures: number;
  pick: { lat: number; lon: number; height: number; onPointCloud: boolean } | undefined;
  errorTable: Array<{ item: number; name: string; code: string | undefined; isCopcError: boolean }>;
  hasProvider: boolean;
}

function probe(page: Page): Promise<ProbeView> {
  return page.evaluate(() => {
    const p = window.__testbed.probe;
    return {
      status: p.status,
      error: p.error,
      openSnapshot: p.openSnapshot,
      fetchCalls: p.fetchCalls,
      tileFailures: p.tileFailures,
      pick: p.pick,
      errorTable: p.errorTable,
      hasProvider: p.provider !== undefined,
    };
  });
}

const settle = (page: Page): Promise<void> => page.evaluate(() => window.__testbed.settle());
const stats = (page: Page) => page.evaluate(() => window.__testbed.stats()!);
const runAction = (page: Page, action: string): Promise<void> =>
  page.evaluate((id) => window.__testbed.run(id), action);
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const dataRequests = (net: NetLog, part: string) => net.requests.filter((r) => isData(r.url) && r.url.includes(part));

/** The scenario opened a provider and every visible tile has loaded. */
async function loaded(page: Page): Promise<ProbeView> {
  const view = await probe(page);
  assert.equal(view.status, 'ready', `scenario ${view.status}: ${view.error?.name ?? ''} ${view.error?.message ?? ''}`);
  assert.ok(view.hasProvider, 'no provider was opened');
  await settle(page);
  return probe(page);
}

/** The library's own Workers come from blob: URLs; Cesium's terrain Workers have file names. */
function blobWorkers(page: Page): number {
  return page.workers().filter((worker) => worker.url().startsWith('blob:')).length;
}

export const PAGELESS = new Set<number>();
/** Judged by a person; verify/ lists them at the end of every run. */
export const MANUAL: Record<number, string> = {};
/** Automated, with a part only an eye can judge. */
export const ALSO_LOOK: Record<number, string> = { 20: '점군이 위성영상의 Autzen 경기장과 겹치는지' };

export const CHECKS: Record<number, Check> = {
  27: async ({ page, net }) => {
    await loaded(page);
    const requests = dataRequests(net, 'autzen');
    assert.ok(requests.length > 3, `${requests.length} requests`);
    assert.ok(requests.every((request) => request.range?.startsWith('bytes=')), 'a data request without Range');
    const statuses = net.responses.filter((response) => isData(response.url)).map((response) => response.status);
    assert.ok(statuses.every((status) => status === 206), statuses.join(','));
  },
  28: async ({ page, net }) => {
    await loaded(page);
    const fromS3 = net.responses.filter((response) => isData(response.url) && response.url.startsWith('https://s3.amazonaws.com/'));
    assert.ok(fromS3.length > 0, 'nothing came from S3');
    for (const response of fromS3) {
      const exposed = (response.headers['access-control-expose-headers'] ?? '').toLowerCase();
      assert.ok(!exposed.includes('content-range'), 'S3 now exposes Content-Range; the item no longer shows the relaxed path');
    }
  },
  30: async ({ page }) => {
    await loaded(page);
    const idle = await stats(page);
    assert.ok(idle.range.bytesRequested < AUTZEN_BYTES / 10, `${idle.range.bytesRequested} bytes`);
    await wait(5000);
    assert.equal((await stats(page)).range.requests, idle.range.requests, 'requests while the camera was still');
    await runAction(page, 'zoomIn');
    await settle(page);
    assert.ok((await stats(page)).range.requests > idle.range.requests, 'no requests after zooming in');
  },
  31: async ({ page }) => {
    await loaded(page);
    const s = await stats(page);
    assert.ok(s.range.requestsSaved > 0);
    console.log(`      실측: 요청 ${s.range.requests}회, ${(s.range.bytesRequested / 1e6).toFixed(2)} MB, 병합 절약 ${s.range.requestsSaved}회`);
  },
  32: async ({ page }) => {
    const view = await loaded(page);
    assert.ok((await stats(page)).range.retries > 0, 'no retries');
    assert.equal(view.tileFailures, 0);
  },
  33: async ({ page, net }) => {
    const { error } = await probe(page);
    assert.equal(error?.code, 'range-request-failed');
    await wait(2000);
    assert.equal(dataRequests(net, 'missing.copc.laz').length, 1);
  },
  34: async ({ page }) => {
    await loaded(page);
    const before = (await stats(page)).range.bytesRequested;
    await runAction(page, 'zoomIn');
    await settle(page);
    assert.ok((await stats(page)).range.bytesRequested > before, 'no more bytes after zooming in');
  },
  35: async ({ page }) => {
    await loaded(page);
    const before = (await stats(page)).range.bytesRequested;
    await runAction(page, 'msse4');
    await settle(page);
    assert.ok((await stats(page)).range.bytesRequested > before, 'no more bytes at maximumScreenSpaceError 4');
  },
  36: async ({ page }) => {
    await loaded(page);
    await runAction(page, 'sofiSubPage');
    await settle(page);
    assert.ok((await stats(page)).hierarchyPagesExpanded > 0, 'no hierarchy sub-page was expanded');
  },
  3: async ({ page }) => {
    await loaded(page);
    assert.equal(blobWorkers(page), 4);
  },
  4: async ({ page }) => {
    await loaded(page);
    assert.equal(blobWorkers(page), 2);
  },
  5: async ({ page }) => {
    const view = await loaded(page);
    assert.ok(page.workers().some((worker) => worker.url().includes('custom-worker')), 'no custom-worker Worker');
    assert.equal(blobWorkers(page), 0, 'the bundled Worker was spawned as well');
    assert.equal(view.tileFailures, 0);
  },
  7: async ({ page }) => {
    const view = await loaded(page);
    assert.equal(view.error, undefined);
    assert.equal(view.tileFailures, 0);
  },
  9: async ({ page, net }) => {
    await loaded(page);
    assert.ok(
      net.console.some((message) => message.type === 'warning' && message.text.includes('EPSG:6360')),
      'no warning naming EPSG:6360',
    );
  },
  13: async ({ page }) => {
    const { openSnapshot } = await loaded(page);
    assert.ok(openSnapshot !== undefined, 'no snapshot at open');
    assert.equal(openSnapshot.requests, 3);
    assert.ok(openSnapshot.bytesRequested <= 100_000, `${openSnapshot.bytesRequested} bytes`);
  },
  14: async ({ page, net }) => {
    const { error } = await probe(page);
    assert.equal(error?.name, 'AbortError');
    await wait(2000);
    const requests = dataRequests(net, 'autzen').length;
    assert.ok(requests <= 1, `${requests} requests after the abort`);
  },
  16: async ({ page }) => {
    await loaded(page);
    assert.ok(await page.evaluate(() => window.__testbed.cameraInExtent()), 'camera is outside provider.extent');
  },
  19: async ({ page }) => {
    const view = await loaded(page);
    assert.equal(view.tileFailures, 0);
  },
  20: async ({ page }) => {
    await loaded(page);
    const centre = await page.evaluate(() => window.__testbed.extentCentre());
    assert.ok(Math.abs(centre.lat - 44.0587) < 0.02 && Math.abs(centre.lon + 123.0687) < 0.02, JSON.stringify(centre));
  },
  29: async ({ page }) => {
    const view = await loaded(page);
    const s = await stats(page);
    assert.ok(view.fetchCalls > 0, 'the fetch option was never called');
    assert.equal(view.fetchCalls, s.range.requests);
  },
  6: async ({ page }) => {
    const view = await loaded(page);
    assert.equal(view.error, undefined);
    assert.equal(view.tileFailures, 0);
  },
  10: async ({ page }) => {
    const view = await probe(page);
    assert.equal(view.status, 'ready');
    assert.ok(view.hasProvider);
  },
  11: async ({ page, net }) => {
    await loaded(page);
    assert.equal(dataRequests(net, 'autzen')[0]?.range, 'bytes=0-588');
  },
  12: async ({ page }) => {
    const { openSnapshot } = await loaded(page);
    assert.deepEqual([openSnapshot?.requests, openSnapshot?.bytesRequested], [3, 10_846]);
  },
  18: async ({ page }) => {
    const view = await loaded(page);
    assert.equal(view.tileFailures, 0);
  },
  42: async ({ page }) => {
    await loaded(page);
    const s = await stats(page);
    for (const key of ['requests', 'bytesRequested', 'retries', 'requestsSaved', 'bytesWasted'] as const) {
      assert.equal(typeof s.range[key], 'number', key);
    }
    assert.equal(typeof s.registryEntries, 'number');
    assert.equal(typeof s.hierarchyPagesExpanded, 'number');
  },
  43: async ({ page }) => {
    await loaded(page);
    const { budget } = await stats(page);
    for (const name of ['rangeBody', 'decode', 'hostRequests'] as const) {
      for (const key of ['admitted', 'deferred', 'rejected', 'peak'] as const) {
        assert.equal(typeof budget[name][key], 'number', `${name}.${key}`);
      }
    }
  },
};
