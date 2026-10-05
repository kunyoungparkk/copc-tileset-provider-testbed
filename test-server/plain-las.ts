/**
 * A file that is valid LAS 1.4 and is not COPC, for item 47.
 *
 * The library checks the first 589 bytes in this order (src/copc/header.ts in
 * copc-tileset-provider): the LAS header parses, its length is 375, and the
 * record at byte 375 is copc/1. This file passes the first two and fails the
 * third — a WKT record sits at 375 — so the refusal is NotCopcError rather
 * than an earlier error about length or layout. Built in code rather than
 * committed, so what it contains can be read here.
 */
const HEADER_LENGTH = 375;
const VLR_HEADER_LENGTH = 54;
// The library's first read is bytes 0-588; a shorter file fails that read's
// length check before its header is ever looked at.
const FIRST_READ_LENGTH = 589;

const WKT_EPSG_4326 =
  'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563,' +
  'AUTHORITY["EPSG","7030"]],AUTHORITY["EPSG","6326"]],PRIMEM["Greenwich",0,' +
  'AUTHORITY["EPSG","8901"]],UNIT["degree",0.0174532925199433,' +
  'AUTHORITY["EPSG","9122"]],AUTHORITY["EPSG","4326"]]';

export function plainLas(): Uint8Array {
  const encoder = new TextEncoder();
  const wkt = encoder.encode(`${WKT_EPSG_4326}\0`);
  const length = Math.max(HEADER_LENGTH + VLR_HEADER_LENGTH + wkt.length, FIRST_READ_LENGTH);
  const bytes = new Uint8Array(length);
  const view = new DataView(bytes.buffer);

  bytes.set(encoder.encode('LASF'), 0);
  view.setUint8(24, 1); // version major
  view.setUint8(25, 4); // version minor
  view.setUint16(94, HEADER_LENGTH, true);
  view.setUint32(96, length, true); // point data offset: no points follow
  view.setUint32(100, 1, true); // one VLR
  view.setUint8(104, 6); // point format 6
  view.setUint16(105, 30, true); // its record length
  for (const offset of [131, 139, 147]) view.setFloat64(offset, 0.01, true); // x/y/z scale

  const vlr = HEADER_LENGTH;
  bytes.set(encoder.encode('LASF_Projection'), vlr + 2);
  view.setUint16(vlr + 18, 2112, true); // OGC WKT record
  view.setUint16(vlr + 20, wkt.length, true);
  bytes.set(wkt, vlr + VLR_HEADER_LENGTH);
  return bytes;
}
