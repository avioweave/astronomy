// Code-drawn equirectangular textures for the planets (pure JS RGBA bytes, row 0 = north pole, column 0 = longitude
// -180, so the center column is longitude 0). Stylized but recognizable: Jupiter's belts and Great Red Spot, Saturn's
// pale bands, Mars' dark markings and polar caps, Earth's continents from Natural Earth 1:110m land (public domain).
import { fbm3, noise3 } from './noise.js';
import { EARTH_LAND } from './data/earth-land.js';

const D = Math.PI / 180;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

function paint(width, height, fn) {
  const data = new Uint8Array(width * height * 4);
  for (let j = 0; j < height; j++) {
    const lat = 90 - (j + 0.5) / height * 180;
    for (let i = 0; i < width; i++) {
      const lon = (i + 0.5) / width * 360 - 180;
      const c = Math.cos(lat * D);
      const p = [c * Math.cos(lon * D), c * Math.sin(lon * D), Math.sin(lat * D)];
      const rgb = fn(lat, lon, p, i, j);
      const k = (j * width + i) * 4;
      data[k] = clamp01(rgb[0]) * 255; data[k + 1] = clamp01(rgb[1]) * 255; data[k + 2] = clamp01(rgb[2]) * 255; data[k + 3] = 255;
    }
  }
  return { data, width, height };
}

/** Land mask (1 = land) rasterized from Natural Earth polygons with an even-odd scanline fill. */
export function earthLandMask(width, height) {
  const mask = new Uint8Array(width * height);
  for (let j = 0; j < height; j++) {
    const lat = (90 - (j + 0.5) / height * 180) * 10;
    const xs = [];
    for (const ring of EARTH_LAND) {
      const n = ring.length / 2;
      for (let k = 0; k < n; k++) {
        const x1 = ring[k * 2], y1 = ring[k * 2 + 1], x2 = ring[((k + 1) % n) * 2], y2 = ring[((k + 1) % n) * 2 + 1];
        if ((y1 > lat) !== (y2 > lat)) xs.push(x1 + (lat - y1) / (y2 - y1) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] / 10 + 180) / 360 * width - 0.5));
      const i1 = Math.min(width - 1, Math.floor((xs[k + 1] / 10 + 180) / 360 * width - 0.5));
      for (let i = i0; i <= i1; i++) mask[j * width + i] = 1;
    }
  }
  // Antarctica's Natural Earth ring runs along -90; make sure the pole row is land
  for (let j = Math.floor(height * (1 - 8 / 180)); j < height; j++) for (let i = 0; i < width; i++) mask[j * width + i] = 1;
  return mask;
}

const JUPITER_BANDS = [[90, [0.62, 0.6, 0.58]], [40, [0.7, 0.66, 0.6]], [30, [0.62, 0.5, 0.42]], [24, [0.9, 0.86, 0.78]], [18, [0.6, 0.45, 0.35]], [8, [0.92, 0.88, 0.8]], [-2, [0.82, 0.76, 0.66]], [-8, [0.62, 0.46, 0.36]], [-18, [0.9, 0.85, 0.76]], [-24, [0.66, 0.54, 0.44]], [-32, [0.86, 0.8, 0.72]], [-45, [0.68, 0.64, 0.6]], [-90, [0.6, 0.58, 0.56]]];
const bandColor = (bands, lat) => {
  for (let k = 0; k < bands.length - 1; k++) if (lat <= bands[k][0] && lat > bands[k + 1][0]) {
    const t = (bands[k][0] - lat) / (bands[k][0] - bands[k + 1][0]);
    const u = clamp01((t - 0.75) / 0.25);
    return mix(bands[k][1], bands[k + 1][1], u * u * (3 - 2 * u));
  }
  return bands.at(-1)[1];
};

export const PLANET_TEXTURES = {
  mercury: (w, h) => paint(w, h, (lat, lon, p) => { const n = fbm3(p[0] * 6, p[1] * 6, p[2] * 6, 5, 11); const cr = noise3(p[0] * 40, p[1] * 40, p[2] * 40, 12); return mix([0.42, 0.4, 0.38], [0.7, 0.67, 0.63], n * 0.9 + (cr > 0.8 ? 0.25 : 0)); }),
  venus: (w, h) => paint(w, h, (lat, lon, p) => { const n = fbm3(p[0] * 3 + lat * 0.02, p[1] * 3, p[2] * 9, 4, 21); return mix([0.86, 0.78, 0.56], [0.98, 0.93, 0.78], n); }),
  mars: (w, h) => paint(w, h, (lat, lon, p) => {
    const n = fbm3(p[0] * 4, p[1] * 4, p[2] * 4, 5, 31);
    const syrtis = Math.exp(-(((lon - 70) / 12) ** 2 + ((lat - 8) / 14) ** 2));
    const dark = Math.max(0, n - 0.5) * 1.6 + syrtis * 0.7 + Math.exp(-(((lat + 15) / 12) ** 2)) * 0.35 * n;
    let c = mix([0.78, 0.45, 0.26], [0.42, 0.25, 0.17], clamp01(dark));
    if (lat > 78 || lat < -82) c = [0.95, 0.93, 0.9];
    return c;
  }),
  jupiter: (w, h) => paint(w, h, (lat, lon, p) => {
    const turb = fbm3(p[0] * 5, p[1] * 5, p[2] * 30, 4, 41) - 0.5;
    let c = bandColor(JUPITER_BANDS, lat + turb * 3.5);
    const grs = Math.exp(-(((lon - 40) / 9) ** 2 + ((lat + 22) / 5) ** 2));
    c = mix(c, [0.78, 0.42, 0.3], clamp01(grs * 1.4));
    return c.map((v) => v * (0.92 + 0.16 * noise3(p[0] * 30, p[1] * 30, p[2] * 90, 42)));
  }),
  saturn: (w, h) => paint(w, h, (lat, lon, p) => {
    const b = Math.sin(lat * 0.32) * 0.5 + 0.5, t = fbm3(p[0] * 3, p[1] * 3, p[2] * 25, 3, 51);
    return mix([0.78, 0.68, 0.5], [0.93, 0.85, 0.66], clamp01(b * 0.7 + t * 0.4)).map((v) => (Math.abs(lat) > 70 ? v * 0.85 : v));
  }),
  uranus: (w, h) => paint(w, h, (lat, lon, p) => mix([0.6, 0.82, 0.86], [0.7, 0.9, 0.92], clamp01(0.5 + 0.3 * Math.sin(lat * 0.2) + 0.1 * noise3(p[0] * 6, p[1] * 6, p[2] * 20, 61)))),
  neptune: (w, h) => paint(w, h, (lat, lon, p) => {
    let c = mix([0.22, 0.38, 0.8], [0.35, 0.52, 0.92], clamp01(0.5 + 0.3 * Math.sin(lat * 0.25) + 0.2 * fbm3(p[0] * 4, p[1] * 4, p[2] * 20, 3, 71)));
    const spot = Math.exp(-(((lon + 60) / 10) ** 2 + ((lat + 20) / 5) ** 2));
    return mix(c, [0.12, 0.2, 0.5], spot);
  }),
  earth: (w, h) => {
    const mask = earthLandMask(w, h);
    return paint(w, h, (lat, lon, p, i, j) => {
      const land = mask[j * w + i];
      const n = fbm3(p[0] * 8, p[1] * 8, p[2] * 8, 4, 81);
      let c;
      if (land) {
        const a = Math.abs(lat);
        const desert = Math.exp(-(((a - 24) / 8) ** 2)) * clamp01(n * 1.4);
        c = mix([0.2, 0.36, 0.16], [0.76, 0.66, 0.46], clamp01(desert + (a > 55 ? (a - 55) / 20 : 0)));
        if (a > 66 + 6 * n || lat < -62) c = [0.93, 0.95, 0.97];
      } else {
        c = mix([0.03, 0.12, 0.32], [0.06, 0.24, 0.45], n);
        if (Math.abs(lat) > 76 + 4 * n) c = [0.9, 0.93, 0.96];
      }
      const cloud = clamp01((fbm3(p[0] * 5 + 3, p[1] * 5, p[2] * 9, 5, 91) - 0.52) * 3);
      return mix(c, [0.97, 0.97, 0.97], cloud * 0.8);
    });
  },
};

/** RGBA bytes for a planet's surface texture. */
export function planetTexture(name, width = 256, height = 128) {
  const f = PLANET_TEXTURES[name];
  if (!f) throw new Error('no texture for ' + name);
  return f(width, height);
}
