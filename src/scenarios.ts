import * as Cesium from 'cesium';
import { browserPort, COPCTilesetProvider, type COPCTilesetProviderOptions } from 'copc-tileset-provider';
import { AUTZEN, type Dataset, local, otherHost, PATHS, SOFI } from './datasets.ts';
import { type Action, describeError, type Probe } from './probe.ts';

export interface Ctx {
  readonly widget: Cesium.CesiumWidget;
  readonly probe: Probe;
  /** Space a scenario may fill with controls of its own (item 44). */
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
  /** Metres to move the framed centre up or down (item 7's two loads share one pose). */
  readonly frameHeightOffset?: number;
}

/** Nothing runs in the page; the guide says what to do in a terminal or an editor. */
export const guideOnly: Scenario = async () => {};

export function open(options: OpenOptions = {}): Scenario {
  return async (ctx) => {
    await openProvider(ctx, options);
  };
}

/** Item 13: cancelled in the same tick as the call, so the outcome never depends on timing. */
export const abortOpen: Scenario = async () => {
  COPCTilesetProvider.registerCrs(AUTZEN.epsg, AUTZEN.proj4);
  const controller = new AbortController();
  const opening = COPCTilesetProvider.fromUrl(AUTZEN.url, { geoidHeight: AUTZEN.geoidHeight, signal: controller.signal });
  controller.abort();
  await opening;
};

/** Item 6: Autzen under EPSG:2992, or SoFi under EPSG:32611 when reopened with ?dataset=sofi. */
export const crsPair: Scenario = async (ctx) => {
  const sofi = new URLSearchParams(location.search).get('dataset') === 'sofi';
  await openProvider(ctx, { dataset: sofi ? SOFI : AUTZEN });
};

/** Item 7: ?geoid=none reopens the same side view without the correction, to compare. */
export const geoidCompare: Scenario = async (ctx) => {
  const without = new URLSearchParams(location.search).get('geoid') === 'none';
  // Without the correction the cloud, and the bounding sphere the camera frames,
  // sit 23 m higher. Bringing the framing down by the same amount keeps one
  // camera pose, so the cloud visibly rises against the terrain rather than
  // the terrain appearing to sink.
  await openProvider(ctx, {
    camera: 'side',
    geoidHeight: without ? null : undefined,
    frameHeightOffset: without ? AUTZEN.geoidHeight : 0,
  });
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
  probe.providersOpened += 1;
  probe.fileBytes = dataset.bytes;
  provider.tileset.tileFailed.addEventListener(() => {
    probe.tileFailures += 1;
  });
  widget.scene.primitives.add(provider);
  frame(widget.camera, provider, o.camera ?? 'oblique', o.frameHeightOffset ?? 0);
  return provider;
}

function frame(
  camera: Cesium.Camera,
  provider: COPCTilesetProvider,
  view: 'oblique' | 'side' | 'extent',
  heightOffset: number,
): void {
  if (view === 'extent') {
    camera.flyTo({ destination: provider.extent, duration: 0 });
    return;
  }
  // 'side' sits close and looks down at 20°: close enough that item 7's 23 m
  // geoid offset is not lost in a kilometre of scene, steep enough that a
  // click on flat ground lands on that same ground in both of item 7's loads
  // (at -4° the shifted cloud moved each click tens of metres along the view).
  const sphere = provider.tileset.boundingSphere.clone();
  if (heightOffset !== 0) {
    const centre = Cesium.Cartographic.fromCartesian(sphere.center);
    centre.height += heightOffset;
    sphere.center = Cesium.Cartographic.toCartesian(centre);
  }
  const pitch = view === 'side' ? -20 : -35;
  const range = view === 'side' ? sphere.radius * 1.1 : 0;
  camera.flyToBoundingSphere(sphere, {
    duration: 0,
    offset: new Cesium.HeadingPitchRange(Cesium.Math.toRadians(30), Cesium.Math.toRadians(pitch), range),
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
    label: 'maximumScreenSpaceError 16 → 4 (fromUrl 옵션이 쓰는 값)',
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
  switchDataset: (): Action => {
    const sofi = new URLSearchParams(location.search).get('dataset') === 'sofi';
    return {
      label: sofi ? 'Autzen으로 다시 열기' : 'SoFi로 다시 열기',
      run: () => {
        const url = new URL(location.href);
        if (sofi) url.searchParams.delete('dataset');
        else url.searchParams.set('dataset', 'sofi');
        location.href = url.href;
      },
    };
  },
  toggleGeoid: (): Action => {
    const without = new URLSearchParams(location.search).get('geoid') === 'none';
    return {
      label: without ? 'geoidHeight 적용해 다시 열기' : 'geoidHeight 없이 다시 열기',
      run: () => {
        const url = new URL(location.href);
        if (without) url.searchParams.delete('geoid');
        else url.searchParams.set('geoid', 'none');
        location.href = url.href;
      },
    };
  },
} satisfies Record<string, (ctx: Ctx) => Action>;

export type ItemActionId = keyof typeof ITEM_ACTIONS;

/**
 * The failing calls behind items 28 and 41-48, shared with item 49's table.
 * Item 49 runs them in this order on one page, and the coordinate-system
 * registry lives as long as the page: unregisteredCrs must come before the
 * two that register EPSG:2992.
 */
export const FAILURES = {
  relativeUrl: () => COPCTilesetProvider.fromUrl('./autzen.copc.laz'),
  notCopc: () => COPCTilesetProvider.fromUrl(local(PATHS.notCopc)),
  unregisteredCrs: () => COPCTilesetProvider.fromUrl(AUTZEN.url, { geoidHeight: AUTZEN.geoidHeight }),
  gridShift: () => {
    COPCTilesetProvider.registerCrs(AUTZEN.epsg, `${AUTZEN.proj4} +nadgrids=@conus`);
    return COPCTilesetProvider.fromUrl(AUTZEN.url, { geoidHeight: AUTZEN.geoidHeight });
  },
  nanGeoid: () => {
    COPCTilesetProvider.registerCrs(AUTZEN.epsg, AUTZEN.proj4);
    return COPCTilesetProvider.fromUrl(AUTZEN.url, { geoidHeight: Number.NaN });
  },
  noRange: () => COPCTilesetProvider.fromUrl(local(PATHS.noRange)),
  missing: () => COPCTilesetProvider.fromUrl(local(PATHS.missing)),
  noCors: () => COPCTilesetProvider.fromUrl(otherHost(PATHS.range)),
} as const;

export type FailureId = keyof typeof FAILURES;

export function fail(id: FailureId): Scenario {
  return async () => {
    await FAILURES[id]();
  };
}

/** Item 44: item 43's failure, then the fix its message names, on the same page. */
export const crsFix: Scenario = async (ctx) => {
  try {
    await FAILURES.unregisteredCrs();
  } catch (error) {
    ctx.probe.error = describeError(error);
  }
  const label = document.createElement('p');
  label.textContent = 'registerCrs(2992, …)에 넣을 proj4 정의 (epsg.io/2992에서 가져온 값)';
  const definition = document.createElement('textarea');
  definition.rows = 3;
  definition.value = AUTZEN.proj4;
  ctx.panel.append(label, definition);
  const fix: Action = {
    label: 'registerCrs 실행 후 다시 열기',
    run: async () => {
      // Gone before the first await, so a second click finds nothing to run
      // and cannot open a second point cloud on top of the first.
      ctx.probe.actions.delete('fixCrs');
      try {
        COPCTilesetProvider.registerCrs(AUTZEN.epsg, definition.value.trim());
        ctx.probe.error = undefined;
        await openProvider(ctx, { register: false });
      } catch (error) {
        ctx.probe.actions.set('fixCrs', fix);
        throw error;
      }
    },
  };
  ctx.probe.actions.set('fixCrs', fix);
};

const TABLE: ReadonlyArray<readonly [number, FailureId]> = [
  [41, 'relativeUrl'],
  [42, 'notCopc'],
  [43, 'unregisteredCrs'],
  [45, 'gridShift'],
  [46, 'nanGeoid'],
  [47, 'noRange'],
  [28, 'missing'],
  [48, 'noCors'],
];

/** Item 49: every error scenario on one page, caught by one instanceof. */
export const errorTable: Scenario = async ({ probe }) => {
  for (const [item, id] of TABLE) {
    try {
      await FAILURES[id]();
      probe.errorTable.push({ item, name: '(오류 없음)', code: undefined, message: 'the call succeeded', isCopcError: false });
    } catch (error) {
      probe.errorTable.push({ item, ...describeError(error) });
    }
  }
};
