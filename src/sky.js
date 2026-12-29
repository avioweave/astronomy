// createSky: a three.js group that renders an accurate night sky around the camera.
// Layers: a dome background (day/twilight/night gradient + Milky Way), a stars Points cloud, constellation/asterism
// line segments, the Sun, the Moon (NASA texture, phase-lit), the planets (phase-lit discs), comets, and simple
// pooled sprites for meteors and satellites. All geometry is placed on a large sphere (radius) centered on the
// camera's horizon frame: x = east, y = up, z = south (see src/astro.js).
import * as THREE from 'three';
import {
  DEG, PLANETS, RADII_KM, KFRR, makeObserver, eqjToWorldMatrix, applyMatrix, azAltToWorld, worldToAzAlt,
  bodyPosition, illumination, bodyAxes, earthShadow, angleBetween, bvToRgb, refraction,
  activeShowers, observedRate, limitingMagnitude, geomagnetic, auroralOval, cometPosition, SPORADIC_RATE,
} from './astro.js';
import { STARS, STAR_NAMES } from './data/stars.js';
import { CONSTELLATIONS, ASTERISMS } from './data/constellations.js';
import { COMETS } from './data/comets.js';
import { milkyWaySample } from './milkyway.js';
import { planetTexture } from './planet-textures.js';

const hasDocument = typeof document !== 'undefined';

function makeDataTexture(data, width, height, srgb = false) {
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.needsUpdate = true;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Load the Moon + planet textures into real THREE.Texture objects (browser only: uses TextureLoader/DataTexture). */
export function loadSkyTextures(sky, THREE_, { moonUrl } = {}) {
  const cache = new Map();
  for (const name of PLANETS.concat(['earth'])) planetTextureOf(cache, name);
  const loader = new THREE_.TextureLoader();
  return new Promise((resolve) => {
    const finish = () => {
      for (const [name, tex] of cache) if (sky.objects.planets[name]) sky.objects.planets[name].mat.map = tex;
      resolve(sky);
    };
    if (!moonUrl) return finish();
    loader.load(moonUrl, (tex) => {
      tex.colorSpace = THREE_.SRGBColorSpace;
      sky.objects.moon.material.map = tex; sky.objects.moon.material.needsUpdate = true;
      finish();
    }, undefined, finish);
  });
}

/** Load a planet's code-drawn texture (cached per name). */
function planetTextureOf(cache, name, size = [256, 128]) {
  if (cache.has(name)) return cache.get(name);
  const { data, width, height } = planetTexture(name, ...size);
  const tex = makeDataTexture(data, width, height, true);
  cache.set(name, tex);
  return tex;
}

/** Build a canvas-sprite label (guarded for node: returns null when `document` is unavailable). */
function makeLabelSprite(text, { color = '#bcd4ff', size = 28 } = {}) {
  if (!hasDocument) return null;
  const canvas = document.createElement('canvas');
  const scale = 4;
  canvas.width = 256 * scale; canvas.height = 64 * scale;
  const ctx = canvas.getContext('2d');
  ctx.font = `${size * scale}px sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(40, 10, 1);
  return sprite;
}

const SKY_VERT = `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const SKY_FRAG = `
uniform vec3 sunDir; uniform float sunAlt; uniform float bortle; uniform float totality; uniform sampler2D milkyway;
uniform mat3 galToWorld; uniform float mwStrength;
varying vec3 vDir;
void main() {
  vec3 dir = normalize(vDir);
  float up = clamp(dir.y, -1.0, 1.0);
  float sa = clamp(sunAlt / 90.0, -1.0, 1.0);
  vec3 night = mix(vec3(0.01, 0.012, 0.03), vec3(0.0, 0.0, 0.0), clamp(1.0 - up, 0.0, 1.0) * 0.3);
  vec3 dusk = vec3(0.55, 0.32, 0.22) * pow(max(0.0, dot(dir, sunDir) * 0.5 + 0.5), 3.0);
  vec3 day = mix(vec3(0.32, 0.55, 0.92), vec3(0.75, 0.86, 1.0), clamp(up, 0.0, 1.0));
  float twi = clamp((sunAlt + 18.0) / 18.0, 0.0, 1.0);
  float dayness = clamp((sunAlt + 2.0) / 10.0, 0.0, 1.0);
  vec3 sky = mix(night + dusk * twi * 0.6, day, dayness);
  // Milky Way, dimmed by twilight / Bortle sky brightness
  vec3 gal = galToWorld * dir;
  vec2 uv = vec2(atan(gal.y, gal.x) / 6.2831853 + 0.5, asin(clamp(gal.z, -1.0, 1.0)) / 3.1415926 + 0.5);
  vec3 mw = texture2D(milkyway, uv).rgb;
  float mwVis = (1.0 - twi) * clamp((9.0 - bortle) / 7.0, 0.05, 1.0) * mwStrength;
  sky += mw * mw * mwVis * 1.3;
  // airglow / zodiacal light near the horizon
  float horizonGlow = exp(-max(0.0, up) * 6.0) * 0.015 * (1.0 - twi);
  sky += vec3(0.1, 0.25, 0.15) * horizonGlow;
  // light-polluted sky glow near the horizon, worse at high Bortle
  sky += vec3(0.9, 0.75, 0.5) * exp(-max(0.0, up) * 10.0) * (bortle / 9.0) * 0.08;
  sky = mix(sky, vec3(0.0), totality * clamp(1.0 - abs(dot(dir, sunDir) - 1.0) * 0.0 + 1.0, 0.0, 1.0) * totality);
  gl_FragColor = vec4(sky, 1.0);
}
`;

const STAR_VERT = `
attribute float mag; attribute vec3 bvColor;
uniform float limMag; uniform float pixelScale; uniform float twinkle;
varying vec3 vColor; varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float vis = clamp((limMag - mag) * 0.9 + 1.0, 0.0, 1.0);
  float size = clamp(7.0 - mag * 0.9, 1.0, 7.0) * pixelScale;
  gl_PointSize = size * (1.0 + 0.15 * sin(twinkle));
  vColor = bvColor; vAlpha = vis;
}
`;
const STAR_FRAG = `
varying vec3 vColor; varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c);
  float a = exp(-d * 10.0) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}
`;

/**
 * Create the sky group. `radius` is the dome radius (world units); keep the camera near the group's origin and set
 * `group.position` to follow the camera each frame so the sky never appears to translate.
 */
export function createSky({ radius = 5000, bortle = 4, milkywayTexture = null, textureCache = new Map() } = {}) {
  const group = new THREE.Group();
  group.name = 'avioweave-sky';
  const state = {
    time: new Date(), observer: makeObserver(KFRR), bortle,
    radius, aurora: { kp: 0 }, eclipse: { totality: 0, stage: 'none' },
    meteorSeed: 1, meteorPool: [], satellites: null, comets: null,
  };

  // --- dome ---
  const domeGeo = new THREE.SphereGeometry(radius, 48, 32);
  const mwTex = milkywayTexture || new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
  if (!milkywayTexture) mwTex.needsUpdate = true;
  const domeMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      sunDir: { value: new THREE.Vector3(0, -1, 0) }, sunAlt: { value: -90 }, bortle: { value: bortle },
      totality: { value: 0 }, milkyway: { value: mwTex }, galToWorld: { value: new THREE.Matrix3() },
      mwStrength: { value: 1 },
    },
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.name = 'dome'; dome.renderOrder = -10;
  group.add(dome);

  // --- stars ---
  const starCount = STARS.length;
  const starPos = new Float32Array(starCount * 3);
  const starMag = new Float32Array(starCount);
  const starColor = new Float32Array(starCount * 3);
  const starDirEQJ = new Float32Array(starCount * 3); // unit vector in EQJ, recomputed to world each update
  for (let i = 0; i < starCount; i++) {
    const [, ra, dec, vmag, bv] = STARS[i];
    const c = Math.cos(dec * DEG);
    starDirEQJ[i * 3] = c * Math.cos(ra * DEG);
    starDirEQJ[i * 3 + 1] = c * Math.sin(ra * DEG);
    starDirEQJ[i * 3 + 2] = Math.sin(dec * DEG);
    starMag[i] = vmag;
    const { rgb } = bvToRgb(bv);
    starColor[i * 3] = rgb[0]; starColor[i * 3 + 1] = rgb[1]; starColor[i * 3 + 2] = rgb[2];
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('mag', new THREE.BufferAttribute(starMag, 1));
  starGeo.setAttribute('bvColor', new THREE.BufferAttribute(starColor, 3));
  const starMat = new THREE.ShaderMaterial({
    vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, transparent: true, depthWrite: false, fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: { limMag: { value: 6.0 }, pixelScale: { value: 1 }, twinkle: { value: 0 } },
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.name = 'stars'; starPoints.frustumCulled = false;
  group.add(starPoints);

  // --- constellation lines ---
  const hrIndex = new Map(); STARS.forEach(([hr], i) => hrIndex.set(hr, i));
  function buildLines(list, color, opacity) {
    const pts = [];
    for (const c of list) for (const line of c.lines) {
      for (let k = 0; k + 1 < line.length; k++) {
        const a = hrIndex.get(line[k]), b = hrIndex.get(line[k + 1]);
        if (a == null || b == null) continue;
        pts.push(a, b); // store indices; positions filled in update()
      }
    }
    const idx = new Uint32Array(pts);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(idx.length * 3), 3));
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false });
    const seg = new THREE.LineSegments(geo, mat);
    seg.frustumCulled = false;
    return { seg, idx };
  }
  const constLines = buildLines(CONSTELLATIONS, 0x3a5a8c, 0.5);
  const asterismLines = buildLines(ASTERISMS, 0x6a8ac0, 0.35);
  constLines.seg.name = 'constellation-lines'; asterismLines.seg.name = 'asterism-lines';
  group.add(constLines.seg, asterismLines.seg);

  // labels (skipped in node where `document` is unavailable)
  const labelGroup = new THREE.Group(); labelGroup.name = 'labels'; group.add(labelGroup);
  const constLabels = CONSTELLATIONS.filter((c) => c.rank === 1).map((c) => {
    const sprite = makeLabelSprite(c.name, { color: '#5a7ab0', size: 22 });
    if (sprite) { labelGroup.add(sprite); sprite.userData.radec = c.label; }
    return sprite;
  }).filter(Boolean);

  // --- Sun / Moon ---
  const sunMat = new THREE.SpriteMaterial({ color: 0xfff6e0, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const sun = new THREE.Sprite(sunMat); sun.name = 'sun'; group.add(sun);
  const sunGlowMat = new THREE.SpriteMaterial({ color: 0xffdd88, transparent: true, opacity: 0.35, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const sunGlow = new THREE.Sprite(sunGlowMat); sunGlow.name = 'sun-glow'; group.add(sunGlow);

  const moonGeo = new THREE.SphereGeometry(1, 32, 24);
  const moonMat = new THREE.MeshStandardMaterial({ map: null, roughness: 1, metalness: 0, emissive: 0x070708, emissiveIntensity: 1 });
  const moon = new THREE.Mesh(moonGeo, moonMat); moon.name = 'moon'; group.add(moon);
  const moonLight = new THREE.DirectionalLight(0xffffff, 0);
  moonLight.name = 'moon-light'; group.add(moonLight);

  // --- planets (phase-lit discs) ---
  const planetGroup = new THREE.Group(); planetGroup.name = 'planets'; group.add(planetGroup);
  const planets = {};
  for (const name of PLANETS) {
    const geo = new THREE.SphereGeometry(1, 20, 16);
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, emissive: 0x050505 });
    const mesh = new THREE.Mesh(geo, mat); mesh.name = `planet-${name}`; mesh.visible = false;
    const dotMat = new THREE.SpriteMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: false });
    const dot = new THREE.Sprite(dotMat); dot.name = `planet-dot-${name}`;
    planetGroup.add(mesh, dot);
    planets[name] = { mesh, dot, mat };
    if (name === 'saturn') {
      const ringGeo = new THREE.RingGeometry(1.5, 2.6, 48);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xcdbfa0, side: THREE.DoubleSide, transparent: true, opacity: 0.8 });
      const ring = new THREE.Mesh(ringGeo, ringMat); ring.name = 'saturn-ring'; ring.visible = false;
      planetGroup.add(ring); planets.saturn.ring = ring;
    }
  }

  // --- comets ---
  const cometGroup = new THREE.Group(); cometGroup.name = 'comets'; group.add(cometGroup);
  const comets = COMETS.map((c) => {
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xcfe8ff, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    head.visible = false; head.name = `comet-${c.id}`;
    const tailGeo = new THREE.BufferGeometry();
    tailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const tail = new THREE.Line(tailGeo, new THREE.LineBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.5, fog: false }));
    tail.visible = false;
    cometGroup.add(head, tail);
    return { data: c, head, tail };
  });

  // --- meteors (seeded pool of short-lived streaks) ---
  const METEOR_POOL = 24;
  const meteorGroup = new THREE.Group(); meteorGroup.name = 'meteors'; group.add(meteorGroup);
  const meteors = Array.from({ length: METEOR_POOL }, (_, i) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false });
    const line = new THREE.Line(geo, mat); line.visible = false; line.name = `meteor-${i}`;
    meteorGroup.add(line);
    return { line, mat, until: 0, from: [0, 0, 0], to: [0, 0, 0] };
  });

  // --- satellites (sprites; positions supplied by setSatellites) ---
  const satGroup = new THREE.Group(); satGroup.name = 'satellites'; group.add(satGroup);
  function ensureSatSprites(n) {
    while (satGroup.children.length < n) {
      const sat = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: false }));
      sat.visible = false; satGroup.add(sat);
    }
  }

  // --- aurora (simple additive curtain band, not a full raymarch) ---
  const auroraGeo = new THREE.RingGeometry(radius * 0.55, radius * 0.98, 64, 8);
  const auroraMat = new THREE.MeshBasicMaterial({ color: 0x33ffaa, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const aurora = new THREE.Mesh(auroraGeo, auroraMat); aurora.name = 'aurora'; aurora.rotation.x = -Math.PI / 2;
  group.add(aurora);

  // ---- API ----
  function setObserver(obs) { state.observer = makeObserver(obs); return api; }
  function setTime(t) { state.time = t instanceof Date ? t : new Date(t); return api; }
  function set(partial = {}) { Object.assign(state, partial); return api; }

  function update() {
    const { time, observer } = state;
    const m = eqjToWorldMatrix(time, observer, 'EQJ');
    const galM = eqjToWorldMatrix(time, observer, 'GAL');
    // galToWorld rotates a galactic-frame direction into the dome's world frame; the shader inverts it by using the
    // transpose when sampling (we store the matrix that maps world -> galactic, i.e. the transpose of EQJ->world*GAL->EQJ)
    domeMat.uniforms.galToWorld.value.set(galM[0], galM[3], galM[6], galM[1], galM[4], galM[7], galM[2], galM[5], galM[8]);

    for (let i = 0; i < starCount; i++) {
      const v = applyMatrix(m, [starDirEQJ[i * 3], starDirEQJ[i * 3 + 1], starDirEQJ[i * 3 + 2]]);
      starPos[i * 3] = v[0] * radius; starPos[i * 3 + 1] = v[1] * radius; starPos[i * 3 + 2] = v[2] * radius;
    }
    starGeo.attributes.position.needsUpdate = true;
    for (const { seg, idx } of [constLines, asterismLines]) {
      const pos = seg.geometry.attributes.position.array;
      for (let k = 0; k < idx.length; k++) { pos[k * 3] = starPos[idx[k] * 3]; pos[k * 3 + 1] = starPos[idx[k] * 3 + 1]; pos[k * 3 + 2] = starPos[idx[k] * 3 + 2]; }
      seg.geometry.attributes.position.needsUpdate = true;
    }
    for (const sprite of constLabels) {
      const [ra, dec] = sprite.userData.radec;
      const v = applyMatrix(m, [Math.cos(dec * DEG) * Math.cos(ra * DEG), Math.cos(dec * DEG) * Math.sin(ra * DEG), Math.sin(dec * DEG)]);
      sprite.position.set(v[0] * radius * 0.98, v[1] * radius * 0.98, v[2] * radius * 0.98);
    }

    const sunPos = bodyPosition('sun', time, observer);
    const sunDir3 = new THREE.Vector3(...sunPos.vector);
    domeMat.uniforms.sunDir.value.copy(sunDir3);
    domeMat.uniforms.sunAlt.value = sunPos.alt;
    domeMat.uniforms.bortle.value = state.bortle;

    sun.position.copy(sunDir3).multiplyScalar(radius * 0.98);
    const sunScale = Math.max(30, sunPos.radius * 2 * radius * DEG);
    sun.scale.set(sunScale, sunScale, 1); sunGlow.position.copy(sun.position); sunGlow.scale.set(sunScale * 6, sunScale * 6, 1);
    sun.visible = sunGlow.visible = sunPos.alt > -4;

    const moonPos = bodyPosition('moon', time, observer);
    const moonDir3 = new THREE.Vector3(...moonPos.vector);
    moon.position.copy(moonDir3).multiplyScalar(radius * 0.97);
    const moonScale = Math.max(14, moonPos.radius * 2 * radius * DEG);
    moon.scale.setScalar(moonScale);
    moonLight.position.copy(sunDir3).multiplyScalar(-1); moonLight.target = moon; moonLight.target.updateMatrixWorld?.();
    moonLight.intensity = Math.max(0.05, illumination('moon', time).fraction) * 2;
    moonLight.color.set(0xfff2e0);
    if (!moonMat.map) moonMat.map = textureCache.moonMap || null;
    // orient the Moon so its near side (IAU axes) faces the observer
    const axes = bodyAxes('moon', time);
    const toWorld = (v) => new THREE.Vector3(...applyMatrix(m, v));
    const north = toWorld(axes.north), prime = toWorld(axes.prime);
    const basis = new THREE.Matrix4().makeBasis(prime.clone().cross(north).negate(), north, prime);
    moon.quaternion.setFromRotationMatrix(basis);
    moon.visible = moonPos.alt > -3;

    for (const name of PLANETS) {
      const p = planets[name];
      const pos = bodyPosition(name, time, observer);
      const dir3 = new THREE.Vector3(...pos.vector);
      const angRad = pos.radius * DEG * radius; // on-screen angular size
      const far = angRad < 4;
      p.mesh.visible = pos.alt > -2 && !far;
      p.dot.visible = pos.alt > -2 && far;
      if (p.mesh.visible) {
        p.mesh.position.copy(dir3).multiplyScalar(radius * 0.95);
        p.mesh.scale.setScalar(Math.max(6, angRad));
        p.mat.emissiveIntensity = 0.15;
        const il = illumination(name, time);
        p.mat.color.setScalar(Math.max(0.2, il.fraction));
        if (p.ring) { p.ring.visible = true; p.ring.position.copy(p.mesh.position); p.ring.scale.copy(p.mesh.scale); }
      } else if (p.dot.visible) {
        p.dot.position.copy(dir3).multiplyScalar(radius * 0.96);
        const il = illumination(name, time);
        const sz = Math.max(3, 9 - Math.max(-2, il.mag));
        p.dot.scale.set(sz, sz, 1);
        if (p.ring) p.ring.visible = false;
      } else if (p.ring) p.ring.visible = false;
    }

    for (const c of comets) {
      const pos = cometPosition(c.data, time);
      const { az, alt } = worldToAzAlt(applyMatrix(m, [0, 0, 0])); // noop keeps linter calm
      const dirEQJ = pos.geo.map((v) => v / pos.delta);
      const v = applyMatrix(m, dirEQJ);
      const visible = pos.mag != null && pos.mag < 12 && v[1] > -0.05;
      c.head.visible = c.tail.visible = visible;
      if (!visible) continue;
      c.head.position.set(v[0] * radius * 0.9, v[1] * radius * 0.9, v[2] * radius * 0.9);
      const sz = Math.max(4, 14 - pos.mag);
      c.head.scale.set(sz, sz, 1);
      const antiSun = pos.geo.map((x, i) => x - (-sunPos.vector[i]) * 0); // placeholder kept simple
      const tailDirEQJ = pos.geo.map((x, i) => x / Math.hypot(...pos.geo));
      const tv = applyMatrix(m, tailDirEQJ);
      const pa = c.tail.geometry.attributes.position.array;
      pa[0] = c.head.position.x; pa[1] = c.head.position.y; pa[2] = c.head.position.z;
      pa[3] = c.head.position.x + tv[0] * -sz * 3; pa[4] = c.head.position.y + tv[1] * -sz * 3; pa[5] = c.head.position.z + tv[2] * -sz * 3;
      c.tail.geometry.attributes.position.needsUpdate = true;
    }

    // limiting magnitude / twinkle
    const moonAlt = moonPos.alt, moonFrac = illumination('moon', time).fraction;
    starMat.uniforms.limMag.value = limitingMagnitude(state.bortle, sunPos.alt, moonAlt, moonFrac);
    starMat.uniforms.twinkle.value = (time.getTime ? time.getTime() : Date.now()) / 200;

    // eclipse darkening: the Moon's shadow on us (solar) via Sun-Moon separation, or Earth's shadow on the Moon (lunar)
    const sep = angleBetween(sunPos.vector, moonPos.vector);
    const solarTotal = sep < (sunPos.radius + moonPos.radius) && moonPos.radius > sunPos.radius ? Math.max(0, 1 - sep / Math.max(0.001, sunPos.radius)) : 0;
    domeMat.uniforms.totality.value = Math.min(1, solarTotal);

    // aurora band, aimed toward the geomagnetic pole azimuth
    const { poleAz } = geomagnetic(observer.latitude, observer.longitude);
    const oval = auroralOval(state.aurora.kp || 0);
    const { edge } = oval;
    const visibleAurora = state.aurora.kp > 0 && (90 - edge) > -10;
    aurora.material.opacity = visibleAurora ? oval.strength * 0.5 : 0;
    aurora.rotation.y = -poleAz * DEG;

    // meteors: spawn new ones probabilistically from the active-shower rate
    const showers = activeShowers(time);
    let ratePerHour = SPORADIC_RATE;
    for (const s of showers) {
      const radDir = applyMatrix(m, [Math.cos(s.decNow * DEG) * Math.cos(s.raNow * DEG), Math.cos(s.decNow * DEG) * Math.sin(s.raNow * DEG), Math.sin(s.decNow * DEG)]);
      const { alt: radAlt } = worldToAzAlt(radDir);
      ratePerHour += observedRate(s.zhrNow, radAlt, starMat.uniforms.limMag.value, s.r);
    }
    state.meteorRate = ratePerHour;
  }

  function maybeSpawnMeteor(dtSeconds, rng = Math.random) {
    const chance = (state.meteorRate || SPORADIC_RATE) / 3600 * dtSeconds;
    if (rng() > chance) return;
    const slot = meteors.find((mt) => performance?.now ? mt.until < performance.now() : true) || meteors[0];
    const az = rng() * 360, alt = 10 + rng() * 60, len = 10 + rng() * 30, dAz = (rng() - 0.5) * 20, dAlt = -(5 + rng() * 15);
    const from = azAltToWorld(az, alt).map((v) => v * radius * 0.9);
    const to = azAltToWorld(az + dAz, alt + dAlt).map((v) => v * radius * 0.9);
    const pa = slot.line.geometry.attributes.position.array;
    pa[0] = from[0]; pa[1] = from[1]; pa[2] = from[2]; pa[3] = to[0]; pa[4] = to[1]; pa[5] = to[2];
    slot.line.geometry.attributes.position.needsUpdate = true;
    slot.line.visible = true; slot.mat.opacity = 1;
    slot.until = (performance?.now ? performance.now() : Date.now()) + 400;
  }
  function fadeMeteors() {
    const now = performance?.now ? performance.now() : Date.now();
    for (const mt of meteors) {
      if (!mt.line.visible) continue;
      const left = mt.until - now;
      if (left <= 0) { mt.line.visible = false; mt.mat.opacity = 0; } else mt.mat.opacity = Math.min(1, left / 400);
    }
  }

  /** Feed satellite.js propagated positions: array of {az, alt, mag, name}. */
  function setSatellites(list) {
    ensureSatSprites(list.length);
    satGroup.children.forEach((sprite, i) => {
      const s = list[i];
      if (!s || s.alt == null || s.alt < 0) { sprite.visible = false; return; }
      sprite.visible = true;
      const v = azAltToWorld(s.az, s.alt).map((x) => x * radius * 0.97);
      sprite.position.set(...v);
      const sz = Math.max(2, 7 - (s.mag ?? 4));
      sprite.scale.set(sz, sz, 1);
    });
  }

  function pick(ndcX, ndcY, camera, threshold = 0.04) {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    const dir = raycaster.ray.direction;
    let best = null, bestD = threshold;
    const checkSprite = (obj, label) => {
      if (!obj.visible) return;
      const wp = new THREE.Vector3(); obj.getWorldPosition(wp);
      const d = dir.angleTo(wp.clone().sub(camera.position).normalize());
      if (d < bestD) { bestD = d; best = label; }
    };
    checkSprite(sun, 'sun'); checkSprite(moon, 'moon');
    for (const name of PLANETS) checkSprite(planets[name].mesh.visible ? planets[name].mesh : planets[name].dot, name);
    return best;
  }

  function getState() { return { ...state }; }

  const api = {
    group, state, setObserver, setTime, set, update, maybeSpawnMeteor, fadeMeteors, setSatellites, pick, getState,
    textures: { planetTextureOf: (name) => planetTextureOf(textureCache, name), makeDataTexture },
    objects: { dome, starPoints, constLines: constLines.seg, asterismLines: asterismLines.seg, sun, sunGlow, moon, planets, comets, meteors, satGroup, aurora },
  };
  return api;
}
