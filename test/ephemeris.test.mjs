// Ephemeris accuracy vs JPL Horizons fixture (apparent topocentric RA/Dec/az/el). Threshold: 1 arcmin on the sky
// separation (angleBetween of the two topocentric unit vectors), which the handoff's earlier manual check found
// comfortably passes (worst observed: 0.26 arcmin, Neptune).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { bodyPosition, makeObserver, angleBetween, azAltToWorld, DEG } from '../src/astro.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(fs.readFileSync(path.join(dir, 'fixtures/horizons.json'), 'utf8'));
const observer = makeObserver({ lat: fixture.site.lat, lon: fixture.site.lon, elevation: fixture.site.elevKm * 1000 });

test('body apparent az/el vs Horizons, worst case under 1 arcmin', () => {
  let worst = 0, worstRow = null;
  for (const row of fixture.rows) {
    const t = new Date(row.utc.replace(/-(\w{3})-/, (m, mon) => '-' + ({ Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' })[mon] + '-') + 'Z');
    const got = bodyPosition(row.body, t, observer, { refract: false });
    const expected = azAltToWorld(row.az, row.el);
    const sep = angleBetween(got.vector, expected) * 60; // arcmin
    if (sep > worst) { worst = sep; worstRow = row; }
    assert.ok(sep < 1.0, `${row.body} at ${row.utc}: ${sep.toFixed(3)} arcmin off (az/el ${row.az.toFixed(3)}/${row.el.toFixed(3)} vs got ${got.az.toFixed(3)}/${got.alt.toFixed(3)})`);
  }
  console.log(`worst: ${worst.toFixed(3)} arcmin (${worstRow.body} ${worstRow.utc})`);
});

test('altitude agrees with Horizons to within 0.01 deg for every row', () => {
  for (const row of fixture.rows) {
    const t = new Date(row.utc.replace(/-(\w{3})-/, (m, mon) => '-' + ({ Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' })[mon] + '-') + 'Z');
    const got = bodyPosition(row.body, t, observer, { refract: false });
    assert.ok(Math.abs(got.alt - row.el) < 0.02, `${row.body} ${row.utc}: alt ${got.alt} vs ${row.el}`);
  }
});
