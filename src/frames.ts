import type { Scene } from 'cesium';
import type { COPCTilesetProvider } from 'copc-tileset-provider';

/**
 * Calls `onFrame` after each rendered frame until it returns true. Rejects as
 * soon as Cesium stops rendering — its widget halts the loop on a render
 * error, so no frame would ever come again — or after `timeoutMs`, so a caller
 * is never left waiting on a loop that has ended.
 */
function untilFrame(scene: Scene, timeoutMs: number, onFrame: () => boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = (): void => {
      clearTimeout(timer);
      removeFrame();
      removeError();
    };
    const timer = setTimeout(() => {
      stop();
      reject(new Error(`no answer from the render loop in ${timeoutMs} ms`));
    }, timeoutMs);
    const removeError = scene.renderError.addEventListener((_scene: Scene, error: unknown) => {
      stop();
      reject(new Error(`rendering stopped: ${error instanceof Error ? error.message : String(error)}`));
    });
    const removeFrame = scene.postRender.addEventListener(() => {
      if (onFrame()) {
        stop();
        resolve();
      }
    });
  });
}

/** Resolves after `count` rendered frames. */
export function waitFrames(scene: Scene, count: number, timeoutMs = 15_000): Promise<void> {
  let left = count;
  return untilFrame(scene, timeoutMs, () => {
    left -= 1;
    return left <= 0;
  });
}

/**
 * Resolves once the globe and the tileset have reported everything loaded for
 * `quietFrames` frames in a row, so a capture or a stats read sees the view
 * the camera has settled on.
 */
export function settle(
  scene: Scene,
  provider: COPCTilesetProvider | undefined,
  quietFrames = 30,
  timeoutMs = 120_000,
): Promise<void> {
  let quiet = 0;
  return untilFrame(scene, timeoutMs, () => {
    // A destroyed provider's tileset is destroyed too, and touching it throws.
    const tilesetDone = provider === undefined || provider.isDestroyed() || provider.tileset.tilesLoaded;
    quiet = tilesetDone && scene.globe.tilesLoaded ? quiet + 1 : 0;
    return quiet >= quietFrames;
  });
}

/** The canvas as pixels. Readable because main.ts asks for preserveDrawingBuffer. */
export function captureFrame(scene: Scene): ImageData {
  const source = scene.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(source, 0, 0);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function differs(a: ImageData, b: ImageData, i: number, tolerance: number): boolean {
  return (
    Math.abs(a.data[i] - b.data[i]) > tolerance ||
    Math.abs(a.data[i + 1] - b.data[i + 1]) > tolerance ||
    Math.abs(a.data[i + 2] - b.data[i + 2]) > tolerance
  );
}

/** Fraction of pixels whose colour moved by more than `tolerance` on any channel. */
export function changedFraction(a: ImageData, b: ImageData, tolerance = 24): number {
  let changed = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (differs(a, b, i, tolerance)) changed += 1;
  }
  return changed / (a.data.length / 4);
}

/**
 * Distinct colours, at 4 bits per channel, among the pixels the point cloud
 * covers: those that differ between a frame with it shown and one without.
 */
export function distinctColours(shown: ImageData, hidden: ImageData, tolerance = 24): number {
  const colours = new Set<number>();
  for (let i = 0; i < shown.data.length; i += 4) {
    if (!differs(shown, hidden, i, tolerance)) continue;
    colours.add(((shown.data[i] >> 4) << 8) | ((shown.data[i + 1] >> 4) << 4) | (shown.data[i + 2] >> 4));
  }
  return colours.size;
}
