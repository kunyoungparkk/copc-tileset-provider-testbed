/**
 * Counts the Workers this page starts and ends, so the decode pool shows in
 * the stats panel (items 3, 4, 5, 40) as well as in DevTools, where Cesium's
 * two terrain Workers sit in the same list. The library's bundled Workers come
 * from blob: URLs; item 5's own Worker is src/custom-worker.ts.
 */
export interface WorkerCount {
  bundled: number;
  custom: number;
}

export function countWorkers(count: WorkerCount): void {
  const Native = window.Worker;
  window.Worker = class extends Native {
    #kind: keyof WorkerCount | undefined;

    constructor(url: string | URL, options?: WorkerOptions) {
      super(url, options);
      const href = String(url);
      this.#kind = href.startsWith('blob:') ? 'bundled' : href.includes('custom-worker') ? 'custom' : undefined;
      if (this.#kind !== undefined) count[this.#kind] += 1;
    }

    override terminate(): void {
      if (this.#kind !== undefined) {
        count[this.#kind] -= 1;
        this.#kind = undefined;
      }
      super.terminate();
    }
  };
}
