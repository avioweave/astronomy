// The Milky Way, drawn in code (no photo): an equirectangular RGBA map in galactic coordinates (u = longitude
// -180..+180 left to right, with l = 0 at the center; v = latitude -90..+90 bottom to top). A disk that thickens and
// brightens toward the center, the bulge in Sagittarius, the brighter star clouds (Cygnus, Scutum, Sagittarius,
// Carina, Centaurus), the Great Rift and other dust lanes, the Coalsack, the Large and Small Magellanic Clouds and the
// Andromeda Galaxy. scripts/build-milkyway.mjs bakes it to src/textures/milkyway.jpg (it is too slow to run per page).
import { fbm3, noise3 } from './noise.js';

const D = Math.PI / 180;
const gauss = (x, s) => Math.exp(-(x * x) / (2 * s * s));
const wrap = (l) => ((l + 540) % 360) - 180;

// [l, b, sigma l, sigma b, strength] bright star clouds
const CLOUDS = [[75, 1.5, 10, 4, 0.5], [28, -2.5, 5, 3, 0.55], [7, -3, 7, 4.5, 0.65], [-2, -7, 3.5, 2.5, 0.4], [-73, -0.5, 13, 4, 0.45], [-50, -0.5, 10, 3, 0.3], [-150, 1, 22, 4, 0.1], [130, -1, 16, 4, 0.12]];
// [l, b, sigma l, sigma b, strength] other galaxies
const BLOBS = [[-79.5, -32.9, 4.5, 3.2, 0.5], [-57.2, -44.3, 2.2, 1.4, 0.36], [121.2, -21.6, 1.4, 0.45, 0.22]];
const COALSACK = [-59, -1, 2.6, 2.4];

/** Brightness (0..~1.5) and color of the galaxy toward galactic longitude / latitude in degrees. */
export function milkyWaySample(l, b, seed = 7) {
  const lw = wrap(l);
  const cl = Math.cos(b * D), x = cl * Math.cos(l * D), y = cl * Math.sin(l * D), z = Math.sin(b * D);
  const thick = 3.4 + 4.5 * gauss(lw, 35);
  let disk = (0.2 + 0.5 * gauss(lw, 55) + 0.1 * gauss(lw, 110)) * (gauss(b, thick) * 0.8 + gauss(b, thick * 2.2) * 0.15);
  for (const [cl0, cb, sl, sb, s] of CLOUDS) disk += s * gauss(wrap(lw - cl0), sl) * gauss(b - cb, sb);
  const bulge = 0.42 * Math.exp(-((lw / 10) ** 2 + (b / 7.5) ** 2));
  // star clouds: features stretched along the plane (higher frequency across it)
  const clump = fbm3(x * 7, y * 7, z * 20, 5, seed);
  const fine = noise3(x * 70, y * 70, z * 110, seed + 3);
  let v = (disk + bulge) * Math.max(0, 0.15 + 1.6 * (clump - 0.25)) * (0.8 + 0.4 * fine);
  // dust: the Great Rift (Cygnus to Sagittarius, just north of the plane) and filamentary lanes along the plane
  const wob = 1.4 * (noise3(x * 10, y * 10, z * 10, seed + 9) - 0.5);
  const riftCenter = 0.8 + 0.03 * (lw - 30) + wob;
  const riftTaper = Math.max(0, Math.min(1, (100 - lw) / 20, (lw + 12) / 12));
  const rift = riftTaper * gauss(b - riftCenter, 1.5 + 1.6 * noise3(x * 16, y * 16, z * 16, seed + 11));
  const laneN = fbm3(x * 12, y * 12, z * 45, 4, seed + 21);
  const lanes = gauss(b + 0.3, 2.4) * Math.max(0, laneN - 0.4);
  const coal = gauss(wrap(lw - COALSACK[0]), COALSACK[2]) * gauss(b - COALSACK[1], COALSACK[3]);
  v *= Math.exp(-(1.7 * rift * (0.4 + laneN) + 6 * lanes + 2.2 * coal));
  let extra = 0;
  for (const [bl, bb, sl, sb, s] of BLOBS) extra += s * gauss(wrap(lw - bl) * Math.cos(bb * D), sl) * gauss(b - bb, sb);
  v += extra * (0.7 + 0.5 * fine);
  const warm = Math.min(1, bulge * 2.2 + 0.3 * gauss(lw, 28));
  return { value: v, color: [0.84 + 0.16 * warm, 0.87 + 0.02 * warm, 1.0 - 0.3 * warm] };
}

/** RGBA bytes (width x height, row 0 = latitude -90), brightness scaled so the brightest clouds reach about 255. */
export function milkyWayTexture(width = 1024, height = 512, seed = 7) {
  const data = new Uint8Array(width * height * 4);
  for (let j = 0; j < height; j++) {
    const b = -90 + (j + 0.5) / height * 180;
    for (let i = 0; i < width; i++) {
      const l = ((i + 0.5) / width) * 360 - 180;
      const { value, color } = milkyWaySample(l, b, seed);
      const k = (j * width + i) * 4, s = Math.min(1, Math.sqrt(Math.max(0, value) / 1.1)) * 255;
      data[k] = s * color[0]; data[k + 1] = s * color[1]; data[k + 2] = s * color[2]; data[k + 3] = 255;
    }
  }
  return { data, width, height };
}
