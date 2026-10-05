import type { Scene } from 'cesium';
import type { COPCTilesetProvider } from 'copc-tileset-provider';

/** Resolves after `count` rendered frames. */
export function waitFrames(scene: Scene, count: number): Promise<void> {
  return new Promise((resolve) => {
    let left = count;
    const remove = scene.postRender.addEventListener(() => {
      left -= 1;
      if (left <= 0) {
        remove();
        resolve();
      }
    });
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
  const started = performance.now();
  let quiet = 0;
  return new Promise((resolve, reject) => {
    const remove = scene.postRender.addEventListener(() => {
      // A destroyed provider's tileset is destroyed too, and touching it throws.
      const tilesetDone = provider === undefined || provider.isDestroyed() || provider.tileset.tilesLoaded;
      quiet = tilesetDone && scene.globe.tilesLoaded ? quiet + 1 : 0;
      if (quiet >= quietFrames) {
        remove();
        resolve();
      } else if (performance.now() - started > timeoutMs) {
        remove();
        reject(new Error(`not settled after ${timeoutMs} ms`));
      }
    });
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
