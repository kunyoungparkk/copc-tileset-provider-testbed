import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainLas } from './plain-las.ts';

const bytes = plainLas();
const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const text = (start: number, end: number): string =>
  new TextDecoder().decode(bytes.subarray(start, end)).replace(/\0+$/, '');

test('covers the library first read of 589 bytes', () => {
  assert.ok(bytes.length >= 589, `${bytes.length} bytes`);
});

test('is LAS 1.4 with the 375-byte header COPC requires', () => {
  assert.equal(text(0, 4), 'LASF');
  assert.equal(view.getUint8(24), 1);
  assert.equal(view.getUint8(25), 4);
  assert.equal(view.getUint16(94, true), 375);
});

test('has a WKT record, not copc/1, at byte 375', () => {
  assert.equal(text(377, 393), 'LASF_Projection');
  assert.equal(view.getUint16(375 + 18, true), 2112);
  assert.match(text(375 + 54, bytes.length), /^GEOGCS\["WGS 84"/);
});
