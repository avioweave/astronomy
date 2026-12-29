# Wiring AvioWeave Sim to this library (not done yet)

This library is not wired into AvioWeave Sim (github.com/avioweave/sim); the sim currently has no night sky at
all. This page is the plan for whoever does it.

## 1. Vendor the library

Copy `src/` to `web/vendor/avioweave-astronomy/` (no build step). Peer-install `astronomy-engine` and
`satellite.js` (both MIT, pure JS) alongside the sim's existing `three` (r187, same as this library).

## 2. One sky, following the camera

```js
import { createSky, loadSkyTextures } from '../vendor/avioweave-astronomy/index.js';

const sky = createSky({ radius: 5000, bortle: sim.settings.bortle ?? 4 });
scene.add(sky.group);
await loadSkyTextures(sky, THREE, { moonUrl: 'vendor/avioweave-astronomy/textures/moon-1k.jpg' });
// Milky Way background (baked jpg, see src/textures/milkyway.jpg)
```

Every frame: `sky.group.position.copy(camera.position); sky.setTime(sim.clock.date); sky.setObserver({ lat, lon,
elevation }); sky.update();` then (optionally) `sky.maybeSpawnMeteor(dt); sky.fadeMeteors();`. Keep the camera near
`sky.group`'s local origin (it is a huge dome, radius ~5000; following the camera's position each frame keeps stars
"at infinity" without the camera ever reaching the dome shell).

## 3. Day/night lighting handoff

`sky.update()` computes the Sun's world direction and altitude (`sky.objects.sun`'s position, or read
`bodyPosition('sun', time, observer)` from `./astro.js` directly). Feed that into the sim's existing directional
sun light instead of adding a second one: `sunLight.position.copy(sunDir).multiplyScalar(1000);
sunLight.intensity = clamp(sunAlt/10, 0, 1) * daytimeIntensity`. The sky dome already handles the background
gradient (day/twilight/night + Bortle sky glow + Milky Way); don't also tint the sim's existing fog/ambient
separately without checking they agree, or the horizon will show a seam.

## 4. Satellites, telescopes, observatories

`allSatellitePositions(TLE, time, observer)` (or the sim's own fresher TLE fetch) feeds `sky.setSatellites(list)`.
`createDobsonian` / `createGemRefractor` / `createSctFork` (`src/telescopes.js`) and `createRollOffShed` /
`createDomeObservatory` / `createTelescopePark` (`src/observatories.js`) are placeable props with no dependency on
sim internals; give each telescope's `setTracking('target', worldPoint)` for the sim to goto a bright object, and
read `scope.eyepiece` world position/orientation to attach a narrow-FOV camera for a "look through the eyepiece"
view (`scope.trueFieldDeg(eyepieceAfov, eyepieceFocalMm)` gives the camera's vertical FOV).

## 5. Checks after wiring

- `node test/browser-demo.mjs --gpu` style probe on the sim: no console errors, no fully-black night frame, Sun and
  Moon track correctly across a sped-up day.
- Compare the sim's horizon glow at a chosen Bortle class against this library's own demo at the same class and
  time (`docs/index.html`), side by side.
