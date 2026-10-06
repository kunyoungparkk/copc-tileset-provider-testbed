import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import type { Plugin } from 'vite';
import { createFlakyGate } from './flaky.ts';
import { plainLas } from './plain-las.ts';

/** The one remote file the local routes serve, relayed rather than copied into the repository. */
const AUTZEN = 'https://s3.amazonaws.com/hobu-lidar/autzen-classified.copc.laz';
const RELAYED_HEADERS = ['content-range', 'content-length', 'content-type', 'accept-ranges', 'etag'];

export interface LogEntry {
  readonly at: string;
  /** The Host header, which tells item 48's cross-origin request apart from same-origin ones. */
  readonly host: string;
  readonly path: string;
  readonly range: string;
  status: number;
  bytesSent: number;
  /** The client closed the connection before the response was complete. */
  aborted: boolean;
  note: string;
}

/**
 * The local test server (docs/design.md §2): /test/ routes for scenarios that
 * need a misbehaving or a local origin. Runs inside Vite's dev server.
 */
export function testServer(): Plugin {
  const log: LogEntry[] = [];
  const flaky = createFlakyGate();
  const notCopc = plainLas();

  async function handle(req: IncomingMessage, res: ServerResponse, entry: LogEntry): Promise<void> {
    const parts = entry.path.split('/').filter(Boolean); // ['test', mode, ...]
    const mode = parts[1];
    const file = parts.at(-1);

    if (mode === '_log') {
      res.setHeader('content-type', 'application/json');
      res.setHeader('cache-control', 'no-store');
      res.end(JSON.stringify(log));
      return;
    }
    if (parts.length === 3 && mode === 'range' && file === 'autzen.copc.laz') {
      await relay(req, res, entry, true);
      return;
    }
    if (parts.length === 3 && mode === 'range' && file === 'not-copc.las') {
      serveBytes(req, res, entry, notCopc);
      return;
    }
    if (parts.length === 3 && mode === 'no-range' && file === 'autzen.copc.laz') {
      await relay(req, res, entry, false);
      return;
    }
    if (parts.length === 4 && mode === 'flaky' && file === 'autzen.copc.laz') {
      if (flaky.firstAttempt(parts[2]!, entry.range)) {
        entry.status = 503;
        entry.note = 'first attempt';
        res.statusCode = 503;
        res.end('first attempt fails');
        return;
      }
      await relay(req, res, entry, true);
      return;
    }
    entry.status = 404;
    res.statusCode = 404;
    res.end('not found');
  }

  return {
    name: 'copc-testbed-server',
    configureServer(server) {
      // Registered directly rather than returned, so it runs before Vite's
      // own static-file handling and /test/ paths never reach that.
      server.middlewares.use((req, res, next) => {
        const path = new URL(req.url ?? '/', 'http://testbed').pathname;
        if (!path.startsWith('/test/')) {
          next();
          return;
        }
        const entry: LogEntry = {
          at: new Date().toISOString(),
          host: req.headers.host ?? '',
          path,
          range: req.headers.range ?? '',
          status: 0,
          bytesSent: 0,
          aborted: false,
          note: '',
        };
        if (path !== '/test/_log') {
          log.push(entry);
          res.on('close', () => {
            entry.aborted = !res.writableFinished;
            const note = entry.aborted ? 'client closed' : entry.note;
            console.log(`[test] ${path}  ${entry.range || '(no range)'}  → ${entry.status}${note ? `  (${note})` : ''}`);
          });
        }
        handle(req, res, entry).catch((error: unknown) => {
          // A relay cut short by the client lands here as an AbortError, with
          // nobody left to answer.
          if (res.headersSent || res.destroyed) {
            res.destroy();
            return;
          }
          entry.status = 502;
          res.statusCode = 502;
          res.end(String(error));
        });
      });
    },
  };
}

async function relay(req: IncomingMessage, res: ServerResponse, entry: LogEntry, forwardRange: boolean): Promise<void> {
  const upstream = new AbortController();
  // The library cancels a 200 body as soon as it sees the status (item 47).
  // Stop pulling from S3 the moment the client goes, rather than relay 81 MB to nobody.
  res.on('close', () => upstream.abort());
  const range = req.headers.range;
  const response = await fetch(AUTZEN, {
    headers: forwardRange && range !== undefined ? { range } : {},
    signal: upstream.signal,
  });
  entry.status = response.status;
  res.statusCode = response.status;
  for (const name of RELAYED_HEADERS) {
    const value = response.headers.get(name);
    if (value !== null) res.setHeader(name, value);
  }
  if (response.body === null) {
    res.end();
    return;
  }
  const body = Readable.fromWeb(response.body as NodeReadableStream<Uint8Array>);
  body.on('data', (chunk: Buffer) => {
    entry.bytesSent += chunk.length;
  });
  body.on('error', () => res.destroy());
  body.pipe(res);
}

function serveBytes(req: IncomingMessage, res: ServerResponse, entry: LogEntry, bytes: Uint8Array): void {
  const match = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range ?? '');
  if (match === null) {
    entry.status = 200;
    res.statusCode = 200;
    res.setHeader('content-length', bytes.length);
    entry.bytesSent = bytes.length;
    res.end(Buffer.from(bytes));
    return;
  }
  const start = Number(match[1]);
  const end = Math.min(Number(match[2]), bytes.length - 1);
  if (start >= bytes.length) {
    entry.status = 416;
    res.statusCode = 416;
    res.setHeader('content-range', `bytes */${bytes.length}`);
    res.end();
    return;
  }
  const slice = bytes.subarray(start, end + 1);
  entry.status = 206;
  res.statusCode = 206;
  res.setHeader('content-range', `bytes ${start}-${end}/${bytes.length}`);
  res.setHeader('content-length', slice.length);
  entry.bytesSent = slice.length;
  res.end(Buffer.from(slice));
}
