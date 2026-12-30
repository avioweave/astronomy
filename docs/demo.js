// AvioWeave Astronomy demo: OrbitControls look-around sky viewer with time/place/event controls.
// Exposes window.demo = { pause, resume, advance, set, look } for headless tests.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  createSky, loadSkyTextures, KFRR, TLE, allSatellitePositions, nextPass, SHOWERS,
} from '../src/index.js';

const canvas = document.getElementById('scene');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); }
catch (e) { document.querySelector('.nogl').hidden = false; throw e; }
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setSize(window.innerWidth, window.innerHeight);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 20000);
camera.position.set(0, 1.7, 0.01);
const scene = new THREE.Scene();

const sky = createSky({ radius: 5000, bortle: 4 });
scene.add(sky.group);
loadSkyTextures(sky, THREE, { moonUrl: 'textures/moon-1k.jpg' });
// Milky Way background texture (baked jpg)
new THREE.TextureLoader().load('textures/milkyway.jpg', (tex) => {
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping;
  sky.objects.dome.material.uniforms.milkyway.value = tex;
});

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.7 + Math.sin(0.3), -1);
controls.enablePan = false; controls.minDistance = 0.01; controls.maxDistance = 0.1;
controls.update();

const PLACES = { kfrr: KFRR, eq: { lat: 0, lon: 0, elevation: 0, name: 'Equator' }, north: { lat: 69, lon: 20, elevation: 0, name: 'Arctic' } };

let clockRunning = true, speedSteps = [1, 10, 60, 600, 3600, 1, 3600 * 24, 3600 * 24 * 7, 3600 * 24 * 30, 3600 * 24 * 365];
let simTime = new Date();
let speedIndex = 5; // index into speedSteps where value 0 maps to real-time (1x)
function speedSecondsPerTick(uiValue) { return [0.1, 0.5, 1, 5, 30][Math.max(0, uiValue)] ?? 1 * [1, 60, 600, 3600, 86400][Math.min(4, Math.max(0, uiValue))]; }

const ui = {
  time: document.getElementById('time'), speed: document.getElementById('speed'), nowBtn: document.getElementById('nowBtn'),
  place: document.getElementById('place'), bortle: document.getElementById('bortle'), showLines: document.getElementById('showLines'),
  showAsterisms: document.getElementById('showAsterisms'), showSats: document.getElementById('showSats'), event: document.getElementById('event'),
  stats: document.getElementById('stats'),
};
function setTimeInput(d) { ui.time.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
setTimeInput(simTime);
ui.time.addEventListener('change', () => { simTime = new Date(ui.time.value); });
ui.nowBtn.addEventListener('click', () => { simTime = new Date(); setTimeInput(simTime); });
ui.place.addEventListener('change', () => sky.setObserver(PLACES[ui.place.value]));
ui.bortle.addEventListener('input', () => sky.set({ bortle: Number(ui.bortle.value) }));
ui.showLines.addEventListener('change', () => { sky.objects.constLines.visible = ui.showLines.checked; });
ui.showAsterisms.addEventListener('change', () => { sky.objects.asterismLines.visible = ui.showAsterisms.checked; });
sky.objects.asterismLines.visible = false;
ui.event.addEventListener('change', () => applyEvent(ui.event.value));
sky.setObserver(KFRR);

function applyEvent(name) {
  const set = (d, place) => { simTime = d; setTimeInput(simTime); if (place) sky.setObserver(place); };
  if (name === 'eclipse2024') set(new Date('2024-04-08T18:10:00Z'), { lat: 25.3, lon: -104.1, elevation: 2200, name: 'Durango, Mexico' });
  else if (name === 'eclipse2026') set(new Date('2026-08-12T17:40:00Z'), { lat: 65.2, lon: -25.2, elevation: 0, name: 'Iceland' });
  else if (name === 'lunar2025') set(new Date('2025-03-14T06:55:00Z'), KFRR);
  else if (name === 'perseids') set(new Date('2026-08-13T02:04:00Z'), KFRR);
  else if (name === 'aurora') { set(new Date('2024-05-10T22:00:00Z'), { lat: 45, lon: -93, elevation: 300, name: 'Minnesota' }); sky.set({ aurora: { kp: 9 } }); }
  else if (name === 'iss') { set(new Date(), KFRR); ui.showSats.checked = true; }
  else if (name === 'telescope') { set(new Date(), KFRR); camera.fov = 2; camera.updateProjectionMatrix(); }
}

const clock = new THREE.Timer();
function frame() {
  clock.update();
  const dt = clock.getDelta();
  if (clockRunning) {
    const stepsPerSec = [0.0166, 1, 10, 60, 1800, 86400 / 24][Number(ui.speed.value) + 2] ?? 1;
    simTime = new Date(simTime.getTime() + dt * stepsPerSec * 1000);
  }
  sky.setTime(simTime);
  sky.update();
  sky.maybeSpawnMeteor(dt);
  sky.fadeMeteors();
  if (ui.showSats.checked) {
    const list = allSatellitePositions(TLE, simTime, sky.state.observer).map((s) => ({ ...s, az: s.az, alt: s.alt }));
    sky.setSatellites(list);
  } else sky.setSatellites([]);
  controls.target.copy(camera.position).add(new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion));
  renderer.render(scene, camera);
  ui.stats.textContent = `${simTime.toISOString().slice(0, 19)} UT  bortle ${sky.state.bortle}  meteor/hr ${(sky.state.meteorRate || 0).toFixed(1)}`;
}
renderer.setAnimationLoop(frame);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- test API ----
window.demo = {
  pause() { clockRunning = false; },
  resume() { clockRunning = true; },
  advance(seconds, stepSeconds = 60) {
    const n = Math.max(1, Math.round(seconds / stepSeconds));
    for (let i = 0; i < n; i++) {
      simTime = new Date(simTime.getTime() + stepSeconds * 1000);
      sky.setTime(simTime); sky.update();
    }
    renderer.render(scene, camera);
  },
  set({ time, place, bortle, event: ev } = {}) {
    if (time) { simTime = new Date(time); setTimeInput(simTime); }
    if (place) sky.setObserver(PLACES[place] || place);
    if (bortle != null) sky.set({ bortle });
    if (ev) applyEvent(ev);
    sky.setTime(simTime); sky.update(); renderer.render(scene, camera);
  },
  look(az, alt) {
    const d = new THREE.Vector3(Math.sin(az * Math.PI / 180) * Math.cos(alt * Math.PI / 180), Math.sin(alt * Math.PI / 180), -Math.cos(az * Math.PI / 180) * Math.cos(alt * Math.PI / 180));
    camera.lookAt(camera.position.clone().add(d));
    renderer.render(scene, camera);
  },
  sky, camera, renderer, SHOWERS, nextPass,
};
