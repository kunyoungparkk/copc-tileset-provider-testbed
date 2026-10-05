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

export const PAGELESS = new Set<number>();
/** Judged by a person; verify/ lists them at the end of every run. */
export const MANUAL: Record<number, string> = {};
/** Automated, with a part only an eye can judge. */
export const ALSO_LOOK: Record<number, string> = {};

export const CHECKS: Record<number, Check> = {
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
