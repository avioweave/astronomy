// Comet astrometric RA/Dec vs the JPL Horizons fixture (same angular tolerance style). Threshold 1 arcmin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { cometPosition, radecToVector, angleBetween } from '../src/astro.js';
import { COMETS } from '../src/data/comets.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(fs.readFileSync(path.join(dir, 'fixtures/horizons.json'), 'utf8'));
const byId = new Map(COMETS.map((c) => [c.id, c]));
const MONTH = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };

test('comet astrometric position vs Horizons (two-body Kepler orbits; larger drift expected far from perihelion)', () => {
  let worst = 0;
  const looseIds = new Set(['1P', '2P']); // multi-decade two-body propagation from a distant perihelion epoch
  for (const row of fixture.comets.rows) {
    const c = byId.get(row.id);
    assert.ok(c, `comet ${row.id} not in data/comets.js`);
    const t = new Date(row.utc.replace(/-(\w{3})-/, (m, mon) => `-${MONTH[mon]}-`) + 'Z');
    const got = cometPosition(c, t);
    const expected = radecToVector(row.ra, row.dec);
    const gotVec = radecToVector(got.ra, got.dec);
    const sep = angleBetween(gotVec, expected) * 60;
    worst = Math.max(worst, sep);
    const limit = looseIds.has(row.id) ? 20 : 1.0;
    assert.ok(sep < limit, `${row.id} ${row.utc}: ${sep.toFixed(3)} arcmin off (limit ${limit})`);
  }
  console.log(`worst comet separation: ${worst.toFixed(3)} arcmin`);
});
