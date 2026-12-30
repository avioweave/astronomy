<a href="https://avioweave.github.io/"><img src="https://avioweave.github.io/brand/avioweave-icon-rounded.svg" width="32" alt="AvioWeave"></a>

# AvioWeave Astronomy

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


An accurate night sky for three.js: stars placed for any time and place, the Sun, a phase-correct Moon, the
planets, comets, the Milky Way, constellation lines and labels, eclipses, aurora, meteor showers and satellite
passes, plus simple telescope (Dobsonian, GEM refractor, SCT fork) and observatory (roll-off-roof shed, dome, park)
models. Positions come from [Astronomy Engine](https://github.com/cosinekitty/astronomy) (MIT) and
[satellite.js](https://github.com/shashwatak/satellite.js) (MIT); star/constellation/comet/satellite data is public
domain or BSD-3 (see [docs/SOURCES.md](docs/SOURCES.md)). No photo textures: the Milky Way and every planet's
surface, including Earth's, are drawn in code from public-domain outline data (Natural Earth) rather than photos.

AvioWeave Astronomy. Part of the AvioWeave family of browser-based flight simulator projects. AvioWeave is a
collection of open-source libraries that connects physical flight simulator hardware to web browsers, enabling
cross-platform cockpit integration without manufacturer-specific desktop software. This library is not wired into
[AvioWeave Sim](https://github.com/avioweave/sim) yet; see [docs/SIM-WIRING.md](docs/SIM-WIRING.md) for the plan.

**See the family together:** [AvioWeave Sim](https://github.com/avioweave/sim) is a browser sim where you drive
and fly a real county (Warren County, Virginia). Live demo: https://avioweave.github.io/sim/
All AvioWeave libraries: https://github.com/avioweave (site: https://avioweave.github.io/)

**Live demo:** https://avioweave.github.io/astronomy/ (any browser with WebGL 2): scrub time and speed, pick a
place and sky darkness (Bortle class), toggle constellations/asterisms/satellites, and jump to real events (the
2024 and 2026 total solar eclipses, the 2025-03-14 total lunar eclipse, the 2026 Perseids peak, a May 2024 Kp 9
aurora, an ISS pass, a telescope view).

## What's in it

- **Stars**: all 9,096 Yale Bright Star Catalogue stars, real B-V colors, proper names for 156, Bayer/Flamsteed
  designations, limiting magnitude from sky darkness (Bortle class), twilight and moonlight.
- **Sun and Moon**: true angular size, phase, libration-free orientation from IAU body axes, lunar eclipse
  Earth-shadow geometry, solar eclipse obscuration and sky darkening.
- **Planets**: all 7 (Mercury through Neptune), phase-lit discs sized to their real angular radius when resolvable,
  point sources otherwise, Saturn's rings.
- **Comets**: 12, propagated from JPL/MPC osculating elements with two-body Kepler mechanics (elliptic, parabolic
  and hyperbolic), checked against Horizons astrometry to well under an arcminute near their current epoch.
- **The Milky Way**: a 2048x1024 baked texture (galactic coordinates) with the bulge, star clouds, the Great Rift
  and other dust lanes, the Coalsack, the Magellanic Clouds and Andromeda — drawn from real feature positions and
  seeded noise, no photo.
- **Constellations**: 89 IAU constellations (lines snapped to real stars, worst snap 0.003 deg; label positions;
  IAU boundaries) and 13 familiar asterisms (Big Dipper, Summer Triangle, Orion's Belt, ...).
- **Events**: upcoming solar/lunar eclipses (checked against NASA's eclipse catalogs), meteor showers (9 annual
  showers, real radiant/rate math from solar longitude), aurora (Kp-driven oval toward the geomagnetic pole),
  satellite passes (SGP4 via satellite.js, 162 TLEs: stations + bright visual objects).
- **Models**: a Dobsonian reflector, a GEM refractor (polar axis tilted to observing latitude), an SCT on a fork
  mount (eyepiece position, true field of view, limiting magnitude, off/sidereal/target/goto tracking); a roll-off
  roof shed, a small dome observatory (rotating, opening slit) and a park group of public telescopes.

## Use

```js
import { createSky, loadSkyTextures, KFRR } from '@avioweave/astronomy';
import * as THREE from 'three';

const sky = createSky({ radius: 5000, bortle: 4 });
scene.add(sky.group);
await loadSkyTextures(sky, THREE, { moonUrl: 'textures/moon-1k.jpg' });

sky.setObserver(KFRR); // or any { lat, lon, elevation }
function frame(dt) {
  sky.group.position.copy(camera.position); // the dome follows the camera
  sky.setTime(new Date());
  sky.update();
  sky.maybeSpawnMeteor(dt);
  sky.fadeMeteors();
}
```

`./astro` is importable on its own with no three.js/DOM dependency (pure ephemeris math, node-friendly):

```js
import { bodyPosition, nextEclipses, KFRR, makeObserver } from '@avioweave/astronomy/astro';
```

## Tests

`npm test` runs 22 node tests: ephemeris vs a JPL Horizons fixture (worst case 0.26 arcmin), eclipses vs NASA's
eclipse catalogs, comets vs Horizons astrometry, meteor shower solar-longitude peaks, SGP4 satellite passes,
Polaris altitude vs latitude, constellation data integrity, Bortle limiting magnitude, and telescope/observatory
model geometry (finite coordinates, correct polar-axis tilt, working roof/dome articulation).

`npm run test:browser` (needs Playwright; see `test/browser-demo.mjs`) drives the live demo headless: time/place/
event presets all render with real pixels on screen and zero console errors.

## Regenerating the data

`scripts/build-catalog.mjs`, `scripts/fetch-comets.mjs` + `scripts/build-snapshots.mjs`, `scripts/build-earth.mjs`
and `scripts/build-milkyway.mjs` rebuild `src/data/*.js` and the baked textures from their original public sources
(URLs are in each script's header). TLEs go stale within days; re-run `build-snapshots.mjs` for a fresh pass list.

## License

Code: MIT, see [LICENSE](LICENSE). Data: public domain or BSD-3-Clause per source, see
[docs/SOURCES.md](docs/SOURCES.md) and `LICENSES/`. The AvioWeave name, icon and any social preview image are
(c) Lewis Moten, see [TRADEMARKS.md](TRADEMARKS.md).
