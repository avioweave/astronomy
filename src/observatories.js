// Simple observatory structures: a roll-off-roof shed, a small dome with a rotating slit, and a park group of
// public telescope props. Geometry is primitive-based (sheds/domes are common secondary structures, not sculpted
// aircraft-grade silhouettes), focused on correct proportions and working articulation (roof slides off, dome spins
// and the slit opens).
import * as THREE from 'three';
import { createDobsonian, createSctFork } from './telescopes.js';

const DEG = Math.PI / 180;

/** A small roll-off-roof observatory shed on a treeless hill clearing. */
export function createRollOffShed({ width = 2.4, depth = 2.4, wallHeight = 1.8 } = {}) {
  const group = new THREE.Group(); group.name = 'roll-off-shed';
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x8a6f52, roughness: 0.9 });
  const walls = new THREE.Mesh(new THREE.BoxGeometry(width, wallHeight, depth), wallMat);
  walls.position.y = wallHeight / 2; group.add(walls);
  const roof = new THREE.Group(); roof.name = 'roof';
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.6, metalness: 0.2 });
  const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(width * 1.05, 0.12, depth * 1.05), roofMat);
  roofMesh.position.y = wallHeight + 0.06; roof.add(roofMesh); group.add(roof);
  const rails = [-1, 1].map((side) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(width * 2.2, 0.03, 0.06), new THREE.MeshStandardMaterial({ color: 0x333333 }));
    rail.position.set(0, wallHeight + 0.02, side * depth / 2); return rail;
  });
  group.add(...rails);
  const scope = createDobsonian({});
  scope.group.position.y = 0; group.add(scope.group);
  const rolled = { open: false };
  function setOpen(open) { rolled.open = open; roof.position.z = open ? depth * 1.3 : 0; }
  setOpen(false);
  return { group, roof, scope, setOpen, state: rolled };
}

/** A small dome observatory: cylindrical base, hemispherical dome that rotates, with a slit that opens. */
export function createDomeObservatory({ radius = 1.6, wallHeight = 1.6 } = {}) {
  const group = new THREE.Group(); group.name = 'dome-observatory';
  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, wallHeight, 24), new THREE.MeshStandardMaterial({ color: 0xcfcfcf, roughness: 0.8 }));
  base.position.y = wallHeight / 2; group.add(base);
  const domeGroup = new THREE.Group(); domeGroup.name = 'dome'; domeGroup.position.y = wallHeight; group.add(domeGroup);
  const domeShell = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.02, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.5, side: THREE.DoubleSide }),
  );
  domeGroup.add(domeShell);
  const slitDoors = [-1, 1].map((side) => {
    const door = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.03, 12, 16, -0.08, 0.16, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x2b2b2b, side: THREE.DoubleSide }),
    );
    door.position.x = side * radius * 0.5 * 0; // doors slide along local x when opened
    door.userData.homeX = side * 0; door.userData.side = side;
    return door;
  });
  slitDoors.forEach((d) => domeGroup.add(d));
  const scope = createSctFork({});
  scope.group.position.y = wallHeight * 0.05; group.add(scope.group);
  const slitState = { open: 0 };
  function setSlitOpen(fraction) { slitState.open = fraction; slitDoors.forEach((d) => { d.position.x = d.userData.side * radius * 0.6 * fraction; }); }
  function rotateTo(azDeg) { domeGroup.rotation.y = -azDeg * DEG; }
  setSlitOpen(0);
  return { group, domeGroup, scope, setSlitOpen, rotateTo, state: slitState };
}

/** A park group: a few public telescope props on pedestals (coin-op style, fixed, non-tracking). */
export function createTelescopePark({ count = 3, spacing = 2.5 } = {}) {
  const group = new THREE.Group(); group.name = 'telescope-park';
  const scopes = [];
  for (let i = 0; i < count; i++) {
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.1, 12), new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.4, roughness: 0.6 }));
    pedestal.position.set((i - (count - 1) / 2) * spacing, 0.55, 0);
    const scope = createDobsonian({ apertureMm: 150, focalLengthMm: 750 });
    scope.group.scale.setScalar(0.7);
    scope.group.position.copy(pedestal.position).setY(1.1);
    group.add(pedestal, scope.group);
    scopes.push(scope);
  }
  return { group, scopes };
}

export const OBSERVATORIES = { rollOffShed: createRollOffShed, dome: createDomeObservatory, park: createTelescopePark };
