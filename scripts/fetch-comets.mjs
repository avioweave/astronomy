// Fetch osculating orbital elements for a few well-known comets from the JPL Small-Body Database API.
//   node scripts/fetch-comets.mjs > src/data/comets.json
// Elements (MPC/JPL orbit solutions) are public scientific data. Each entry keeps its epoch and solution date so the
// propagation error can be judged: a two-body Kepler orbit drifts away from a comet's real path over the years
// (planet perturbations, outgassing), so positions are best within a few years of the epoch.
const COMETS = ['1P', '2P', '12P', '13P', '67P', '109P', '55P', '21P', 'C/2023 A3', 'C/2020 F3', 'C/1995 O1', 'C/2025 A6'];
const out = { source: 'JPL Small-Body Database API https://ssd-api.jpl.nasa.gov/sbdb.api', fetched: new Date().toISOString().slice(0, 10), comets: [] };
for (const s of COMETS) {
  const r = await fetch('https://ssd-api.jpl.nasa.gov/sbdb.api?full-prec=1&phys-par=1&sstr=' + encodeURIComponent(s));
  const j = await r.json();
  if (!j.orbit) { console.error('no orbit for', s, JSON.stringify(j).slice(0, 200)); continue; }
  const el = Object.fromEntries(j.orbit.elements.map((e) => [e.name, +e.value]));
  const phys = Object.fromEntries((j.phys_par || []).map((p) => [p.name, +p.value]));
  out.comets.push({
    id: s, name: j.object.fullname, epochJD: +j.orbit.epoch, tpJD: +el.tp, q: el.q, e: el.e, i: el.i, node: el.om, peri: el.w,
    M1: Number.isFinite(phys.M1) ? phys.M1 : null, K1: Number.isFinite(phys.K1) ? phys.K1 : null,
    solution: j.orbit.soln_date || null, frame: 'ecliptic J2000 (heliocentric)',
  });
  await new Promise((res) => setTimeout(res, 300));
}
console.log(JSON.stringify(out, null, 1));
