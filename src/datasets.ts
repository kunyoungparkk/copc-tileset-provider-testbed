/**
 * The two public COPC files every scenario reads, and the test-server routes
 * (test-server/plugin.ts) that relay or stand in for them.
 */
export const AUTZEN = {
  name: 'Autzen',
  url: 'https://s3.amazonaws.com/hobu-lidar/autzen-classified.copc.laz',
  epsg: 2992,
  // EPSG:2992, Oregon Statewide Lambert in international feet, as in the
  // library's own README.
  proj4:
    '+proj=lcc +lat_0=41.75 +lon_0=-120.5 +lat_1=43 +lat_2=45.5 ' +
    '+x_0=399999.9999984 +y_0=0 +datum=NAD83 +units=ft +no_defs',
  // Geoid separation at Autzen (44.0587, -123.0687) from NOAA's NGS geoid
  // service; the library's live demo uses the same value.
  geoidHeight: -23.333,
  bytes: 81_123_042,
} as const;

export const SOFI = {
  name: 'SoFi',
  url: 'https://s3.amazonaws.com/hobu-lidar/sofi.copc.laz',
  epsg: 32611,
  proj4: '+proj=utm +zone=11 +datum=WGS84 +units=m +no_defs',
  bytes: 2_029_696_615,
  // Centre of hierarchy sub-page 4-3-3-1, the first of the root page's 111
  // sub-pages (all at depth 4, cubes 78.6 m wide). Measured 2026-10-05.
  subPage: { lon: -118.3415, lat: 33.95051, height: 300 },
} as const;

export type Dataset = typeof AUTZEN | typeof SOFI;

/** This page load's id on the flaky route, so its first attempts fail afresh on every run (item 27). */
export const SESSION = crypto.randomUUID();

export const PATHS = {
  range: '/test/range/autzen.copc.laz',
  noRange: '/test/no-range/autzen.copc.laz',
  flaky: `/test/flaky/${SESSION}/autzen.copc.laz`,
  notCopc: '/test/range/not-copc.las',
  missing: '/test/range/missing.copc.laz',
} as const;

/** An absolute URL on this dev server; fromUrl refuses relative ones (item 41). */
export function local(path: string): string {
  return new URL(path, location.href).href;
}

/** The same dev server under its other loopback name: cross-origin, and answered without CORS (item 48). */
export function otherHost(path: string): string {
  const url = new URL(path, location.href);
  url.hostname = url.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
  return url.href;
}
