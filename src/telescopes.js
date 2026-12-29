// Simple procedural telescope models: a Dobsonian reflector, a GEM refractor (with a real polar axis tilted to
// latitude) and an SCT on a fork mount. Each exposes an eyepiece point, true field of view, limiting magnitude and a
// tracking mode so a camera can be attached to look through it. Geometry is deliberately simple (primitives), tuned
// for silhouette and correct optical axis, not photoreal detail.
import * as THREE from 'three';

const DEG = Math.PI / 180;
const navy = 0x1c2430, white = 0xdedede, brass = 0x8a6d3b;

function tube(length, radius, color) {
  const geo = new THREE.CylinderGeometry(radius, radius, length, 20);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.3 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = Math.PI / 2; // tube axis along local +Z
  mesh.position.z = length / 2;
  return mesh;
}

/** Common telescope API wrapper: group, eyepiece transform, FOV, tracking. */
function makeTelescope(group, { apertureMm, focalLengthMm, finderOffset = [0, 0.2, -0.3] }) {
  const eyepiece = new THREE.Object3D(); eyepiece.name = 'eyepiece';
  group.add(eyepiece);
  const tracking = { mode: 'off' }; // 'off' | 'sidereal' | 'target' | 'goto'
  let target = null;
  function setTracking(mode, aim) { tracking.mode = mode; target = aim || null; }
  function update(dt, lstDeg = 0) {
    if (tracking.mode === 'sidereal') group.rotation.y -= (360.98564736629 / 86400) * DEG * dt;
    else if ((tracking.mode === 'target' || tracking.mode === 'goto') && target) group.lookAt(target);
  }
  function trueFieldDeg(eyepieceAfov = 50, eyepieceFocalMm = 25) {
    const magnification = focalLengthMm / eyepieceFocalMm;
    return eyepieceAfov / magnification;
  }
  function limitingMagnitude() { return 7.5 + 5 * Math.log10(apertureMm / 10); } // rough visual-limit formula
  return { group, eyepiece, apertureMm, focalLengthMm, setTracking, update, trueFieldDeg, limitingMagnitude, tracking };
}

/** Dobsonian reflector on a simple altazimuth rocker box. */
export function createDobsonian({ apertureMm = 254, focalLengthMm = 1200 } = {}) {
  const group = new THREE.Group(); group.name = 'dobsonian';
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.18, 16), new THREE.MeshStandardMaterial({ color: navy }));
  base.position.y = 0.09; group.add(base);
  const otaPivot = new THREE.Group(); otaPivot.position.y = 0.3; group.add(otaPivot);
  const scale = Math.max(0.6, Math.min(1.6, focalLengthMm / 1200));
  const ota = tube(1.1 * scale, 0.14, navy); otaPivot.add(ota);
  ota.rotation.x = -60 * DEG; // altitude tilt, typical viewing angle
  const eyepiece = new THREE.Object3D(); eyepiece.position.set(0, 0.14, 0); ota.add(eyepiece);
  const api = makeTelescope(group, { apertureMm, focalLengthMm });
  api.eyepiece.position.copy(eyepiece.getWorldPosition(new THREE.Vector3()));
  group.userData.setAltitude = (deg) => { ota.rotation.x = -deg * DEG; };
  group.userData.setAzimuth = (deg) => { otaPivot.rotation.y = -deg * DEG; };
  return api;
}

/** German equatorial mount refractor: the polar axis is tilted to the observing latitude. */
export function createGemRefractor({ apertureMm = 102, focalLengthMm = 1000, latitudeDeg = 38.9 } = {}) {
  const group = new THREE.Group(); group.name = 'gem-refractor';
  const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.9, 12), new THREE.MeshStandardMaterial({ color: navy }));
  pier.position.y = 0.45; group.add(pier);
  const polarAxis = new THREE.Group(); polarAxis.position.y = 0.9; polarAxis.rotation.x = (90 - latitudeDeg) * DEG;
  group.add(polarAxis);
  const dec = new THREE.Group(); polarAxis.add(dec);
  const scale = Math.max(0.5, Math.min(1.4, focalLengthMm / 1000));
  const ota = tube(0.9 * scale, 0.06, white); dec.add(ota);
  const cw = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 12), new THREE.MeshStandardMaterial({ color: brass }));
  cw.position.z = -0.45; dec.add(cw);
  const eyepiece = new THREE.Object3D(); eyepiece.position.set(0, 0.06, 0); ota.add(eyepiece);
  const api = makeTelescope(group, { apertureMm, focalLengthMm });
  api.eyepiece.position.copy(eyepiece.getWorldPosition(new THREE.Vector3()));
  group.userData.setHourAngle = (deg) => { polarAxis.rotation.y = -deg * DEG; };
  group.userData.setDeclination = (deg) => { dec.rotation.x = -(90 - deg) * DEG; };
  group.userData.polarAxis = polarAxis;
  return api;
}

/** Schmidt-Cassegrain on a fork mount (short, wide tube; fork arms either side). */
export function createSctFork({ apertureMm = 203, focalLengthMm = 2000 } = {}) {
  const group = new THREE.Group(); group.name = 'sct-fork';
  const tripod = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 3), new THREE.MeshStandardMaterial({ color: 0x333333 }));
  tripod.position.y = 0.3; group.add(tripod);
  const fork = new THREE.Group(); fork.position.y = 0.62; group.add(fork);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.1), new THREE.MeshStandardMaterial({ color: navy }));
    arm.position.set(side * 0.16, 0.15, 0); fork.add(arm);
  }
  const scale = Math.max(0.6, Math.min(1.3, apertureMm / 203));
  const otaPivot = new THREE.Group(); otaPivot.position.y = 0.3; fork.add(otaPivot);
  const ota = tube(0.45 * scale, 0.11 * scale, 0xff7a00); ota.rotation.x += -Math.PI / 2; // horizontal at rest
  otaPivot.add(ota);
  const eyepiece = new THREE.Object3D(); eyepiece.position.set(0, 0, 0.45 * scale); ota.add(eyepiece);
  const api = makeTelescope(group, { apertureMm, focalLengthMm });
  api.eyepiece.position.copy(eyepiece.getWorldPosition(new THREE.Vector3()));
  group.userData.setAltitude = (deg) => { otaPivot.rotation.x = -deg * DEG; };
  group.userData.setAzimuth = (deg) => { fork.rotation.y = -deg * DEG; };
  return api;
}

export const TELESCOPES = { dobsonian: createDobsonian, gemRefractor: createGemRefractor, sctFork: createSctFork };
