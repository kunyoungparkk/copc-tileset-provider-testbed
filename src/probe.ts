import { CopcTilesetError, type COPCTilesetProvider, type ProviderStats, type RangeStats } from 'copc-tileset-provider';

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
  /** stats().range the moment fromUrl resolved, before any tile was asked for (items 12, 13). */
  openSnapshot: RangeStats | undefined;
  error: CaughtError | undefined;
  /** Item 55: one row per error scenario it ran. */
  readonly errorTable: Array<CaughtError & { readonly item: number }>;
  /** Calls through the fetch option, when the scenario passed one (item 29). */
  fetchCalls: number;
  tileFailures: number;
  pick: PickResult | undefined;
  readonly actions: Map<string, Action>;
}

export function createProbe(item: number): Probe {
  return {
    item,
    status: 'running',
    provider: undefined,
    openSnapshot: undefined,
    error: undefined,
    errorTable: [],
    fetchCalls: 0,
    tileFailures: 0,
    pick: undefined,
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
