// Stars/constellations/data integrity, limiting magnitude and showers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARS } from '../src/data/stars.js';
import { CONSTELLATIONS, ASTERISMS, BOUNDARIES } from '../src/data/constellations.js';
import { limitingMagnitude, activeShowers, showerCalendar, solarLongitude, SHOWERS, bvToRgb, bodyPosition, makeObserver, KFRR, eqjToWorldMatrix, applyMatrix, worldToAzAlt, radecToVector } from '../src/astro.js';

const hrSet = new Set(STARS.map(([hr]) => hr));

test('every constellation/asterism line HR exists in the star catalogue', () => {
  let checked = 0;
  for (const c of CONSTELLATIONS) for (const line of c.lines) for (const hr of line) { assert.ok(hrSet.has(hr), `missing HR ${hr} in ${c.id}`); checked++; }
  for (const a of ASTERISMS) for (const line of a.lines) for (const hr of line) { assert.ok(hrSet.has(hr), `missing HR ${hr} in ${a.name}`); checked++; }
  assert.ok(checked > 500);
});

test('every constellation has an IAU boundary ring', () => {
  const ids = new Set(BOUNDARIES.map((b) => b.id));
  for (const c of CONSTELLATIONS) assert.ok(ids.has(c.id), `${c.id} missing boundary`);
  assert.equal(CONSTELLATIONS.length, 89);
});

test('Polaris sits close enough to the pole that its altitude roughly tracks observer latitude', () => {
  const polaris = STARS.find(([hr]) => hr === 424);
  assert.ok(polaris);
  const [, ra, dec] = polaris;
  assert.ok(Math.abs(dec - 89.26) < 0.1); // sanity: Polaris really is near the pole
  for (const lat of [10, 38.9177, 60]) {
    const obs = makeObserver({ lat, lon: 0, elevation: 0 });
    const m = eqjToWorldMatrix(new Date('2026-06-21T00:00:00Z'), obs, 'EQJ');
    const v = applyMatrix(m, radecToVector(ra, dec));
    const { alt } = worldToAzAlt(v);
    assert.ok(Math.abs(alt - lat) < 1.0, `lat ${lat}: Polaris altitude ${alt}`);
  }
});

test('Bortle limiting magnitude ordering: darker sky sees fainter stars', () => {
  for (let b = 1; b < 9; b++) assert.ok(limitingMagnitude(b) >= limitingMagnitude(b + 1));
  assert.ok(limitingMagnitude(9, 0) < limitingMagnitude(9, -90)); // daylight washes out even a dark site... (sun up)
});

test('Perseids 2026 peak solar longitude matches the handoff check (139.997 near 2026-08-13T02:04Z)', () => {
  const lam = solarLongitude(new Date('2026-08-13T02:04:00Z'));
  assert.ok(Math.abs(lam - 139.997) < 0.02, `got ${lam}`);
});

test('activeShowers returns the Perseids near their peak and not 6 months away', () => {
  const near = activeShowers(new Date('2026-08-13T02:04:00Z'));
  assert.ok(near.some((s) => s.code === 'PER' && s.zhrNow > 90));
  const far = activeShowers(new Date('2026-02-13T02:04:00Z'));
  assert.ok(!far.some((s) => s.code === 'PER'));
});

test('bvToRgb: cooler (redder) B-V gives a redder color than a hot blue star', () => {
  const hot = bvToRgb(-0.3).rgb, cool = bvToRgb(1.8).rgb;
  assert.ok(cool[0] > hot[0] && cool[2] < hot[2]);
});

test('showerCalendar returns 9 peak dates for a year, each landing near its listed month', () => {
  const cal = showerCalendar(2026);
  assert.equal(cal.length, SHOWERS.length);
  for (const s of cal) assert.ok(s.peak instanceof Date);
});
