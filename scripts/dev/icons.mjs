#!/usr/bin/env node
/**
 * Draw the app icons from assets/img/favicon.svg. Run after changing it; the
 * PNGs and the .ico are committed.
 *
 * Usage: npm run icons
 *
 * Writes into assets/img/: icon-192.png and icon-512.png (rounded tile,
 * transparent corners), maskable-512.png (square, full bleed, the drawing
 * shrunk into the circle Android keeps when it cuts its own shape) and
 * apple-touch-icon.png (180, square: iOS rounds it). Writes favicon.ico
 * (16, 32 and 48 px) next to index.html.
 */
import fs from 'node:fs';
import path from 'node:path';
import { launchBrowser, ROOT } from './lib/site.mjs';

const IMG = path.join(ROOT, 'assets', 'img');
const SVG = fs.readFileSync(path.join(IMG, 'favicon.svg'), 'utf8');
const SQUARE = SVG.replace(' rx="14"', '');
// The safe zone of a maskable icon is the centre circle of 80 % of its width.
const MASKABLE = SQUARE.replace('<g id="art">', '<g id="art" transform="translate(32 32) scale(0.78) translate(-32 -32)">');

/** PNG bytes of an SVG drawn at size x size. */
async function png(page, svg, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

/** An .ico holding PNG images (allowed since Windows Vista, read by every browser). */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(size % 256, e);
    header.writeUInt8(size % 256, e + 1);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map(i => i.data)]);
}

const browser = await launchBrowser();
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const out = {
    'icon-192.png': await png(page, SVG, 192),
    'icon-512.png': await png(page, SVG, 512),
    'maskable-512.png': await png(page, MASKABLE, 512),
    'apple-touch-icon.png': await png(page, SQUARE, 180),
  };
  const small = [];
  for (const size of [16, 32, 48]) small.push({ size, data: await png(page, SVG, size) });
  for (const [name, data] of Object.entries(out)) fs.writeFileSync(path.join(IMG, name), data);
  fs.writeFileSync(path.join(ROOT, 'favicon.ico'), ico(small));
  console.log(`Wrote ${Object.keys(out).join(', ')} into assets/img/ and favicon.ico`);
} finally {
  await browser.close();
}
