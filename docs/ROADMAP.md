# Roadmap

v0.1.0 ships an accurate night sky (stars, Sun, Moon, planets, comets, Milky Way, constellation lines/labels,
eclipses, aurora, meteors, satellites) and simple telescope/observatory models. Not yet done, roughly in priority
order:

- **Constellation figure art.** No license-clean source of illustrated mythological figures was found for v0.1.0
  (only line patterns + IAU boundaries ship). Either commission/draw original artwork, or find a public-domain or
  compatibly-licensed figure set.
- **Earth photo texture option.** v0.1.0 draws Earth from Natural Earth outlines like the other planets (see
  `docs/SOURCES.md`); swap in a properly licensed (public domain or compatible) Blue Marble-style photo texture
  when one is confirmed reachable, as an alternate `earth` entry in `src/planet-textures.js`.
- **Full raymarched aurora.** v0.1.0's aurora is a single additive ring aimed at the geomagnetic pole azimuth, not
  the height-raymarch (95-320 km) curtain the original plan called for; it reads correctly from the ground but
  doesn't show internal structure.
- **Richer eclipse visuals.** Umbra/penumbra shading on the Moon during a lunar eclipse, and a visible shadow band
  during a solar eclipse's partial phases, beyond the current overall sky-darkening term.
- **Telescope "look through the eyepiece" camera rig** and a magnified/field-stopped view, wired as an actual
  attachable camera (the models expose `eyepiece` and `trueFieldDeg()`/`limitingMagnitude()` already).
- **Fresh TLE auto-refresh** for the demo and any consumer (shipped TLEs go stale within days; `scripts/fetch-comets.mjs`-style refresh script for TLEs is not written yet).
- **Sim wiring** (`docs/SIM-WIRING.md` is a plan, not done).
