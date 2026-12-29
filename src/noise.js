// Small seeded value noise for code-drawn textures (pure JS, sine-free integer hashes).
export function hash3(x, y, z, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 144665) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fade = (t) => t * t * (3 - 2 * t);

/** Trilinear value noise in [0, 1). */
export function noise3(x, y, z, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
  const h = (a, b, c) => hash3(xi + a, yi + b, zi + c, seed);
  const x00 = h(0, 0, 0) + (h(1, 0, 0) - h(0, 0, 0)) * xf;
  const x10 = h(0, 1, 0) + (h(1, 1, 0) - h(0, 1, 0)) * xf;
  const x01 = h(0, 0, 1) + (h(1, 0, 1) - h(0, 0, 1)) * xf;
  const x11 = h(0, 1, 1) + (h(1, 1, 1) - h(0, 1, 1)) * xf;
  const y0 = x00 + (x10 - x00) * yf, y1 = x01 + (x11 - x01) * yf;
  return y0 + (y1 - y0) * zf;
}

/** Fractal sum of noise3 octaves, normalized to about [0, 1). */
export function fbm3(x, y, z, octaves = 4, seed = 0, lacunarity = 2.03, gain = 0.5) {
  let sum = 0, amp = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise3(x, y, z, seed + o * 17);
    norm += amp; amp *= gain; x *= lacunarity; y *= lacunarity; z *= lacunarity;
  }
  return sum / norm;
}

/** Seeded PRNG (mulberry32). */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
