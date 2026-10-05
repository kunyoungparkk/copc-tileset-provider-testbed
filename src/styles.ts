import { Cesium3DTileStyle } from 'cesium';
import type { COPCTilesetProvider } from 'copc-tileset-provider';

/**
 * Every style the page offers. The show conditions are chosen against what
 * Autzen carries, measured over its top two octree levels (131,060 points,
 * 2026-10-05), so each keeps or hides a share of points large enough to see.
 */
export const STYLES = {
  none: { label: '스타일 없음 (원본 색)' },
  byClass: {
    label: 'Classification별 색상',
    json: {
      color: {
        conditions: [
          ['${Classification} === 2', 'color("#a8794f")'],
          ['${Classification} >= 3 && ${Classification} <= 5', 'color("#3f9142")'],
          ['${Classification} === 6', 'color("#cf6a55")'],
          ['${Classification} === 9', 'color("#3b7dd8")'],
          ['true', 'color("#9aa0a6")'],
        ],
      },
    },
  },
  ground: { label: '지면만 (Classification 2)', json: { show: '${Classification} === 2' } }, // keeps 37%
  noVegetation: { label: '식생 제외 (Classification 3~5)', json: { show: '${Classification} < 3 || ${Classification} > 5' } }, // hides 51%
  buildings: { label: '건물만 (Classification 6)', json: { show: '${Classification} === 6' } }, // keeps 2.7%
  intensity: { label: 'Intensity > 6144', json: { show: '${Intensity} > 6144' } }, // the median
  gpsTime: { label: 'GpsTime > 247557', json: { show: '${GpsTime} > 247557' } }, // the median: half the flight lines
  laterReturns: { label: 'ReturnNumber > 1', json: { show: '${ReturnNumber} > 1' } }, // keeps 19%
  multiReturn: { label: 'NumberOfReturns > 1', json: { show: '${NumberOfReturns} > 1' } }, // keeps 47.5%
} as const;

export type StyleId = keyof typeof STYLES;

/** Applies a style to the open provider and records it as the one in effect. */
export function setStyle(probe: { provider: COPCTilesetProvider | undefined; style: StyleId }, id: StyleId): void {
  const provider = probe.provider;
  // A destroyed provider's tileset throws on every access (Review Focus 2).
  if (provider === undefined || provider.isDestroyed()) return;
  const definition = STYLES[id];
  provider.tileset.style = 'json' in definition ? new Cesium3DTileStyle(definition.json) : undefined;
  probe.style = id;
}
