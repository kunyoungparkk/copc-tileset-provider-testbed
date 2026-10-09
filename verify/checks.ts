import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import type { ProviderStats } from 'copc-tileset-provider';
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
  providersOpened: number;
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
      providersOpened: p.providersOpened,
    };
  });
}

const settle = (page: Page): Promise<void> => page.evaluate(() => window.__testbed.settle());
const stats = (page: Page) => page.evaluate(() => window.__testbed.stats()!);
const runAction = (page: Page, action: string): Promise<void> =>
  page.evaluate((id) => window.__testbed.run(id), action);
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const dataRequests = (net: NetLog, part: string) => net.requests.filter((r) => isData(r.url) && r.url.includes(part));

/**
 * Resolves once `read()` exceeds `before`. For criteria that only need a
 * number to move ("more bytes after zooming in"): waiting for every tile to
 * load instead ties the verdict to how fast the network is, and at a lower
 * screen-space error that load can outlast any fixed deadline.
 */
async function grows(page: Page, read: (s: ProviderStats) => number, before: number, what: string, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (read(await stats(page)) > before) return;
    await wait(500);
  }
  assert.fail(`${what} after ${timeoutMs / 1000} s`);
}

/** The text of a side panel, found by its heading. */
function panel(page: Page, title: string): Promise<string> {
  return page.locator('#side section', { has: page.locator('h3', { hasText: title }) }).innerText();
}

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

/** Fraction of the canvas that changed when a style was applied. */
async function styleChange(page: Page, style: string): Promise<number> {
  await loaded(page);
  return page.evaluate(async (id) => {
    const t = window.__testbed;
    const before = await t.frame();
    t.applyStyle(id);
    await t.settle();
    return t.changed(before, await t.frame());
  }, style);
}

function styleCheck(style: string): Check {
  return async ({ page }) => {
    const change = await styleChange(page, style);
    assert.ok(change > VISIBLE, `only ${(change * 100).toFixed(2)}% of the canvas changed`);
  };
}

async function failedWith(page: Page, name: string, code: string, ...phrases: string[]): Promise<void> {
  const { error } = await probe(page);
  assert.ok(error !== undefined, 'no error was caught');
  assert.equal(error.name, name);
  assert.equal(error.code, code);
  assert.equal(error.isCopcError, true);
  for (const phrase of phrases) assert.ok(error.message.includes(phrase), `message lacks ${JSON.stringify(phrase)}`);
}

interface LogEntry {
  host: string;
  path: string;
  status: number;
  bytesSent: number;
  aborted: boolean;
}

async function serverLog(base: string): Promise<LogEntry[]> {
  return (await fetch(new URL('/test/_log', base))).json() as Promise<LogEntry[]>;
}

export const PAGELESS = new Set([1]);
/** Judged by a person; verify/ lists them at the end of every run. */
export const MANUAL: Record<number, string> = {
  2: 'VS Code에서 src/try-types.ts의 옵션 자동완성',
  16: 'Performance 기록에서 LAZ 해제가 Worker 스레드에서 실행되는지',
};
/** Automated, with a part only an eye can judge. */
export const ALSO_LOOK: Record<number, string> = { 19: '점군이 위성영상의 Autzen 경기장과 겹치는지' };

export const CHECKS: Record<number, Check> = {
  7: async ({ page, base }) => {
    // The same screen spots, clicked with and without the correction. Both
    // loads are framed from one pose, and these spots are flat ground (the
    // parking lot beside the stadium, the river), so the height each gains is
    // the geoid separation. Measured 2026-10-07 at verify's 1600×900 viewport.
    const spots = [[0.5, 0.5], [0.6, 0.5], [0.7, 0.5], [0.5, 0.85], [0.6, 0.85], [0.7, 0.85]];
    const clickAll = async (): Promise<Array<number | undefined>> => {
      await loaded(page);
      const box = (await page.locator('#globe canvas').boundingBox())!;
      const heights: Array<number | undefined> = [];
      for (const [fx, fy] of spots) {
        await page.mouse.click(box.x + box.width * fx!, box.y + box.height * fy!);
        await wait(300);
        const { pick } = await probe(page);
        heights.push(pick?.onPointCloud ? pick.height : undefined);
      }
      return heights;
    };
    const corrected = await clickAll();
    await page.goto(`${base}?item=7&geoid=none`);
    await page.waitForFunction(
      () => window.__testbed !== undefined && window.__testbed.probe.status !== 'running',
      null,
      { timeout: 30_000 },
    );
    const uncorrected = await clickAll();
    const rises = corrected
      .map((height, i) => (height === undefined || uncorrected[i] === undefined ? undefined : uncorrected[i]! - height))
      .filter((rise): rise is number => rise !== undefined)
      .sort((a, b) => a - b);
    assert.ok(rises.length >= 3, `only ${rises.length} spots landed on the cloud both times`);
    const median = rises[Math.floor(rises.length / 2)]!;
    assert.ok(Math.abs(median - 23.333) < 3, `the cloud rose by ${median.toFixed(2)} m`);
    assert.match(await panel(page, '클릭 위치'), /보정 상태보다 \+\d+\.\d m/);
  },
  1: async () => {
    const output = execFileSync('npm', ['ls', 'copc-tileset-provider', '--json'], {
      encoding: 'utf8',
      shell: process.platform === 'win32',
    });
    assert.equal(JSON.parse(output).dependencies['copc-tileset-provider'].version, '0.11.1');
  },
  41: ({ page }) => failedWith(page, 'InvalidSourceUrlError', 'invalid-source-url', 'new URL('),
  42: ({ page }) => failedWith(page, 'NotCopcError', 'not-copc', 'pdal translate'),
  43: ({ page }) =>
    failedWith(page, 'CrsNotRegisteredError', 'crs-not-registered', "registerCrs(2992, '<proj4 definition>')", 'https://epsg.io/2992'),
  44: async ({ page }) => {
    await failedWith(page, 'CrsNotRegisteredError', 'crs-not-registered');
    // A double click must not open a second point cloud on top of the first.
    await page.evaluate(() => Promise.all([window.__testbed.run('fixCrs'), window.__testbed.run('fixCrs')]));
    const view = await probe(page);
    assert.equal(view.error, undefined);
    assert.ok(view.hasProvider, 'nothing opened after registerCrs');
    assert.equal(view.providersOpened, 1, 'the fix opened more than one provider');
    await settle(page);
    assert.equal((await probe(page)).tileFailures, 0);
  },
  45: ({ page }) => failedWith(page, 'CrsDefinitionUnusableError', 'crs-definition-unusable'),
  46: ({ page }) => failedWith(page, 'CrsGeoidHeightNotFiniteError', 'crs-geoid-height-not-finite'),
  47: async ({ page, base }) => {
    await failedWith(page, 'RangeUnsupportedError', 'range-unsupported', 'HTTP 200');
    await wait(1500);
    const entry = (await serverLog(base)).findLast((candidate) => candidate.path === '/test/no-range/autzen.copc.laz');
    assert.ok(entry?.aborted, 'the 200 relay was not cut short');
    assert.ok(entry.bytesSent < AUTZEN_BYTES, `${entry.bytesSent} bytes relayed`);
  },
  48: async ({ page, base }) => {
    await failedWith(page, 'RangeNetworkError', 'range-network', 'Access-Control-Allow-Origin');
    const served = new URL(base);
    const other = `${served.hostname === 'localhost' ? '127.0.0.1' : 'localhost'}:${served.port}`;
    const reached = (await serverLog(base)).some((entry) => entry.host === other && entry.path === '/test/range/autzen.copc.laz');
    assert.ok(reached, `no request from ${other} reached the server: refused for the wrong reason`);
  },
  49: async ({ page }) => {
    const { errorTable } = await probe(page);
    assert.equal(errorTable.length, 8);
    assert.ok(errorTable.every((row) => row.isCopcError), JSON.stringify(errorTable));
    assert.equal(new Set(errorTable.map((row) => row.code)).size, 8, 'codes are not all distinct');
  },
  14: async ({ page }) => {
    await loaded(page);
    const change = await page.evaluate(async () => {
      const t = window.__testbed;
      const hidden = await t.hiddenFrame();
      return t.changed(hidden, await t.frame());
    });
    assert.ok(change > VISIBLE, `the point cloud covers ${(change * 100).toFixed(2)}% of the canvas`);
  },
  20: async ({ page }) => {
    await loaded(page);
    const colours = await page.evaluate(async () => {
      const t = window.__testbed;
      const hidden = await t.hiddenFrame();
      return t.colours(await t.frame(), hidden);
    });
    assert.ok(colours >= 64, `${colours} distinct colours`);
  },
  21: async ({ page }) => {
    await loaded(page);
    for (const style of ['buildings', 'intensity', 'gpsTime', 'laterReturns', 'multiReturn']) {
      const change = await page.evaluate(async (id) => {
        const t = window.__testbed;
        t.applyStyle('none');
        await t.settle();
        const before = await t.frame();
        t.applyStyle(id);
        await t.settle();
        return t.changed(before, await t.frame());
      }, style);
      assert.ok(change > VISIBLE, `${style}: only ${(change * 100).toFixed(2)}% of the canvas changed`);
    }
  },
  32: async ({ page }) => {
    await loaded(page);
    const [styled, restored] = await page.evaluate(async () => {
      const t = window.__testbed;
      const original = await t.frame();
      t.applyStyle('byClass');
      await t.settle();
      const styledChange = t.changed(original, await t.frame());
      t.applyStyle('none');
      await t.settle();
      return [styledChange, t.changed(original, await t.frame())];
    });
    assert.ok(styled > VISIBLE, `styled ${styled}`);
    assert.ok(restored < VISIBLE / 5, `restored ${restored}`);
    // Pressing any other control must leave the select showing the style in effect.
    await page.evaluate(() => window.__testbed.applyStyle('ground'));
    await runAction(page, 'zoomIn');
    assert.equal(await page.locator('#side select').inputValue(), 'ground', 'the style select fell out of sync');
  },
  33: styleCheck('ground'),
  34: styleCheck('noVegetation'),
  35: async ({ page }) => {
    await loaded(page);
    const before = (await stats(page)).range.requests;
    for (const style of ['byClass', 'ground', 'intensity', 'none']) {
      await page.evaluate((id) => window.__testbed.applyStyle(id), style);
      await settle(page);
    }
    assert.equal((await stats(page)).range.requests, before);
  },
  36: async ({ page }) => {
    await loaded(page);
    const box = (await page.locator('#globe canvas').boundingBox())!;
    const offsets = [[0, 0], [24, 0], [-24, 0], [0, 24], [0, -24], [48, 48], [-48, -48], [48, -48], [-48, 48]];
    for (const [dx, dy] of offsets) {
      await page.mouse.click(box.x + box.width / 2 + dx!, box.y + box.height / 2 + dy!);
      await wait(300);
      const { pick } = await probe(page);
      if (pick?.onPointCloud) {
        assert.ok(Math.abs(pick.lat - 44.06) < 0.05 && Math.abs(pick.lon + 123.07) < 0.05, JSON.stringify(pick));
        return;
      }
    }
    assert.fail('no click landed on the point cloud');
  },
  39: async ({ page }) => {
    await loaded(page);
    const change = await page.evaluate(async () => {
      const t = window.__testbed;
      const before = await t.frame();
      await t.run('destroy');
      const after = await t.frame();
      await t.run('destroy');
      // Review Focus 2: whatever else a judge presses afterwards must not throw.
      await t.run('zoomIn');
      t.applyStyle('byClass');
      return t.changed(before, after);
    });
    assert.ok(change > VISIBLE, 'the point cloud did not disappear');
    assert.equal((await probe(page)).error, undefined, 'an action after destroy() failed');
  },
  40: async ({ page, net }) => {
    await loaded(page);
    await runAction(page, 'destroy');
    for (let i = 0; i < 50 && blobWorkers(page) > 0; i += 1) await wait(100);
    assert.equal(blobWorkers(page), 0, 'Workers still alive');
    assert.match(await panel(page, 'stats'), /디코딩 Worker  라이브러리 0개 · 사용자 0개/);
    const count = dataRequests(net, 'autzen').length;
    await runAction(page, 'zoomIn');
    await wait(3000);
    assert.equal(dataRequests(net, 'autzen').length, count, 'requests after destroy()');
  },
  22: async ({ page, net }) => {
    await loaded(page);
    const requests = dataRequests(net, 'autzen');
    assert.ok(requests.length > 3, `${requests.length} requests`);
    assert.ok(requests.every((request) => request.range?.startsWith('bytes=')), 'a data request without Range');
    const statuses = net.responses.filter((response) => isData(response.url)).map((response) => response.status);
    assert.ok(statuses.every((status) => status === 206), statuses.join(','));
  },
  23: async ({ page, net }) => {
    await loaded(page);
    const fromS3 = net.responses.filter((response) => isData(response.url) && response.url.startsWith('https://s3.amazonaws.com/'));
    assert.ok(fromS3.length > 0, 'nothing came from S3');
    for (const response of fromS3) {
      const exposed = (response.headers['access-control-expose-headers'] ?? '').toLowerCase();
      assert.ok(!exposed.includes('content-range'), 'S3 now exposes Content-Range; the item no longer shows the relaxed path');
    }
  },
  25: async ({ page }) => {
    await loaded(page);
    const idle = await stats(page);
    assert.ok(idle.range.bytesRequested < AUTZEN_BYTES / 10, `${idle.range.bytesRequested} bytes`);
    const shown = /파일 크기 대비 ([\d.]+)%/.exec(await panel(page, 'stats'));
    assert.ok(shown !== null, 'the stats panel shows no share of the file');
    assert.ok(Number(shown[1]) < 10, `the panel shows ${shown[1]}%`);
    await wait(5000);
    assert.equal((await stats(page)).range.requests, idle.range.requests, 'requests while the camera was still');
    await runAction(page, 'zoomIn');
    await grows(page, (s) => s.range.requests, idle.range.requests, 'no requests after zooming in');
  },
  26: async ({ page }) => {
    await loaded(page);
    const s = await stats(page);
    assert.ok(s.range.requestsSaved > 0);
    console.log(`      실측: 요청 ${s.range.requests}회, ${(s.range.bytesRequested / 1e6).toFixed(2)} MB, 병합 절약 ${s.range.requestsSaved}회`);
  },
  27: async ({ page }) => {
    const view = await loaded(page);
    assert.ok((await stats(page)).range.retries > 0, 'no retries');
    assert.equal(view.tileFailures, 0);
  },
  28: async ({ page, net }) => {
    await failedWith(page, 'RangeRequestFailedError', 'range-request-failed', 'HTTP 404');
    await wait(2000);
    assert.equal(dataRequests(net, 'missing.copc.laz').length, 1);
  },
  29: async ({ page }) => {
    await loaded(page);
    const before = (await stats(page)).range.bytesRequested;
    await runAction(page, 'zoomIn');
    await grows(page, (s) => s.range.bytesRequested, before, 'no more bytes after zooming in');
  },
  30: async ({ page }) => {
    await loaded(page);
    const before = (await stats(page)).range.bytesRequested;
    assert.match(await page.locator('[data-action="msse4"]').innerText(), /fromUrl 옵션/);
    await runAction(page, 'msse4');
    await grows(page, (s) => s.range.bytesRequested, before, 'no more bytes at maximumScreenSpaceError 4');
  },
  31: async ({ page }) => {
    await loaded(page);
    await runAction(page, 'sofiSubPage');
    await grows(page, (s) => s.hierarchyPagesExpanded, 0, 'no hierarchy sub-page was expanded');
  },
  3: async ({ page }) => {
    await loaded(page);
    assert.equal(blobWorkers(page), 4);
    assert.match(await panel(page, 'stats'), /디코딩 Worker  라이브러리 4개 · 사용자 0개/);
  },
  4: async ({ page }) => {
    await loaded(page);
    assert.equal(blobWorkers(page), 2);
    assert.match(await panel(page, 'stats'), /디코딩 Worker  라이브러리 2개 · 사용자 0개/);
  },
  5: async ({ page }) => {
    const view = await loaded(page);
    assert.ok(page.workers().some((worker) => worker.url().includes('custom-worker')), 'no custom-worker Worker');
    assert.equal(blobWorkers(page), 0, 'the bundled Worker was spawned as well');
    assert.equal(view.tileFailures, 0);
    assert.match(await panel(page, 'stats'), /디코딩 Worker  라이브러리 0개 · 사용자 4개/);
  },
  8: async ({ page, net }) => {
    await loaded(page);
    assert.ok(
      net.console.some((message) => message.type === 'warning' && message.text.includes('EPSG:6360')),
      'no warning naming EPSG:6360',
    );
  },
  12: async ({ page }) => {
    const { openSnapshot } = await loaded(page);
    assert.ok(openSnapshot !== undefined, 'no snapshot at open');
    assert.equal(openSnapshot.requests, 3);
    assert.ok(openSnapshot.bytesRequested <= 100_000, `${openSnapshot.bytesRequested} bytes`);
  },
  13: async ({ page, net }) => {
    const { error } = await probe(page);
    assert.equal(error?.name, 'AbortError');
    await wait(2000);
    const requests = dataRequests(net, 'autzen').length;
    assert.ok(requests <= 1, `${requests} requests after the abort`);
  },
  15: async ({ page }) => {
    await loaded(page);
    assert.ok(await page.evaluate(() => window.__testbed.cameraInExtent()), 'camera is outside provider.extent');
  },
  18: async ({ page }) => {
    const view = await loaded(page);
    assert.equal(view.tileFailures, 0);
  },
  19: async ({ page }) => {
    await loaded(page);
    const centre = await page.evaluate(() => window.__testbed.extentCentre());
    assert.ok(Math.abs(centre.lat - 44.0587) < 0.02 && Math.abs(centre.lon + 123.0687) < 0.02, JSON.stringify(centre));
  },
  24: async ({ page }) => {
    const view = await loaded(page);
    const s = await stats(page);
    assert.ok(view.fetchCalls > 0, 'the fetch option was never called');
    assert.equal(view.fetchCalls, s.range.requests);
  },
  6: async ({ page, base }) => {
    const autzen = await loaded(page);
    assert.equal(autzen.error, undefined);
    assert.equal(autzen.tileFailures, 0);
    // The same item reopened as its "SoFi로 다시 열기" button does.
    await page.goto(`${base}?item=6&dataset=sofi`);
    await page.waitForFunction(
      () => window.__testbed !== undefined && window.__testbed.probe.status !== 'running',
      null,
      { timeout: 30_000 },
    );
    const sofi = await loaded(page);
    assert.equal(sofi.error, undefined);
    assert.equal(sofi.tileFailures, 0);
    const centre = await page.evaluate(() => window.__testbed.extentCentre());
    assert.ok(Math.abs(centre.lat - 33.95) < 0.05 && Math.abs(centre.lon + 118.34) < 0.05, `not SoFi: ${JSON.stringify(centre)}`);
  },
  9: async ({ page }) => {
    const view = await probe(page);
    assert.equal(view.status, 'ready');
    assert.ok(view.hasProvider);
  },
  10: async ({ page, net }) => {
    await loaded(page);
    assert.equal(dataRequests(net, 'autzen')[0]?.range, 'bytes=0-588');
  },
  11: async ({ page }) => {
    const { openSnapshot } = await loaded(page);
    assert.deepEqual([openSnapshot?.requests, openSnapshot?.bytesRequested], [3, 10_846]);
  },
  17: async ({ page }) => {
    const view = await loaded(page);
    assert.equal(view.tileFailures, 0);
  },
  37: async ({ page }) => {
    await loaded(page);
    const s = await stats(page);
    for (const key of ['requests', 'bytesRequested', 'retries', 'requestsSaved', 'bytesWasted'] as const) {
      assert.equal(typeof s.range[key], 'number', key);
    }
    assert.equal(typeof s.registryEntries, 'number');
    assert.equal(typeof s.hierarchyPagesExpanded, 'number');
  },
  38: async ({ page }) => {
    await loaded(page);
    const { budget } = await stats(page);
    for (const name of ['rangeBody', 'decode', 'hostRequests'] as const) {
      for (const key of ['admitted', 'deferred', 'rejected', 'peak'] as const) {
        assert.equal(typeof budget[name][key], 'number', `${name}.${key}`);
      }
    }
  },
};
