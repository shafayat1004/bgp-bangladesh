import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://www.shafayat.bd/bgp-bangladesh/';
const text = fs.readFileSync(path.join(ROOT, 'llms.txt'), 'utf8');

test('llms.txt: title, summary, and every link to this site names a file that exists', () => {
  assert.match(text, /^# BGP Bangladesh\n\n> /);
  const own = [...text.matchAll(/\]\((https:\/\/www\.shafayat\.bd\/bgp-bangladesh\/[^)]*)\)/g)].map(m => m[1]);
  assert.ok(own.length >= 5, 'too few links to the site');
  for (const url of own) {
    const file = url.slice(SITE.length) || 'index.html';
    assert.ok(fs.existsSync(path.join(ROOT, file)), `${url} has no file ${file}`);
  }
});
