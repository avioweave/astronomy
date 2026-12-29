// Satellite passes via satellite.js SGP4 (no wasm: pure JS propagation, sun position and shadow test only).
// Positions come out in ECI; this module gets you to topocentric az/alt/range/magnitude for src/sky.js.
import { twoline2satrec, propagate, gstime, eciToEcf, ecfToLookAngles, sunPos, shadowFraction, jday } from 'satellite.js';
import { DEG } from './astro.js';

/** Build a satrec from a TLE entry ({ name, l1, l2 }). */
export function makeSatrec(entry) { return twoline2satrec(entry.l1, entry.l2); }

/**
 * Topocentric az/alt/range (km) and a rough visual magnitude estimate for a satellite at a given Date, seen from
 * observer { lat, lon, elevation } (degrees/meters). Returns null when it cannot be propagated or is below -5 deg.
 */
export function satelliteAzAlt(satrec, date, observer) {
  const pv = propagate(satrec, date);
  if (!pv?.position) return null;
  const gmst = gstime(date);
  const ecf = eciToEcf(pv.position, gmst);
  const look = ecfToLookAngles(
    { latitude: observer.lat * DEG, longitude: observer.lon * DEG, height: (observer.elevation || 0) / 1000 },
    ecf,
  );
  const az = look.azimuth / DEG, alt = look.elevation / DEG, rangeKm = look.rangeSat;
  if (alt < -5) return { az, alt, rangeKm, lit: false, mag: null };
  // crude shadow test + standard-magnitude model (intrinsic brightness assumed ~ISS-ish unless noted)
  const jd = jday(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds() + date.getUTCMilliseconds() / 1000);
  const { rsun } = sunPos(jd);
  const lit = isSunlit(pv.position, rsun);
  const stdMag = 2.0; // standard magnitude at 1000 km, full phase (reasonable default for a bright satellite)
  const mag = lit ? stdMag - 5 * Math.log10(1000 / Math.max(200, rangeKm)) : null;
  return { az, alt, rangeKm, lit, mag };
}

function isSunlit(posKm, sunAuVec) { return shadowFraction(sunAuVec, posKm) < 0.95; }

/** Build { name, az, alt, mag } entries for every TLE at `date`, ready for sky.setSatellites(). */
export function allSatellitePositions(tleList, date, observer) {
  return tleList.map((entry) => {
    const r = satelliteAzAlt(makeSatrec(entry), date, observer);
    return r ? { name: entry.name, ...r } : { name: entry.name, az: 0, alt: -90, mag: null };
  });
}

/** Scan forward in small steps to find the next visible pass (alt > minAlt, lit, sun well below horizon). */
export function nextPass(entry, fromDate, observer, { minAlt = 10, stepSeconds = 30, horizonMinutes = 24 * 60 } = {}) {
  const satrec = makeSatrec(entry);
  const steps = Math.floor((horizonMinutes * 60) / stepSeconds);
  let was = false;
  for (let i = 0; i < steps; i++) {
    const t = new Date(fromDate.getTime() + i * stepSeconds * 1000);
    const r = satelliteAzAlt(satrec, t, observer);
    const visible = r && r.alt >= minAlt && r.lit;
    if (visible && !was) return { start: t, az: r.az, alt: r.alt, mag: r.mag };
    was = visible;
  }
  return null;
}
