import * as Cesium from 'cesium';

new Cesium.CesiumWidget('globe', {
  baseLayer: Cesium.ImageryLayer.fromWorldImagery({}),
  terrain: Cesium.Terrain.fromWorldTerrain(),
});
