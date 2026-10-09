import { CopcTilesetError, type COPCTilesetProvider, type ProviderStats, type RangeStats } from 'copc-tileset-provider';
import type { StyleId } from './styles.ts';
import type { WorkerCount } from './worker-count.ts';

export interface CaughtError {
  readonly name: string;
  readonly code: string | undefined;
  readonly message: string;
  readonly isCopcError: boolean;
}

export interface PickResult {
  readonly lat: number;
  readonly lon: number;
  /** Ellipsoidal, in metres. */
  readonly height: number;
  readonly onPointCloud: boolean;
}

export interface Action {
  readonly label: string;
  readonly run: () => void | Promise<void>;
}

/** Everything verify/ reads from a page. One per page load, so one per item. */
export interface Probe {
  readonly item: number;
  status: 'running' | 'ready' | 'failed';
  provider: COPCTilesetProvider | undefined;
  /** Providers opened on this page; more than one means one was stacked on another (item 44). */
  providersOpened: number;
  /** Size of the open file, for the stats panel's share of it read so far (item 25). */
  fileBytes: number | undefined;
  /** Live decode Workers, counted by src/worker-count.ts. */
  readonly workers: WorkerCount;
  /** stats().range the moment fromUrl resolved, before any tile was asked for (items 11, 12). */
  openSnapshot: RangeStats | undefined;
  error: CaughtError | undefined;
  /** Item 49: one row per error scenario it ran. */
  readonly errorTable: Array<CaughtError & { readonly item: number }>;
  /** Calls through the fetch option, when the scenario passed one (item 24). */
  fetchCalls: number;
  tileFailures: number;
  pick: PickResult | undefined;
  /** The style in effect, so every control that shows one shows the same. */
  style: StyleId;
  readonly actions: Map<string, Action>;
}

export function createProbe(item: number): Probe {
  return {
    item,
    status: 'running',
    provider: undefined,
    providersOpened: 0,
    fileBytes: undefined,
    workers: { bundled: 0, custom: 0 },
    openSnapshot: undefined,
    error: undefined,
    errorTable: [],
    fetchCalls: 0,
    tileFailures: 0,
    pick: undefined,
    style: 'none',
    actions: new Map(),
  };
}

export function describeError(error: unknown): CaughtError {
  const fields = error as { name?: unknown; code?: unknown; message?: unknown } | null;
  return {
    name: typeof fields?.name === 'string' ? fields.name : typeof error,
    code: typeof fields?.code === 'string' ? fields.code : undefined,
    message: typeof fields?.message === 'string' ? fields.message : String(error),
    isCopcError: error instanceof CopcTilesetError,
  };
}

/** What a page exposes as window.__testbed for verify/. */
export interface Testbed {
  readonly probe: Probe;
  stats(): ProviderStats | undefined;
  run(action: string): Promise<void>;
  applyStyle(style: string): void;
  settle(): Promise<void>;
  frame(): Promise<ImageData>;
  hiddenFrame(): Promise<ImageData>;
  changed(a: ImageData, b: ImageData): number;
  colours(shown: ImageData, hidden: ImageData): number;
  cameraInExtent(): boolean;
  extentCentre(): { lat: number; lon: number };
}

declare global {
  interface Window {
    __testbed: Testbed;
  }
}
