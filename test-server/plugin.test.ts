import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer, type ViteDevServer } from 'vite';
import { testServer } from './plugin.ts';

// These tests reach the public Autzen file on S3, as the routes do.
let server: ViteDevServer;
let base: string;

before(async () => {
  server = await createServer({
    configFile: false,
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 5199 },
    plugins: [testServer()],
  });
  await server.listen();
  base = server.resolvedUrls!.local[0]!.replace(/\/$/, '');
});

after(async () => {
  await server.close();
});

const get = (path: string, range?: string): Promise<Response> =>
  fetch(base + path, { headers: range === undefined ? {} : { range } });

test('range relays the requested bytes of Autzen with 206', async () => {
  const response = await get('/test/range/autzen.copc.laz', 'bytes=0-588');
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-range'), 'bytes 0-588/81123042');
  const body = new Uint8Array(await response.arrayBuffer());
  assert.equal(body.length, 589);
  assert.equal(new TextDecoder().decode(body.subarray(0, 4)), 'LASF');
});

test('not-copc.las answers ranges from the generated file', async () => {
  const response = await get('/test/range/not-copc.las', 'bytes=0-588');
  assert.equal(response.status, 206);
  assert.match(response.headers.get('content-range') ?? '', /^bytes 0-588\/\d+$/);
  assert.equal((await response.arrayBuffer()).byteLength, 589);
});

test('any other file is 404', async () => {
  const response = await get('/test/range/missing.copc.laz', 'bytes=0-588');
  assert.equal(response.status, 404);
  await response.arrayBuffer();
});

test('flaky fails each range once per session', async () => {
  const path = '/test/flaky/s1/autzen.copc.laz';
  const first = await get(path, 'bytes=0-588');
  assert.equal(first.status, 503);
  await first.arrayBuffer();
  const second = await get(path, 'bytes=0-588');
  assert.equal(second.status, 206);
  await second.arrayBuffer();
  const otherSession = await get('/test/flaky/s2/autzen.copc.laz', 'bytes=0-588');
  assert.equal(otherSession.status, 503);
  await otherSession.arrayBuffer();
});

test('no-range answers 200 with the whole file and stops when the client does', async () => {
  const controller = new AbortController();
  const response = await fetch(`${base}/test/no-range/autzen.copc.laz`, {
    headers: { range: 'bytes=0-588' },
    signal: controller.signal,
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-length'), '81123042');
  controller.abort();
  await new Promise((resolve) => setTimeout(resolve, 1000));

  const log = (await (await get('/test/_log')).json()) as Array<{ path: string; aborted: boolean; bytesSent: number }>;
  const entry = log.findLast((candidate) => candidate.path === '/test/no-range/autzen.copc.laz');
  assert.ok(entry?.aborted, 'client close not recorded');
  assert.ok(entry.bytesSent < 81_123_042, `${entry.bytesSent} bytes relayed`);
});
