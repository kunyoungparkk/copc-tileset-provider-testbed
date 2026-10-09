import * as Cesium from 'cesium';
import { captureFrame, changedFraction, distinctColours, settle, waitFrames } from './frames.ts';
import { ITEMS } from './items.ts';
import { attachPicker, renderControls, renderError, renderGuide, renderItemList, section, startStatsPanel } from './panels.ts';
import { createProbe, describeError, type Testbed } from './probe.ts';
import { commonActions, type Ctx, ITEM_ACTIONS } from './scenarios.ts';
import { setStyle, type StyleId } from './styles.ts';
import { countWorkers } from './worker-count.ts';

const token: unknown = import.meta.env.VITE_CESIUM_ION_TOKEN;
// Only when set: an empty string would replace the default token Cesium ships
// with, which is what a run without .env relies on.
if (typeof token === 'string' && token !== '') Cesium.Ion.defaultAccessToken = token;

const requested = Number(new URLSearchParams(location.search).get('item'));
const item = ITEMS.find((candidate) => candidate.no === requested);

const widget = new Cesium.CesiumWidget('globe', {
  baseLayer: Cesium.ImageryLayer.fromWorldImagery({}),
  terrain: Cesium.Terrain.fromWorldTerrain(),
  // Keeps the presented frame readable, so verify/ can compare frames.
  contextOptions: { webgl: { preserveDrawingBuffer: true } },
});

const probe = createProbe(item?.no ?? 0);
// Before any scenario runs, so every decode Worker the library starts is counted.
countWorkers(probe.workers);
const side = document.getElementById('side')!;
renderItemList(document.getElementById('items')!, ITEMS, item?.no);
renderGuide(section(side, '시험항목'), item);
const panel = section(side, '조작');
const controls = document.createElement('div');
panel.append(controls);
startStatsPanel(section(side, 'stats'), widget.scene, probe);
// A box inside the section, so re-rendering the error keeps the heading.
const errorBox = document.createElement('div');
section(side, '오류').append(errorBox);
attachPicker(section(side, '클릭 위치'), widget.scene, probe, item?.clickState);

const ctx: Ctx = { widget, probe, panel };

async function run(id: string): Promise<void> {
  // A button rendered before its action retired itself (item 44) is a no-op.
  const action = probe.actions.get(id);
  if (action === undefined) return;
  try {
    await action.run();
  } catch (error) {
    probe.error = describeError(error);
  }
  refresh();
}

function refresh(): void {
  if (probe.provider !== undefined) {
    for (const [id, action] of Object.entries(commonActions(ctx))) {
      if (!probe.actions.has(id)) probe.actions.set(id, action);
    }
  }
  renderControls(controls, probe, item, (id) => void run(id));
  renderError(errorBox, probe);
}

for (const id of item?.actions ?? []) probe.actions.set(id, ITEM_ACTIONS[id](ctx));

// Cesium's widget catches a render-loop error itself and stops rendering, so
// it never reaches the page as an uncaught exception. Show it like any other.
widget.scene.renderError.addEventListener((_scene: Cesium.Scene, error: unknown) => {
  probe.error = describeError(error);
  refresh();
});

const testbed: Testbed = {
  probe,
  stats: () => probe.provider?.stats(),
  run,
  applyStyle: (style) => {
    setStyle(probe, style as StyleId);
    renderControls(controls, probe, item, (id) => void run(id));
  },
  settle: () => settle(widget.scene, probe.provider),
  frame: async () => {
    await waitFrames(widget.scene, 10);
    return captureFrame(widget.scene);
  },
  hiddenFrame: async () => {
    const tileset = probe.provider!.tileset;
    tileset.show = false;
    await waitFrames(widget.scene, 10);
    const hidden = captureFrame(widget.scene);
    tileset.show = true;
    await waitFrames(widget.scene, 10);
    return hidden;
  },
  changed: changedFraction,
  colours: distinctColours,
  cameraInExtent: () => Cesium.Rectangle.contains(probe.provider!.extent, widget.camera.positionCartographic),
  extentCentre: () => {
    const centre = Cesium.Rectangle.center(probe.provider!.extent);
    return { lat: Cesium.Math.toDegrees(centre.latitude), lon: Cesium.Math.toDegrees(centre.longitude) };
  },
};
window.__testbed = testbed;

if (item !== undefined) {
  try {
    await item.scenario(ctx);
    probe.status = 'ready';
  } catch (error) {
    probe.error = describeError(error);
    probe.status = 'failed';
  }
}
refresh();
