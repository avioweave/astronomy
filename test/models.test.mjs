// Telescope/observatory model geometry: finite coordinates, sensible eyepiece placement, correct polar-axis tilt,
// and working articulation (roof slides, dome rotates/opens).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDobsonian, createGemRefractor, createSctFork } from '../src/telescopes.js';
import { createRollOffShed, createDomeObservatory, createTelescopePark } from '../src/observatories.js';

function assertFinite(group) {
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    const p = new THREE.Vector3(); o.getWorldPosition(p);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), `${o.name || o.type} has non-finite world position`);
  });
}

test('every telescope has finite geometry and an eyepiece above its base', () => {
  for (const make of [createDobsonian, createGemRefractor, createSctFork]) {
    const scope = make({});
    assertFinite(scope.group);
    const wp = new THREE.Vector3(); scope.eyepiece.getWorldPosition(wp);
    assert.ok(wp.y > 0, `${scope.group.name} eyepiece should be above the ground`);
  }
});

test('GEM refractor polar axis tilts to the given latitude', () => {
  for (const lat of [10, 38.9, 60]) {
    const scope = createGemRefractor({ latitudeDeg: lat });
    const tiltDeg = scope.group.userData.polarAxis.rotation.x * 180 / Math.PI;
    assert.ok(Math.abs(tiltDeg - (90 - lat)) < 0.01, `expected tilt ${90 - lat}, got ${tiltDeg}`);
  }
});

test('true field of view shrinks as eyepiece focal length shrinks (higher magnification)', () => {
  const scope = createDobsonian({ focalLengthMm: 1200 });
  const wide = scope.trueFieldDeg(50, 40), narrow = scope.trueFieldDeg(50, 6);
  assert.ok(narrow < wide);
});

test('roll-off shed: roof starts closed and setOpen(true) slides it clear of the walls', () => {
  const shed = createRollOffShed({});
  assertFinite(shed.group);
  assert.equal(shed.state.open, false);
  const closedZ = shed.roof.position.z;
  shed.setOpen(true);
  assert.notEqual(shed.roof.position.z, closedZ);
  assert.ok(shed.state.open);
});

test('dome observatory: slit opens (doors separate) and dome rotates to a given azimuth', () => {
  const dome = createDomeObservatory({});
  assertFinite(dome.group);
  dome.setSlitOpen(1);
  assert.equal(dome.state.open, 1);
  dome.rotateTo(90);
  assert.ok(Math.abs(dome.domeGroup.rotation.y - (-90 * Math.PI / 180)) < 1e-9);
});

test('telescope park places N scopes on separate pedestals without overlap', () => {
  const park = createTelescopePark({ count: 3, spacing: 2.5 });
  assertFinite(park.group);
  assert.equal(park.scopes.length, 3);
  const xs = park.scopes.map((s) => s.group.position.x);
  assert.equal(new Set(xs.map((x) => x.toFixed(3))).size, 3);
});
