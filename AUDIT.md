# AUDIT — avioweave/astronomy (2027-01-01 cross-audit)

Cross-audit of `avioweave/geomath`, `charts`, `maps` and `astronomy` together, per Lewis's
request: verify live demos (real headless browser, no console errors), verify real test
coverage, check for genuine bugs, and check whether `geomath` (the repo actually flagged as a
blocker elsewhere) is wired into a real consumer.

## Real test coverage — confirmed solid, no action needed

Fresh clone + `npm install` + `npm test`: 22/22 `node --test` assertions passing, several of them
real accuracy checks against an independent oracle (NASA Horizons ephemeris comparisons, NASA
GSFC eclipse timing/geometry within stated tolerances), not just shape/smoke assertions.

## Real bug found and fixed: `test/browser-demo.mjs` trusted `window.demo` without checking it was THIS repo's demo

`npm run test:browser` defaults to `http://127.0.0.1:18771` with no verification that whatever is
listening there is actually astronomy's own `docs/` page. During this audit, port 18771 happened
to have a leftover static server from an unrelated repo (`avioweave/railroad`) still running from
earlier work. `avioweave/railroad`'s own demo ALSO exposes a `window.demo` global (a convention
several AvioWeave repos share), so `page.waitForFunction(() => window.demo, ...)` resolved
immediately against the WRONG repo's object, and every subsequent check silently ran against
railroad's renderer instead of astronomy's — producing a misleading, plausible-looking failure
(`canvas looks fully black` on every single preset) that reads exactly like a real rendering bug
in this repo, but isn't one.

Confirmed the astronomy demo itself is genuinely fine: started a correct static server for this
repo's own `docs/` and re-ran the identical script against it — 0 console errors, every preset's
canvas non-black, script reports `OK`.

Fixed the root cause (not just re-run with luck): added a sanity check right after `page.goto()`
that asserts `document.title` actually includes "AvioWeave Astronomy" before trusting anything
else, throwing a clear, actionable error naming the actual title seen and the expected one if it
doesn't match. Verified the fix: re-running against the wrong (railroad) server now fails loudly
and immediately with that clear error instead of silently misreporting 11 fake "fully black"
failures; re-running against astronomy's own correct server still passes cleanly.

## geomath consumer check

No relationship between `astronomy` (celestial coordinates/ephemeris) and `geomath` (terrestrial
spherical geometry) — different coordinate domains, and nothing in either README implies a
dependency should exist. No action needed; the real `geomath`-consumer gap was in
`avioweave/autopilot` (see `avioweave/geomath/AUDIT.md` and `avioweave/autopilot/AUDIT.md`).

## Earth texture decision — already resolved, re-confirmed still correct

The task context flagged "public-domain Earth texture work done earlier this session" for
re-review. Checked `docs/SOURCES.md`'s "Decisions" section: Earth is deliberately rendered from
public-domain Natural Earth land/water polygons (not a photo) because the only reachable
high-resolution Earth photo mirror was CC BY-SA, incompatible with this repo's public-domain-only
sourcing standard — and Lewis already explicitly confirmed this choice in that same doc. Nothing
to redo here; re-verified the documented decision is still consistent with what actually ships
(`src/planet-textures.js`'s `earth` entry uses `earthLandMask()` from Natural Earth polygons, not
a photo texture path).

## Live demo — verified, no genuine bugs found

`https://avioweave.github.io/astronomy/` loaded in a real headless browser (error listeners
injected before page load via CDP so load-time errors aren't missed): zero console errors.
Exercised the real "Event" preset selector (`2026 Perseids peak`) — confirmed the sky genuinely
re-renders to the correct date/time (`2026-08-13T02:04 UT`), switches from a daytime blue sky to a
real starfield with constellation lines, and reports a plausible meteor rate (`27.1/hr`, up from
the baseline `6.0/hr`) — a real computed value, not a static image.

## Not changed / no further scope found

- `docs/ROADMAP.md`'s open items (constellation figure art, full raymarched aurora, richer eclipse
  shadow visuals, telescope eyepiece camera rig, fresh TLE auto-refresh, sim wiring) are
  documented future scope, not bugs — confirmed they're still accurately described (none have
  silently landed since the roadmap was last written) and left as-is.

## Verification

- Fresh clone, `npm install`, `npm test` — 22/22 passing.
- `npm run test:browser` (after starting this repo's own correct static server, not a stale one
  left over from another repo) — 0 console errors, every preset's canvas confirmed non-black,
  script reports `OK`.
- Re-ran `test/browser-demo.mjs` against a deliberately wrong server to confirm the new sanity
  check catches it immediately with a clear, actionable error (rather than silently misreporting
  11 fake failures, as it did before the fix).
- Live Pages demo verified in a real headless browser: zero console errors on fresh load, a real
  interactive preset change confirmed to recompute genuine sky state (not a static asset).
