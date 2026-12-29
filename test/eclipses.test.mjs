// Eclipse predictions vs NASA's Five Millennium Canon values (peak time and geographic location of greatest
// eclipse), matching the handoff's manual checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextEclipses, makeObserver, KFRR } from '../src/astro.js';

const minutes = (a, b) => Math.abs(a.getTime() - b.getTime()) / 60000;

test('2024-04-08 total solar eclipse matches NASA within 5 minutes and 0.5 deg', () => {
  const { solar } = nextEclipses(new Date('2024-01-01T00:00:00Z'), makeObserver(KFRR), 2);
  const e = solar.find((s) => s.peak.toISOString().startsWith('2024-04-08'));
  assert.ok(e, 'no 2024-04-08 eclipse found in the search window');
  assert.equal(e.kind, 'total');
  assert.ok(minutes(e.peak, new Date('2024-04-08T18:17:15Z')) < 5);
  assert.ok(Math.abs(e.lat - 25) < 0.5 && Math.abs(e.lon - (-104)) < 0.5);
});

test('2026-08-12 total solar eclipse matches NASA within 5 minutes and 0.5 deg', () => {
  const { solar } = nextEclipses(new Date('2026-01-01T00:00:00Z'), makeObserver(KFRR), 3);
  const e = solar.find((s) => s.peak.toISOString().startsWith('2026-08-12'));
  assert.ok(e, 'no 2026-08-12 eclipse found in the search window');
  assert.equal(e.kind, 'total');
  assert.ok(minutes(e.peak, new Date('2026-08-12T17:45:51Z')) < 5);
  assert.ok(Math.abs(e.lat - 65) < 0.5 && Math.abs(e.lon - (-25)) < 0.5);
});

test('2025-03-14 total lunar eclipse matches NASA within 5 minutes', () => {
  const { lunar } = nextEclipses(new Date('2025-01-01T00:00:00Z'), makeObserver(KFRR), 2);
  const e = lunar.find((l) => l.peak.toISOString().startsWith('2025-03-14'));
  assert.ok(e, 'no 2025-03-14 lunar eclipse found');
  assert.equal(e.kind, 'total');
  assert.ok(minutes(e.peak, new Date('2025-03-14T06:58:41Z')) < 5);
});
