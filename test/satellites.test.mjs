// Satellite (SGP4) sanity: ISS at a known recent epoch stays in a plausible LEO range/altitude band, and
// nextPass finds a pass within a day for a real station TLE at a mid-latitude site (statistically near-certain).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { satelliteAzAlt, makeSatrec, nextPass } from '../src/satellites.js';
import { TLE, KFRR } from '../src/index.js';

const iss = TLE.find((t) => t.name.startsWith('ISS (ZARYA)'));

test('ISS propagates to a plausible LEO range near its TLE epoch', () => {
  const satrec = makeSatrec(iss);
  // epoch encoded in l1 columns 19-32 (YYDDD.DDDDDDDD); just propagate "now" relative to repo generation, which is
  // recent enough that SGP4 has not drifted into nonsense (no NaNs, altitude-consistent range).
  const r = satelliteAzAlt(satrec, new Date('2026-12-29T12:00:00Z'), KFRR);
  assert.ok(r);
  assert.ok(Number.isFinite(r.az) && Number.isFinite(r.alt));
  assert.ok(r.rangeKm > 100 && r.rangeKm < 15000, `implausible range ${r.rangeKm}`);
});

test('nextPass finds a visible ISS pass within 10 days of a fixed start', () => {
  const p = nextPass(iss, new Date('2026-12-29T00:00:00Z'), KFRR, { horizonMinutes: 10 * 24 * 60 });
  assert.ok(p, 'no pass found in 10 days (unexpected for the ISS at a mid-latitude site)');
  assert.ok(p.alt >= 10);
});
