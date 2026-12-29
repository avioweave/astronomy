// Pure astronomy: positions, phases, rise/set, eclipses, comets, shower activity. No three.js, runs in node.
// Positions come from Astronomy Engine (Don Cross, MIT; VSOP87 / ELP-based, about 1 arcminute), checked against JPL
// Horizons in test/ephemeris.test.mjs.
//
// World frame used everywhere in this library (matches three.js with north = -Z):
//   x = east, y = up (zenith), z = south. Azimuth is measured from north through east, altitude above the horizon.
import * as A from 'astronomy-engine';

export { A as Astronomy };
export const DEG = Math.PI / 180;
export const AU_KM = 149597870.7;
export const RADII_KM = { sun: 695700, moon: 1737.4, mercury: 2439.7, venus: 6051.8, earth: 6371.0, mars: 3389.5, jupiter: 69911, saturn: 58232, uranus: 25362, neptune: 24622 };
export const PLANETS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
export const BODY = { sun: A.Body.Sun, moon: A.Body.Moon, mercury: A.Body.Mercury, venus: A.Body.Venus, earth: A.Body.Earth, mars: A.Body.Mars, jupiter: A.Body.Jupiter, saturn: A.Body.Saturn, uranus: A.Body.Uranus, neptune: A.Body.Neptune };

/** Front Royal-Warren County Airport (KFRR), Virginia: the demo's default place. */
export const KFRR = { lat: 38.9177, lon: -78.2535, elevation: 216, name: 'Front Royal, Virginia (KFRR)' };

export function makeObserver({ lat, lon, elevation = 0 } = KFRR) { return new A.Observer(lat, lon, elevation); }

const asTime = (t) => (t instanceof A.AstroTime ? t : A.MakeTime(t instanceof Date ? t : new Date(t)));

/** Unit vector in the world frame from azimuth / altitude (degrees). */
export function azAltToWorld(az, alt, out = [0, 0, 0]) {
  const ca = Math.cos(alt * DEG);
  out[0] = ca * Math.sin(az * DEG); out[1] = Math.sin(alt * DEG); out[2] = -ca * Math.cos(az * DEG);
  return out;
}
export function worldToAzAlt([x, y, z]) {
  const r = Math.hypot(x, y, z) || 1;
  let az = Math.atan2(x, -z) / DEG; if (az < 0) az += 360;
  return { az, alt: Math.asin(Math.max(-1, Math.min(1, y / r))) / DEG };
}
/** Astronomy Engine HOR vector (x north, y west, z zenith) -> world. */
const horToWorld = (v) => [-v.y, v.z, -v.x];

/**
 * 3x3 matrix (row-major array of 9) taking a J2000 equatorial (EQJ) unit vector to the world frame at this time and
 * place. Includes precession and nutation; no refraction (apply refraction by altitude afterward).
 */
export function eqjToWorldMatrix(time, observer, frame = 'EQJ') {
  const t = asTime(time);
  const rot = frame === 'EQD' ? A.Rotation_EQD_HOR(t, observer) : frame === 'ECL' ? A.CombineRotation(A.Rotation_ECL_EQJ(), A.Rotation_EQJ_HOR(t, observer)) : frame === 'GAL' ? A.CombineRotation(A.Rotation_GAL_EQJ(), A.Rotation_EQJ_HOR(t, observer)) : A.Rotation_EQJ_HOR(t, observer);
  const cols = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(([x, y, z]) => horToWorld(A.RotateVector(rot, new A.Vector(x, y, z, t))));
  return [cols[0][0], cols[1][0], cols[2][0], cols[0][1], cols[1][1], cols[2][1], cols[0][2], cols[1][2], cols[2][2]];
}
export const applyMatrix = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
export const transpose = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];

export const radecToVector = (raDeg, decDeg) => [Math.cos(decDeg * DEG) * Math.cos(raDeg * DEG), Math.cos(decDeg * DEG) * Math.sin(raDeg * DEG), Math.sin(decDeg * DEG)];
export function vectorToRadec([x, y, z]) {
  const r = Math.hypot(x, y, z) || 1;
  let ra = Math.atan2(y, x) / DEG; if (ra < 0) ra += 360;
  return { ra, dec: Math.asin(z / r) / DEG };
}

/** Atmospheric refraction (degrees to add) for a geometric altitude, Saemundsson's formula (as Astronomy Engine). */
export function refraction(altDeg) {
  const h = Math.max(-1, Math.min(90, altDeg));
  if (altDeg > 89.9) return 0;
  return (1.02 / Math.tan((h + 10.3 / (h + 5.11)) * DEG)) / 60;
}

/**
 * Apparent position of the Sun, Moon or a planet: topocentric, of date, with aberration and (optionally) refraction.
 * Returns ra (deg), dec (deg), az, alt (deg), distance (au and km), angular radius (deg) and the world unit vector.
 */
export function bodyPosition(name, time, observer, { refract = true } = {}) {
  const t = asTime(time);
  const eq = A.Equator(BODY[name], t, observer, true, true);
  const hor = A.Horizon(t, observer, eq.ra, eq.dec, refract ? 'normal' : undefined);
  const km = eq.dist * AU_KM;
  return { name, ra: eq.ra * 15, dec: eq.dec, az: hor.azimuth, alt: hor.altitude, au: eq.dist, km, radius: Math.asin(Math.min(1, RADII_KM[name] / km)) / DEG, vector: azAltToWorld(hor.azimuth, hor.altitude) };
}

/** Magnitude, phase angle and illuminated fraction (0..1) of a body. */
export function illumination(name, time) {
  const il = A.Illumination(BODY[name], asTime(time));
  return { mag: il.mag, phaseAngle: il.phase_angle, fraction: il.phase_fraction, ringTilt: il.ring_tilt ?? 0 };
}

const PHASES = ['New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
/** Moon phase: ecliptic elongation from the Sun (0 new, 90 first quarter, 180 full), name and lit fraction. */
export function moonPhase(time) {
  const t = asTime(time);
  const angle = A.MoonPhase(t);
  const il = A.Illumination(A.Body.Moon, t);
  return { angle, name: PHASES[Math.floor(((angle + 22.5) % 360) / 45)], fraction: il.phase_fraction, waxing: angle < 180 };
}

/** Next rise / set / culmination of a body (Date or null). */
export function riseSet(name, time, observer) {
  const t = asTime(time);
  const r = A.SearchRiseSet(BODY[name], observer, +1, t, 1.5);
  const s = A.SearchRiseSet(BODY[name], observer, -1, t, 1.5);
  const c = A.SearchHourAngle(BODY[name], observer, 0, t, +1);
  return { rise: r?.date ?? null, set: s?.date ?? null, transit: c?.time?.date ?? null, transitAlt: c?.hor?.altitude ?? null };
}

/** Next time the Sun crosses an altitude (degrees, e.g. -18 for astronomical twilight) going down (-1) or up (+1). */
export function sunAltitudeCrossing(time, observer, altitude, direction = -1, days = 1.5) {
  return A.SearchAltitude(A.Body.Sun, observer, direction, asTime(time), days, altitude)?.date ?? null;
}

/** Orientation of a body's body-fixed axes in J2000 equatorial coordinates (IAU WGCCRE model via Astronomy Engine). */
export function bodyAxes(name, time) {
  const ax = A.RotationAxis(BODY[name], asTime(time));
  const p = [ax.north.x, ax.north.y, ax.north.z];
  // node of the equator on the J2000 equator: Q = z x p
  let q = [-p[1], p[0], 0];
  const qn = Math.hypot(q[0], q[1]) || 1; q = [q[0] / qn, q[1] / qn, 0];
  const pq = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const w = ax.spin * DEG;
  const x = [0, 1, 2].map((i) => q[i] * Math.cos(w) + pq[i] * Math.sin(w)); // prime meridian
  const y = [p[1] * x[2] - p[2] * x[1], p[2] * x[0] - p[0] * x[2], p[0] * x[1] - p[1] * x[0]]; // 90 deg east
  return { north: p, prime: x, east: y, spin: ax.spin };
}

/**
 * Earth's shadow at the Moon, for lunar eclipse shading: the Moon's geocentric offset from the shadow axis (km, EQJ),
 * the axis (unit, EQJ) and the umbra and penumbra radii at the Moon's distance (km, with the usual 2% atmosphere
 * enlargement). Distance of the Moon's center from the axis in Moon radii tells the eclipse stage.
 */
export function earthShadow(time) {
  const t = asTime(time);
  const s = A.GeoVector(A.Body.Sun, t, true), m = A.GeoMoon(t);
  const sv = [s.x, s.y, s.z].map((v) => v * AU_KM), mv = [m.x, m.y, m.z].map((v) => v * AU_KM);
  const ds = Math.hypot(...sv), axis = sv.map((v) => -v / ds);
  const along = mv[0] * axis[0] + mv[1] * axis[1] + mv[2] * axis[2];
  const off = mv.map((v, i) => v - along * axis[i]);
  const Re = 6378.137 * 1.02, Rs = RADII_KM.sun;
  const umbra = Re - (Rs - Re) * along / ds, penumbra = Re + (Rs + Re) * along / ds;
  const miss = Math.hypot(...off);
  return { axis, offset: off, along, umbra, penumbra, miss, moonRadii: miss / RADII_KM.moon };
}

/** Fraction of the Sun's disk area hidden by the Moon, from apparent angular radii and center separation (deg). */
export function obscuration(sunRadius, moonRadius, separation) {
  const R = sunRadius, r = moonRadius, d = separation;
  if (d >= R + r) return 0;
  if (d <= Math.abs(R - r)) return r >= R ? 1 : (r * r) / (R * R);
  const a = Math.acos((d * d + R * R - r * r) / (2 * d * R)), b = Math.acos((d * d + r * r - R * R) / (2 * d * r));
  const area = R * R * a + r * r * b - 0.5 * Math.sqrt(Math.max(0, (-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R)));
  return area / (Math.PI * R * R);
}

export function angleBetween(a, b) {
  const d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b));
  return Math.acos(Math.max(-1, Math.min(1, d))) / DEG;
}

/** Upcoming eclipses: global solar (with the point of greatest eclipse), lunar, and this place's local solar eclipse. */
export function nextEclipses(time, observer, count = 3) {
  const t = asTime(time);
  const solar = [], lunar = [];
  let s = A.SearchGlobalSolarEclipse(t);
  for (let i = 0; i < count; i++) { solar.push({ kind: s.kind, peak: s.peak.date, lat: s.latitude, lon: s.longitude, obscuration: s.obscuration }); s = A.NextGlobalSolarEclipse(s.peak); }
  let l = A.SearchLunarEclipse(t);
  for (let i = 0; i < count; i++) { lunar.push({ kind: l.kind, peak: l.peak.date, obscuration: l.obscuration, totalMinutes: l.sd_total * 2, partialMinutes: l.sd_partial * 2 }); l = A.NextLunarEclipse(l.peak); }
  let local = null;
  if (observer) {
    const e = A.SearchLocalSolarEclipse(t, observer);
    local = { kind: e.kind, obscuration: e.obscuration, peak: e.peak.time.date, peakAlt: e.peak.altitude, begin: e.partial_begin.time.date, end: e.partial_end.time.date, totalBegin: e.total_begin?.time.date ?? null, totalEnd: e.total_end?.time.date ?? null };
  }
  return { solar, lunar, local };
}

// ---- comets: two-body Kepler orbits from JPL/MPC elements ----
const GAUSS_K = 0.01720209895;
const OBLIQ_J2000 = 23.4392911 * DEG;

/** Heliocentric position of a comet (au, J2000 equatorial) at a Julian date (TT), from its osculating elements. */
export function cometHelio(c, jdTT) {
  const dt = jdTT - c.tpJD;
  let xv, yv;
  if (Math.abs(c.e - 1) < 1e-6) {
    const W = 3 * GAUSS_K / Math.sqrt(2 * c.q ** 3) * dt; // Barker's equation
    const Y = Math.cbrt(W + Math.sqrt(W * W + 1));
    const s = Y - 1 / Y; // tan(nu/2)
    xv = c.q * (1 - s * s); yv = 2 * c.q * s;
  } else if (c.e < 1) {
    const a = c.q / (1 - c.e), n = GAUSS_K / Math.sqrt(a ** 3);
    let M = (n * dt) % (2 * Math.PI);
    let E = c.e > 0.8 ? Math.PI * Math.sign(M || 1) : M;
    for (let i = 0; i < 60; i++) { const d = (E - c.e * Math.sin(E) - M) / (1 - c.e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-13) break; }
    xv = a * (Math.cos(E) - c.e); yv = a * Math.sqrt(1 - c.e * c.e) * Math.sin(E);
  } else {
    const a = c.q / (c.e - 1), n = GAUSS_K / Math.sqrt(a ** 3);
    const M = n * dt;
    let H = Math.asinh(M / c.e);
    for (let i = 0; i < 80; i++) { const d = (c.e * Math.sinh(H) - H - M) / (c.e * Math.cosh(H) - 1); H -= d; if (Math.abs(d) < 1e-13) break; }
    xv = a * (c.e - Math.cosh(H)); yv = a * Math.sqrt(c.e * c.e - 1) * Math.sinh(H);
  }
  const O = c.node * DEG, i = c.i * DEG, w = c.peri * DEG;
  const cO = Math.cos(O), sO = Math.sin(O), ci = Math.cos(i), si = Math.sin(i), cw = Math.cos(w), sw = Math.sin(w);
  const xe = (cO * cw - sO * sw * ci) * xv + (-cO * sw - sO * cw * ci) * yv;
  const ye = (sO * cw + cO * sw * ci) * xv + (-sO * sw + cO * cw * ci) * yv;
  const ze = (sw * si) * xv + (cw * si) * yv;
  const ce = Math.cos(OBLIQ_J2000), se = Math.sin(OBLIQ_J2000);
  return [xe, ye * ce - ze * se, ye * se + ze * ce];
}

/** Astrometric geocentric position of a comet (J2000), its distances and estimated total magnitude. */
export function cometPosition(c, time) {
  const t = asTime(time);
  const jd = t.tt + 2451545.0;
  const e = A.HelioVector(A.Body.Earth, t);
  const ev = [e.x, e.y, e.z];
  let helio = cometHelio(c, jd), geo, delta;
  for (let k = 0; k < 2; k++) { // light time
    geo = helio.map((v, i) => v - ev[i]); delta = Math.hypot(...geo);
    helio = cometHelio(c, jd - delta * 0.0057755183);
  }
  geo = helio.map((v, i) => v - ev[i]); delta = Math.hypot(...geo);
  const r = Math.hypot(...helio);
  const mag = c.M1 != null ? c.M1 + 5 * Math.log10(delta) + (c.K1 ?? 10) * Math.log10(r) : null;
  return { helio, geo, r, delta, mag, ...vectorToRadec(geo) };
}

// ---- meteor showers (IAU Meteor Data Center / IMO working list values) ----
// lambda = solar longitude of peak (J2000), ra / dec = radiant at peak (deg), v = km/s, zhr, r = population index,
// b = activity slope (ZHR falls by 10^(-b |dLambda|)), drift = radiant drift deg per degree of solar longitude.
export const SHOWERS = [
  { code: 'QUA', name: 'Quadrantids', lambda: 283.15, ra: 230.1, dec: 48.5, v: 41, zhr: 110, r: 2.1, b: 2.0, start: 'Dec 28', end: 'Jan 12', drift: [0.8, -0.2] },
  { code: 'LYR', name: 'Lyrids', lambda: 32.32, ra: 271.4, dec: 33.6, v: 49, zhr: 18, r: 2.1, b: 0.35, start: 'Apr 14', end: 'Apr 30', drift: [1.1, 0.0] },
  { code: 'ETA', name: 'Eta Aquariids', lambda: 45.5, ra: 338.0, dec: -1.0, v: 66, zhr: 50, r: 2.4, b: 0.08, start: 'Apr 19', end: 'May 28', drift: [0.9, 0.4] },
  { code: 'SDA', name: 'Southern Delta Aquariids', lambda: 127.0, ra: 340.0, dec: -16.0, v: 41, zhr: 25, r: 2.5, b: 0.18, start: 'Jul 12', end: 'Aug 23', drift: [0.8, 0.2] },
  { code: 'PER', name: 'Perseids', lambda: 140.0, ra: 48.0, dec: 58.0, v: 59, zhr: 100, r: 2.2, b: 0.2, start: 'Jul 17', end: 'Aug 24', drift: [1.35, 0.12] },
  { code: 'ORI', name: 'Orionids', lambda: 208.0, ra: 95.0, dec: 16.0, v: 66, zhr: 20, r: 2.5, b: 0.12, start: 'Oct 2', end: 'Nov 7', drift: [0.7, 0.1] },
  { code: 'LEO', name: 'Leonids', lambda: 235.27, ra: 152.0, dec: 22.0, v: 71, zhr: 15, r: 2.5, b: 0.4, start: 'Nov 6', end: 'Nov 30', drift: [0.7, -0.4] },
  { code: 'GEM', name: 'Geminids', lambda: 262.2, ra: 112.0, dec: 33.0, v: 35, zhr: 150, r: 2.6, b: 0.4, start: 'Dec 4', end: 'Dec 20', drift: [1.0, -0.15] },
  { code: 'URS', name: 'Ursids', lambda: 270.7, ra: 217.0, dec: 76.0, v: 33, zhr: 10, r: 3.0, b: 0.6, start: 'Dec 17', end: 'Dec 26', drift: [0.0, 0.0] },
];
export const SPORADIC_RATE = 6; // sporadic meteors per hour for a perfect sky, radiant at zenith (average)

/** Sun's geocentric ecliptic longitude, J2000 mean ecliptic (the solar longitude used for shower peaks). */
export function solarLongitude(time) {
  const t = asTime(time);
  const s = A.GeoVector(A.Body.Sun, t, true);
  const v = A.RotateVector(A.Rotation_EQJ_ECL(), s);
  let lon = Math.atan2(v.y, v.x) / DEG; if (lon < 0) lon += 360;
  return lon;
}

/** Active showers at a time: current ZHR and radiant (J2000, drift applied). */
export function activeShowers(time) {
  const lam = solarLongitude(time);
  const out = [];
  for (const s of SHOWERS) {
    const d = ((lam - s.lambda + 540) % 360) - 180;
    const zhr = s.zhr * Math.pow(10, -s.b * Math.abs(d));
    if (zhr < 0.5) continue;
    out.push({ ...s, zhrNow: zhr, dLambda: d, raNow: s.ra + s.drift[0] * d, decNow: s.dec + s.drift[1] * d });
  }
  return out;
}

/** Meteors per hour an observer would see: ZHR x sin(radiant altitude) / r^(6.5 - limiting magnitude). */
export function observedRate(zhr, radiantAlt, limitingMag, r) {
  if (radiantAlt <= 0) return 0;
  return zhr * Math.sin(radiantAlt * DEG) / Math.pow(r, 6.5 - Math.min(6.5, limitingMag));
}

/** Peak dates of every listed shower in a year (Sun reaching the peak solar longitude). */
export function showerCalendar(year) {
  return SHOWERS.map((s) => {
    // solar longitude advances ~0.9856 deg/day from about 280 deg at Jan 1
    const guess = new Date(Date.UTC(year, 0, 1) + (((s.lambda - 280.0 + 360) % 360) / 0.9856) * 86400000 - 5 * 86400000);
    const hit = A.SearchSunLongitude(s.lambda + (precessionLonOffset(guess)), A.MakeTime(guess), 15);
    return { ...s, peak: hit ? hit.date : null };
  });
}
// SearchSunLongitude works in the true ecliptic of date; shower longitudes are J2000. Offset by general precession.
function precessionLonOffset(date) { return 1.396971 * ((date.getUTCFullYear() + date.getUTCMonth() / 12) - 2000) / 100; }

// ---- light pollution ----
/** Naked-eye limiting magnitude at the zenith for each Bortle class (1 = darkest). */
export const BORTLE_NELM = [null, 7.8, 7.3, 6.8, 6.3, 5.8, 5.3, 4.8, 4.3, 4.0];
export const BORTLE_NAMES = [null, 'Excellent dark-sky site', 'Typical truly dark site', 'Rural sky', 'Rural/suburban transition', 'Suburban sky', 'Bright suburban sky', 'Suburban/urban transition', 'City sky', 'Inner-city sky'];

/**
 * Naked-eye limiting magnitude for a Bortle class, the Sun's altitude (twilight raises the sky brightness) and the
 * Moon (a bright Moon above the horizon washes out faint stars).
 */
export function limitingMagnitude(bortle, sunAlt = -90, moonAlt = -90, moonFraction = 0) {
  let m = BORTLE_NELM[Math.max(1, Math.min(9, Math.round(bortle)))];
  if (sunAlt > -18) m = Math.min(m, sunAlt >= -0.8 ? -4.0 + Math.max(0, -sunAlt) : 6.5 - 10.5 * Math.pow((sunAlt + 18) / 17.2, 1.4));
  if (moonAlt > 0 && moonFraction > 0.05) m -= 1.6 * Math.pow(moonFraction, 1.5) * Math.min(1, moonAlt / 25 + 0.3) * Math.max(0, (m - 3) / 4.8);
  return m;
}

// ---- aurora ----
/** Geomagnetic north pole (IGRF-14 dipole, epoch 2025). */
export const GEOMAG_POLE = { lat: 80.8, lon: -72.8 };
/** Observer's geomagnetic latitude and the azimuth toward the geomagnetic north pole (degrees). */
export function geomagnetic(lat, lon) {
  const p = GEOMAG_POLE.lat * DEG, l = GEOMAG_POLE.lon * DEG, f = lat * DEG, g = lon * DEG;
  const mlat = Math.asin(Math.sin(f) * Math.sin(p) + Math.cos(f) * Math.cos(p) * Math.cos(g - l)) / DEG;
  const y = Math.sin(l - g) * Math.cos(p), x = Math.cos(f) * Math.sin(p) - Math.sin(f) * Math.cos(p) * Math.cos(l - g);
  let az = Math.atan2(y, x) / DEG; if (az < 0) az += 360;
  return { mlat, poleAz: az };
}
/** Equatorward edge of the auroral oval (geomagnetic latitude, deg) and the band width for a planetary Kp index. */
export function auroralOval(kp) {
  const k = Math.max(0, Math.min(9, kp));
  return { edge: 66.5 - 2.6 * k, width: 4 + 0.8 * k, strength: 0.25 + 0.75 * (k / 9) };
}

// ---- star colors ----
/** Approximate RGB (linear 0..1) of a star from its B-V color index (Ballesteros' temperature, then a blackbody fit). */
export function bvToRgb(bv) {
  const b = Math.max(-0.4, Math.min(2.0, bv));
  const T = 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62));
  // Tanner Helland's fit of blackbody color (sRGB), then to linear
  const t = T / 100;
  let r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  let g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  let bl = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const lin = (c) => { const s = Math.max(0, Math.min(255, c)) / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return { T, rgb: [lin(r), lin(g), lin(bl)] };
}

export const ZODIAC_SIGNS = [
  { name: 'Aries', glyph: '\u2648' }, { name: 'Taurus', glyph: '\u2649' }, { name: 'Gemini', glyph: '\u264A' },
  { name: 'Cancer', glyph: '\u264B' }, { name: 'Leo', glyph: '\u264C' }, { name: 'Virgo', glyph: '\u264D' },
  { name: 'Libra', glyph: '\u264E' }, { name: 'Scorpio', glyph: '\u264F' }, { name: 'Sagittarius', glyph: '\u2650' },
  { name: 'Capricorn', glyph: '\u2651' }, { name: 'Aquarius', glyph: '\u2652' }, { name: 'Pisces', glyph: '\u2653' },
];
