// Regenerates docs/vendor/{three.js, astronomy-engine, satellite.js} and docs/textures from node_modules + src.
// Run after `npm install` or a three.js/astronomy-engine/satellite.js version bump.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const nm = path.join(root, 'node_modules');
const docsVendor = path.join(root, 'docs/vendor');

function copyFile(src, dest) { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(src, dest); }
function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name), d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d); else copyFile(s, d);
  }
}

// three.js: copied by hand from an existing AvioWeave repo's docs/vendor the first time this repo was made (same
// r187 build as package.json's devDependency); re-run this block once three has its own vendor source of truth.

// astronomy-engine: ESM build, single file.
copyFile(path.join(nm, 'astronomy-engine/esm/astronomy.js'), path.join(docsVendor, 'astronomy-engine/astronomy.js'));
if (fs.existsSync(path.join(nm, 'astronomy-engine/LICENSE.md'))) {
  copyFile(path.join(nm, 'astronomy-engine/LICENSE.md'), path.join(docsVendor, 'astronomy-engine/LICENSE.md'));
}

// satellite.js: copy the whole pure-JS dist (skip the optional wasm backend), then drop in the shim index.js that
// re-exports only what this library uses (no .wasm fetch required).
const satDist = path.join(nm, 'satellite.js/dist');
const satOut = path.join(docsVendor, 'satellite.js');
fs.rmSync(satOut, { recursive: true, force: true });
copyDir(satDist, satOut);
fs.rmSync(path.join(satOut, 'wasm'), { recursive: true, force: true });
function rmDts(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) rmDts(p); else if (entry.name.endsWith('.d.ts')) fs.rmSync(p);
  }
}
rmDts(satOut);
fs.writeFileSync(path.join(satOut, 'index.js'), `// Shim: re-exports only the pure-JS pieces this demo needs (io, propagation, transforms, sun, shadow, ext).
// Skips wasm/index.js (satellite.js's optional WASM SGP4 backend) so no .wasm fetch is required.
export * as constants from './constants.js';
export { jday, invjday } from './ext.js';
export { twoline2satrec, json2satrec, alpha5ToNumber } from './io.js';
export { propagate, sgp4, gstime } from './propagation.js';
export { radiansToDegrees, degreesToRadians, degreesLat, degreesLong, radiansLat, radiansLong, geodeticToEcf, eciToGeodetic, eciToEcf, eciToEcfVelocity, ecfToEci, ecfToEciVelocity, ecfToLookAngles } from './transforms.js';
export { sunPos } from './sun.js';
export * from './shadow.js';
`);

// baked textures used by the demo
fs.mkdirSync(path.join(root, 'docs/textures'), { recursive: true });
for (const f of ['milkyway.jpg', 'moon-1k.jpg']) copyFile(path.join(root, 'src/textures', f), path.join(root, 'docs/textures', f));

console.log('vendored astronomy-engine, satellite.js and textures into docs/vendor and docs/textures.');
console.log('three.js itself was NOT re-copied by this script; copy docs/vendor/three*.js + addons/ from another AvioWeave repo if upgrading three.');
