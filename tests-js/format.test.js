import test from 'node:test';
import assert from 'node:assert/strict';

import { formatDate, formatCount, ZONE_LABEL } from '../assets/js/ui/format.js';
import { formatTimestamp } from '../assets/js/ui/timeline.js';

// 03:20 UTC is 09:20 in Dhaka (UTC+6, no daylight saving).
const TS = '2026-12-01T03:20:48Z';

test('formatDate: Dhaka time, day before month, 24-hour clock', () => {
  assert.equal(formatDate(TS), '1 Dec 2026, 09:20');
  assert.equal(formatDate(TS, { year: false }), '1 Dec, 09:20');
  assert.equal(formatDate(TS, { zone: true }), `1 Dec 2026, 09:20 ${ZONE_LABEL}`);
  assert.equal(formatDate(TS, { zone: true, long: true }), '1 December 2026, 09:20 Dhaka time');
});

test('formatDate: a UTC evening is the next morning in Dhaka', () => {
  assert.equal(formatDate('2026-11-30T21:08:00Z'), '1 Dec 2026, 03:08');
});

test('formatDate: invalid input comes back unchanged', () => {
  assert.equal(formatDate('not-a-date'), 'not-a-date');
});

test('formatTimestamp: compact Dhaka time for the slider and change lists', () => {
  assert.equal(formatTimestamp(TS), '1 Dec, 09:20');
});

test('formatCount: en-US separators whatever the input', () => {
  assert.equal(formatCount(1373), '1,373');
  assert.equal(formatCount(3303227), '3,303,227');
  assert.equal(formatCount(undefined), '0');
});
