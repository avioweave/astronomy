// Bake the code-drawn Milky Way (src/milkyway.js) to src/textures/milkyway.jpg.
//   node scripts/build-milkyway.mjs [width]
// Writes a PPM next to it and converts it with Python Pillow (python3 -m pip install pillow) to JPEG.
// Row 0 of the JPEG is galactic latitude +90 (image top), column 0 is longitude -180.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { milkyWayTexture } from '../src/milkyway.js';

const width = +(process.argv[2] || 2048), height = width / 2;
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const t0 = Date.now();
const { data } = milkyWayTexture(width, height);
const ppm = Buffer.alloc(width * height * 3);
for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
  const s = ((height - 1 - j) * width + i) * 4, d = (j * width + i) * 3;
  ppm[d] = data[s]; ppm[d + 1] = data[s + 1]; ppm[d + 2] = data[s + 2];
}
const tmp = path.join(root, 'src/textures/milkyway.ppm');
fs.writeFileSync(tmp, Buffer.concat([Buffer.from(`P6\n${width} ${height}\n255\n`), ppm]));
execFileSync('python3', ['-c', `from PIL import Image; Image.open(${JSON.stringify(tmp)}).save(${JSON.stringify(path.join(root, 'src/textures/milkyway.jpg'))}, quality=88)`]);
fs.unlinkSync(tmp);
console.log(`milkyway.jpg ${width}x${height} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
