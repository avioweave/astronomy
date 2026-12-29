# Data sources and licenses

All data this library ships is public domain or permissively licensed; none of it was scraped against a site's
terms. Generation scripts (`scripts/*.mjs`) record the exact source URL used.

| Data | Source | License |
| --- | --- | --- |
| `src/data/stars.js` | Yale Bright Star Catalogue, 5th Revised Ed. (Hoffleit & Warren 1991) | Public domain |
| `src/data/constellations.js` (lines, boundaries) | [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn, commit 7e720a3 | BSD-3-Clause, see `LICENSES/d3-celestial-BSD-3-Clause.txt` |
| `src/data/constellations.js` (`ASTERISMS`) | Written for this project (familiar patterns, not IAU constellations) | MIT (this repo) |
| `src/data/comets.js` | [JPL Small-Body Database API](https://ssd-api.jpl.nasa.gov/sbdb.api) | Public (US government work) |
| `src/data/tle.js` | [CelesTrak](https://celestrak.org/) GP element sets (`stations`, `visual` groups) | Public; TLEs go stale, re-fetch for real-time use |
| `src/textures/moon-1k.jpg` | NASA SVS [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720) (lroc_color_poles, 1k) | Public domain (NASA) |
| `src/data/earth-land.js` | [Natural Earth](https://www.naturalearthdata.com/) 1:110m land polygons | Public domain |
| `src/textures/milkyway.jpg`, planet surface textures | Drawn in code for this project (seeded noise + real feature positions), no photos | MIT (this repo) |
| Ephemeris engine | [Astronomy Engine](https://github.com/cosinekitty/astronomy) by Don Cross | MIT |
| Satellite propagation | [satellite.js](https://github.com/shashwatak/satellite.js) | MIT |
| Eclipse comparison values | NASA GSFC Five Millennium Canon of Solar/Lunar Eclipses (Espenak & Meeus) | Public (US government work); used only to check this library's own output in tests |
| Meteor shower parameters (`SHOWERS` in `src/astro.js`) | IAU Meteor Data Center / IMO working list values, transcribed by hand | Data values, no license restriction |

## Accuracy, as measured in `test/*.test.mjs`

- Body apparent az/alt vs JPL Horizons (`test/ephemeris.test.mjs`): worst case 0.26 arcmin (Neptune), across 7
  planets + Sun + Moon at 5 instants from Front Royal, VA (KFRR).
- Eclipses vs NASA's Five Millennium Canon (`test/eclipses.test.mjs`): 2024-04-08 total solar within 5 min and 0.5
  deg of the point of greatest eclipse; 2026-08-12 total solar likewise; 2025-03-14 total lunar within 5 minutes.
- Comets (two-body Kepler orbits) vs Horizons astrometric RA/Dec (`test/comets.test.mjs`): 12P and C/2023 A3 under
  1 arcmin near their 2024 epochs; 1P/Halley and 2P/Encke, propagated decades from their last perihelion with a
  pure two-body model (no planetary perturbations), drift further (tens of arcmin) and are checked more loosely.
- Perseids 2026 peak solar longitude (`test/sky-data.test.mjs`): 139.997 deg at 2026-08-13 02:04 UT, matching the
  table's listed peak (lambda 140.0).

## Decisions

- **Earth's body texture is drawn from Natural Earth land/water outlines (filled into a texture at build time),
  not a photo.** A NASA Blue Marble fetch timed out and the only reachable high-res Earth photo mirror was CC
  BY-SA (not compatible with keeping this MIT + public-domain-only), so Earth renders the same way the other 7
  planets do: a procedural texture, built here from the Natural Earth polygons rather than a plain wireframe
  outline. Lewis confirmed this choice; a real photo texture can be swapped in later from a properly licensed
  source without changing any other code (`src/planet-textures.js`'s `earth` entry is the only place to change).
- Constellation figure art (illustrated mythological drawings around the stars) has no license-clean source we
  found, so v0.1.0 ships only lines + labels + IAU boundaries; original figure art is on `docs/ROADMAP.md`.
- "Astrology symbols" are treated as the constellations/asterisms plus an optional tropical zodiac glyph strip
  along the ecliptic (`ZODIAC_SIGNS` in `src/astro.js`), not a separate occult system.
