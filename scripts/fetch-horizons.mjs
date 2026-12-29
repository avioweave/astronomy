// Fetch reference positions from JPL Horizons for the ephemeris tests.
//   node scripts/fetch-horizons.mjs > test/fixtures/horizons.json
// Topocentric apparent RA/Dec (of date), airless azimuth/elevation and illuminated fraction for the Sun, Moon and
// planets as seen from the demo site (Front Royal, Virginia, KFRR area) at a few instants. Horizons output is a
// public US Government (NASA/JPL) service; the numbers are facts used only as test references.
const SITE = { lat: 38.9177, lon: -78.2535, elevKm: 0.216 };
const BODIES = { sun: '10', moon: '301', mercury: '199', venus: '299', mars: '499', jupiter: '599', saturn: '699', uranus: '799', neptune: '899' };
const TIMES = ['2024-04-08 18:00', '2025-01-01 00:00', '2025-03-14 06:58', '2026-08-12 18:00', '2026-12-29 03:00'];

const q = (s) => `'${s}'`;
const out = { source: 'JPL Horizons API https://ssd.jpl.nasa.gov/api/horizons.api', fetched: new Date().toISOString(), site: SITE, settings: 'QUANTITIES=2,4,10 ANG_FORMAT=DEG APPARENT=AIRLESS TIME_TYPE=UT', rows: [] };
for (const [name, id] of Object.entries(BODIES)) {
  const params = new URLSearchParams({
    format: 'json', COMMAND: q(id), OBJ_DATA: 'NO', MAKE_EPHEM: 'YES', EPHEM_TYPE: 'OBSERVER', CENTER: q('coord@399'),
    COORD_TYPE: 'GEODETIC', SITE_COORD: q(`${SITE.lon},${SITE.lat},${SITE.elevKm}`), TLIST_TYPE: 'CAL', TIME_TYPE: 'UT',
    QUANTITIES: q('2,4,10'), ANG_FORMAT: 'DEG', APPARENT: 'AIRLESS', CSV_FORMAT: 'YES', EXTRA_PREC: 'YES',
  });
  params.set('TLIST', TIMES.map(q).join(' '));
  const res = await fetch('https://ssd.jpl.nasa.gov/api/horizons.api?' + params);
  const j = await res.json();
  const text = j.result;
  const body = text.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n');
  for (const line of body) {
    const c = line.split(',').map((s) => s.trim());
    // date, solar-presence, lunar-presence, RA, DEC, AZ, EL, illu%
    out.rows.push({ body: name, utc: c[0], ra: +c[3], dec: +c[4], az: +c[5], el: +c[6], illum: +c[7] });
  }
  await new Promise((r) => setTimeout(r, 400));
}
// comets: geocentric astrometric RA/Dec (J2000), quantity 1
out.comets = { settings: 'CENTER=500@399 QUANTITIES=1 ANG_FORMAT=DEG TIME_TYPE=UT', rows: [] };
const COMET_TIMES = ['2024-04-21 00:00', '2024-10-12 00:00', '2026-12-29 00:00'];
for (const id of ['12P', 'C/2023 A3', '1P', '2P']) {
  const params = new URLSearchParams({
    format: 'json', COMMAND: q(`DES=${id};CAP;NOFRAG`), OBJ_DATA: 'NO', MAKE_EPHEM: 'YES', EPHEM_TYPE: 'OBSERVER', CENTER: q('500@399'),
    TLIST_TYPE: 'CAL', TIME_TYPE: 'UT', QUANTITIES: q('1'), ANG_FORMAT: 'DEG', CSV_FORMAT: 'YES', EXTRA_PREC: 'YES',
  });
  params.set('TLIST', COMET_TIMES.map(q).join(' '));
  const j = await (await fetch('https://ssd.jpl.nasa.gov/api/horizons.api?' + params)).json();
  for (const line of j.result.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n')) {
    const c = line.split(',').map((s) => s.trim());
    out.comets.rows.push({ id, utc: c[0], ra: +c[3], dec: +c[4] });
  }
  await new Promise((r) => setTimeout(r, 400));
}
console.log(JSON.stringify(out, null, 1));
