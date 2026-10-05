import * as Cesium from 'cesium';
import { browserPort, COPCTilesetProvider, type COPCTilesetProviderOptions } from 'copc-tileset-provider';
import { AUTZEN, type Dataset, local, PATHS, SOFI } from './datasets.ts';
import type { Action, Probe } from './probe.ts';

export interface Ctx {
  readonly widget: Cesium.CesiumWidget;
  readonly probe: Probe;
  /** Space a scenario may fill with controls of its own (item 49). */
  readonly panel: HTMLElement;
}

export type Scenario = (ctx: Ctx) => Promise<void>;

export interface OpenOptions {
  /** Default AUTZEN. */
  readonly dataset?: Dataset;
  /** Default the dataset's own URL. */
  readonly url?: string;
  /** Default true: registerCrs(dataset.epsg, dataset.proj4) before opening. */
  readonly register?: boolean;
  /** Default the dataset's own value, if it has one. null passes none. */
  readonly geoidHeight?: number | null;
  readonly workerPoolSize?: number;
  readonly customWorker?: boolean;
  readonly countFetch?: boolean;
  /** Default 'oblique'. */
  readonly camera?: 'oblique' | 'side' | 'extent';
}

/** Nothing runs in the page; the guide says what to do in a terminal or an editor. */
export const guideOnly: Scenario = async () => {};

export function open(options: OpenOptions = {}): Scenario {
  return async (ctx) => {
    await openProvider(ctx, options);
  };
}

/** Item 14: cancelled in the same tick as the call, so the outcome never depends on timing. */
export const abortOpen: Scenario = async () => {
  COPCTilesetProvider.registerCrs(AUTZEN.epsg, AUTZEN.proj4);
  const controller = new AbortController();
  const opening = COPCTilesetProvider.fromUrl(AUTZEN.url, { geoidHeight: AUTZEN.geoidHeight, signal: controller.signal });
  controller.abort();
  await opening;
};

export async function openProvider(ctx: Ctx, o: OpenOptions): Promise<COPCTilesetProvider> {
  const { widget, probe } = ctx;
  const dataset = o.dataset ?? AUTZEN;
  if (o.register ?? true) COPCTilesetProvider.registerCrs(dataset.epsg, dataset.proj4);
  const geoidHeight =
    o.geoidHeight === undefined ? ('geoidHeight' in dataset ? dataset.geoidHeight : undefined) : (o.geoidHeight ?? undefined);

  const options: COPCTilesetProviderOptions = {
    ...(geoidHeight !== undefined ? { geoidHeight } : {}),
    ...(o.workerPoolSize !== undefined ? { workerPoolSize: o.workerPoolSize } : {}),
    ...(o.customWorker === true
      ? {
          spawnWorker: () =>
            browserPort(new Worker(new URL('./custom-worker.ts', import.meta.url), { type: 'module' })),
        }
      : {}),
    ...(o.countFetch === true
      ? {
          fetch: (input: RequestInfo | URL, init?: RequestInit) => {
            probe.fetchCalls += 1;
            return globalThis.fetch(input, init);
          },
        }
      : {}),
  };

  const provider = await COPCTilesetProvider.fromUrl(o.url ?? dataset.url, options);
  probe.openSnapshot = provider.stats().range;
  probe.provider = provider;
  provider.tileset.tileFailed.addEventListener(() => {
    probe.tileFailures += 1;
  });
  widget.scene.primitives.add(provider);
  frame(widget.camera, provider, o.camera ?? 'oblique');
  return provider;
}

function frame(camera: Cesium.Camera, provider: COPCTilesetProvider, view: 'oblique' | 'side' | 'extent'): void {
  if (view === 'extent') {
    camera.flyTo({ destination: provider.extent, duration: 0 });
    return;
  }
  const pitch = view === 'side' ? -10 : -35;
  camera.flyToBoundingSphere(provider.tileset.boundingSphere, {
    duration: 0,
    offset: new Cesium.HeadingPitchRange(Cesium.Math.toRadians(30), Cesium.Math.toRadians(pitch), 0),
  });
}

/** Offered on every item once a provider is open: the Random Test's toolbox. */
export function commonActions(ctx: Ctx): Record<string, Action> {
  return {
    zoomIn: {
      label: '확대',
      run: () => {
        const camera = ctx.widget.camera;
        camera.zoomIn(camera.positionCartographic.height * 0.5);
      },
    },
    destroy: {
      label: 'destroy() 호출',
      run: () => {
        ctx.probe.provider?.destroy();
      },
    },
  };
}

/** Actions only some items offer, by id; items.ts lists them per item. */
export const ITEM_ACTIONS = {
  msse4: (ctx: Ctx): Action => ({
    label: 'maximumScreenSpaceError 16 → 4',
    run: () => {
      // The option fromUrl takes is passed straight to this field, so changing
      // it here at the same viewpoint is the same knob (docs/design.md §3).
      const provider = ctx.probe.provider;
      if (provider !== undefined && !provider.isDestroyed()) provider.tileset.maximumScreenSpaceError = 4;
    },
  }),
  sofiSubPage: (ctx: Ctx): Action => ({
    label: '하위 페이지 위치로 이동',
    run: () => {
      const { lon, lat, height } = SOFI.subPage;
      ctx.widget.camera.setView({
        destination: Cesium.Cartesian3.fromDegrees(lon, lat, height),
        orientation: { heading: 0, pitch: -Cesium.Math.PI_OVER_TWO, roll: 0 },
      });
    },
  }),
} satisfies Record<string, (ctx: Ctx) => Action>;

export type ItemActionId = keyof typeof ITEM_ACTIONS;

/** The failing calls behind items 33 and 46-54, shared with item 55's table. */
export const FAILURES = {
  missing: () => COPCTilesetProvider.fromUrl(local(PATHS.missing)),
} as const;

export type FailureId = keyof typeof FAILURES;

export function fail(id: FailureId): Scenario {
  return async () => {
    await FAILURES[id]();
  };
}
