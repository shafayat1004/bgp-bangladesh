import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { dataLabelText } from '../assets/js/ui/controls.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const precache = JSON.parse(read('sw.js').match(/const PRECACHE = (\[[^\]]*\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));
const listed = new Set(precache.map(u => (u === './' ? 'index.html' : u)));

function files(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
}

test('service worker: every precached file exists', () => {
  for (const f of listed) assert.ok(fs.existsSync(path.join(ROOT, f)), `${f} is precached but missing`);
});

test('service worker: every script is precached, so the site opens offline', () => {
  for (const f of files('assets/js').filter(f => f.endsWith('.js'))) assert.ok(listed.has(f), `${f} is not in PRECACHE (sw.js)`);
});

test('service worker: everything the page head and body load is precached', () => {
  const html = read('index.html');
  const local = [...html.matchAll(/<(?:link|script)\b[^>]*?\b(?:href|src)="([^"]+)"/g)]
    .map(m => m[1]).filter(u => !/^(https?:)?\/\//.test(u));
  assert.ok(local.length >= 5, 'found too few page files');
  for (const u of local) assert.ok(listed.has(u), `${u} is loaded by index.html but not precached`);
});

test('manifest: icons exist and the start page is the site', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.start_url, './');
  assert.equal(m.display, 'standalone');
  for (const icon of m.icons) assert.ok(fs.existsSync(path.join(ROOT, icon.src)), `${icon.src} missing`);
  assert.ok(m.icons.some(i => i.purpose === 'maskable'), 'no maskable icon');
});

test('data label says offline only while offline', () => {
  assert.equal(dataLabelText('Static data from: 1 Dec 2026', true), 'Static data from: 1 Dec 2026');
  assert.equal(dataLabelText('Static data from: 1 Dec 2026', false), 'Static data from: 1 Dec 2026 (offline)');
});
