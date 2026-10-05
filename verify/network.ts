import type { Page } from 'playwright-core';

export interface NetLog {
  readonly requests: Array<{ url: string; range: string | undefined }>;
  readonly responses: Array<{ url: string; status: number; headers: Record<string, string> }>;
  readonly console: Array<{ type: string; text: string }>;
  /** Uncaught exceptions in the page. Every item must end with none (Review Focus 2). */
  readonly pageErrors: string[];
}

export function record(page: Page): NetLog {
  const log: NetLog = { requests: [], responses: [], console: [], pageErrors: [] };
  page.on('request', (request) => {
    log.requests.push({ url: request.url(), range: request.headers()['range'] });
  });
  page.on('response', (response) => {
    log.responses.push({ url: response.url(), status: response.status(), headers: response.headers() });
  });
  page.on('console', (message) => {
    log.console.push({ type: message.type(), text: message.text() });
  });
  page.on('pageerror', (error) => {
    log.pageErrors.push(error.message);
  });
  return log;
}

/** Requests for point-cloud bytes, as opposed to the page, Cesium, terrain or imagery. */
export function isData(url: string): boolean {
  return /\.(copc\.laz|las)(\?|$)/.test(url);
}
