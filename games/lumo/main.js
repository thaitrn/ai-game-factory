// LUMO — tiny-planet collect & dodge. Three.js r160 (vendored). Stylized low-poly golden-hour look.
// Gameplay placement is seeded (mulberry32) — deterministic given ?seed=.
import * as THREE from 'three';
import { EffectComposer } from './vendor/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/postprocessing/OutputPass.js';

// ---------- deterministic rng ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const params = new URLSearchParams(location.search);
const SEED = parseInt(params.get('seed') || '2026', 10) >>> 0;
const rng = mulberry32(SEED ^ 0x9e3779b9);

// ---------- terrain height model (shared by mesh + player projection) ----------
const R0 = 20;
function heightAt(n) { // n = normalized direction
  return 1.15 * Math.sin(n.x * 2.1 + 1.3) * Math.sin(n.y * 1.7 - 0.8) * Math.sin(n.z * 2.4 + 0.5)
       + 0.55 * Math.sin(n.x * 4.3 + 0.2) * Math.sin(n.y * 3.9 + 2.0) * Math.sin(n.z * 4.1 + 1.1)
       + 0.22 * Math.sin(n.x * 8.2 + 0.7) * Math.sin(n.y * 7.3 - 1.1) * Math.sin(n.z * 8.9 + 2.6);
}
function radiusAt(n) { return R0 + heightAt(n); }
function elevationAt(n) { return heightAt(n); }

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xeccba6, 46, 205);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 400);
camera.position.set(0, 8, 42);

// ---------- lights (golden hour) ----------
const sun = new THREE.DirectionalLight(0xffc078, 4.6);
sun.position.set(64, 15, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34;
sun.shadow.camera.far = 160;
sun.shadow.bias = -0.0004;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xbcd8ff, 0x4a3a28, 1.15));
scene.add(new THREE.AmbientLight(0x1a2438, 0.35));
const rim = new THREE.DirectionalLight(0x8fb8ff, 0.5);
rim.position.set(-40, 22, -28);
scene.add(rim);

// ---------- sky dome (gradient shader) ----------
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(220, 24, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      top: { value: new THREE.Color(0x1c3a6e) },
      mid: { value: new THREE.Color(0x7fa8d9) },
      bot: { value: new THREE.Color(0xffd2a1) }
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      void main(){ float h = normalize(vP).y; vec3 c = h > 0.15 ? mix(mid, top, smoothstep(0.15, 0.75, h)) : mix(bot, mid, smoothstep(-0.25, 0.15, h)); gl_FragColor = vec4(c, 1.0); }`
  })
);
scene.add(sky);

// ---------- planet ----------
const planetGroup = new THREE.Group();
scene.add(planetGroup);
{
  const geo = new THREE.IcosahedronGeometry(R0, 5).toNonIndexed();
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    // displace each triangle's 3 verts by the same amount -> true flat shading
    v.fromBufferAttribute(pos, i).normalize();
    const h = heightAt(v);
    const jitter = 0.015;
    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      v.fromBufferAttribute(pos, idx).normalize();
      const r = R0 + h + (Math.random() - 0.5) * jitter;
      pos.setXYZ(idx, v.x * r, v.y * r, v.z * r);
    }
    const e = h;
    if (e < -0.55) col.set(0xd9c48a);          // beaches
    else if (e < 0.95) col.set(0x74b95c);      // grass
    else if (e < 1.7) col.set(0x8a7f6a);       // rock
    else col.set(0xf2f5f7);                    // snow
    const shade = 0.92 + Math.random() * 0.16;
    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = col.r * shade;
      colors[(i + k) * 3 + 1] = col.g * shade;
      colors[(i + k) * 3 + 2] = col.b * shade;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const planet = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true }));
  planet.receiveShadow = true;
  planet.castShadow = true;
  planetGroup.add(planet);
}

// ---------- flora & rocks (instanced) ----------
const up = new THREE.Vector3(0, 1, 0);
const q = new THREE.Quaternion();
function surfacePoint(rngFn, minE, maxE) {
  for (let tries = 0; tries < 40; tries++) {
    const n = new THREE.Vector3(rngFn() * 2 - 1, rngFn() * 2 - 1, rngFn() * 2 - 1);
    if (n.lengthSq() < 0.05 || n.lengthSq() > 1) continue;
    n.normalize();
    const e = elevationAt(n);
    if (e >= minE && e <= maxE) return n;
  }
  return new THREE.Vector3(0, 1, 0);
}
{
  const COUNT = 110;
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.2, 1.1, 5);
  const leafGeo = new THREE.ConeGeometry(0.85, 2.1, 6);
  const leafGeo2 = new THREE.ConeGeometry(0.62, 1.6, 6);
  const trunk = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 1, flatShading: true }), COUNT);
  const leaf = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: 0x3d8f4e, roughness: 0.9, flatShading: true }), COUNT);
  const leaf2 = new THREE.InstancedMesh(leafGeo2, new THREE.MeshStandardMaterial({ color: 0x4da35c, roughness: 0.9, flatShading: true }), COUNT);
  trunk.castShadow = leaf.castShadow = leaf2.castShadow = true;
  const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3();
  let placed = 0;
  while (placed < COUNT) {
    const n = surfacePoint(rng, 0.05, 1.35);
    const r = radiusAt(n);
    const s = 0.75 + rng() * 0.8;
    qq.setFromUnitVectors(up, n);
    const base = new THREE.Vector3(n.x * r, n.y * r, n.z * r);
    m.compose(base, qq, sc.set(s, s, s));
    trunk.setMatrixAt(placed, m);
    const tip = base.clone().add(n.clone().multiplyScalar(1.05 * s));
    m.compose(tip, qq, sc.set(s, s, s));
    leaf.setMatrixAt(placed, m);
    const tip2 = base.clone().add(n.clone().multiplyScalar(2.0 * s));
    m.compose(tip2, qq, sc.set(s, s, s));
    leaf2.setMatrixAt(placed, m);
    placed++;
  }
  planetGroup.add(trunk, leaf, leaf2);
}
{
  const COUNT = 26;
  const rockGeo = new THREE.DodecahedronGeometry(0.7);
  const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x8d8577, roughness: 1, flatShading: true }), COUNT);
  rocks.castShadow = rocks.receiveShadow = true;
  const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3(), e = new THREE.Euler();
  for (let i = 0; i < COUNT; i++) {
    const n = surfacePoint(rng, -0.6, 2.2);
    const r = radiusAt(n) + 0.1;
    qq.setFromEuler(e.set(rng() * 3, rng() * 3, rng() * 3));
    const s = 0.5 + rng() * 1.1;
    m.compose(new THREE.Vector3(n.x * r, n.y * r, n.z * r), qq, sc.set(s, s, s));
    rocks.setMatrixAt(i, m);
  }
  planetGroup.add(rocks);
}
// grass blades hint: small cones scattered on grass
{
  const COUNT = 220;
  const g = new THREE.ConeGeometry(0.09, 0.5, 4);
  const blades = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x8fd07a, roughness: 1, flatShading: true }), COUNT);
  const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3();
  for (let i = 0; i < COUNT; i++) {
    const n = surfacePoint(rng, -0.3, 0.9);
    const r = radiusAt(n);
    qq.setFromUnitVectors(up, n);
    m.compose(new THREE.Vector3(n.x * r, n.y * r, n.z * r), qq, sc.set(1, 0.8 + rng(), 1));
    blades.setMatrixAt(i, m);
  }
  planetGroup.add(blades);
}

// ---------- clouds (low-poly puffs orbiting) ----------
const cloudGroup = new THREE.Group();
scene.add(cloudGroup);
{
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const puff = new THREE.Group();
    const n = new THREE.Vector3(rng() * 2 - 1, (rng() * 2 - 1) * 0.5, rng() * 2 - 1).normalize();
    const r = 46 + rng() * 26;
    for (let k = 0; k < 3 + (rng() * 3 | 0); k++) {
      const s = 1.4 + rng() * 2.4;
      const box = new THREE.Mesh(new THREE.BoxGeometry(s * 1.6, s * 0.7, s), mat);
      box.position.set((rng() - 0.5) * 3.4, (rng() - 0.5) * 1.2, (rng() - 0.5) * 2.2);
      puff.add(box);
    }
    puff.position.copy(n.multiplyScalar(r));
    puff.userData.axis = n.clone().normalize();
    puff.userData.speed = 0.008 + rng() * 0.01;
    puff.userData.spin = new THREE.Quaternion();
    cloudGroup.add(puff);
  }
}

// ---------- fireflies + zenith stars ----------
const fireflyGeo = new THREE.BufferGeometry();
{
  const N = 90, arr = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const n = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(R0 + 2.5 + Math.random() * 9);
    arr[i * 3] = n.x; arr[i * 3 + 1] = n.y; arr[i * 3 + 2] = n.z;
  }
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
}
const fireflyTexCanvas = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(220,255,190,1)');
    gr.addColorStop(1, 'rgba(220,255,190,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  })();
  const fireflies = new THREE.Points(fireflyGeo, new THREE.PointsMaterial({
    map: fireflyTexCanvas, color: 0xd6ffb0, size: 0.9, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
  }));
planetGroup.add(fireflies);

{
  const N = 350, arr = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const n = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 1.2, Math.random() * 2 - 1).normalize().multiplyScalar(205);
    arr[i * 3] = n.x; arr[i * 3 + 1] = n.y; arr[i * 3 + 2] = n.z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.8, fog: false }));
  scene.add(stars);
}

// ---------- player (hover-bot) ----------
const player = {
  pos: new THREE.Vector3(0, 1, 0).normalize().multiplyScalar(radiusAt(new THREE.Vector3(0, 1, 0))),
  heading: new THREE.Vector3(1, 0, 0),
  jumpV: 0, grounded: true, invuln: 0
};
const bot = new THREE.Group();
{
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf2f6fa, roughness: 0.35, metalness: 0.1, emissive: 0x9fb8cc, emissiveIntensity: 0.35 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 16), bodyMat);
  body.castShadow = true;
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), new THREE.MeshStandardMaterial({ color: 0x14263c, roughness: 0.15, metalness: 0.4 }));
  visor.position.set(0.28, 0.16, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 10, 28), new THREE.MeshStandardMaterial({ color: 0x8ff7e2, emissive: 0x2fbfae, emissiveIntensity: 2.8, roughness: 0.4 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.42;
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0xf2f6fa }));
  antenna.position.y = 0.75;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffb703, emissiveIntensity: 1.6 }));
  tip.position.y = 1.02;
  const glow = new THREE.PointLight(0x8ff7e2, 6, 9);
  glow.position.y = -0.3;
  bot.add(body, visor, ring, antenna, tip, glow);
}
scene.add(bot);
const botGlowRing = new THREE.Mesh(
  new THREE.RingGeometry(0.5, 0.95, 26),
  new THREE.MeshBasicMaterial({ color: 0x8ff7e2, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false })
);
scene.add(botGlowRing);

// player halo light on ground
const halo = new THREE.Mesh(
  new THREE.RingGeometry(0.7, 1.25, 30),
  new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })
);
scene.add(halo);

// ---------- crystals ----------
const CRYSTALS_PER_WAVE = 12;
const crystalGroup = new THREE.Group();
scene.add(crystalGroup);
const crystalMat = new THREE.MeshStandardMaterial({ color: 0x9ff7e6, emissive: 0x37d6c0, emissiveIntensity: 1.4, roughness: 0.2, flatShading: true });
  const haloTexCanvas = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(160,255,236,0.95)');
    gr.addColorStop(0.4, 'rgba(120,240,220,0.35)');
    gr.addColorStop(1, 'rgba(120,240,220,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const haloMat = new THREE.SpriteMaterial({ map: haloTexCanvas, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
let crystals = [];
function spawnCrystals(wave) {
  for (const c of crystals) crystalGroup.remove(c.mesh);
  crystals = [];
  const n = CRYSTALS_PER_WAVE + wave * 2;
  for (let i = 0; i < n; i++) {
    const n3 = surfacePoint(rng, -0.6, 2.4);
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), crystalMat.clone());
    const haloSpr = new THREE.Sprite(haloMat);
    haloSpr.scale.setScalar(3.2);
    mesh.add(haloSpr);
    const base = n3.clone().multiplyScalar(radiusAt(n3) + 1.9);
    mesh.position.copy(base);
    mesh.castShadow = true;
    crystalGroup.add(mesh);
    crystals.push({ mesh, base, phase: rng() * 6.28, got: false });
  }
  document.getElementById('gemLabel').textContent = '◆ 0 / ' + n;
  return n;
}

// ---------- boulders (rolling hazards) ----------
const boulderGroup = new THREE.Group();
scene.add(boulderGroup);
let boulders = [];
function spawnBoulders(wave) {
  for (const b of boulders) boulderGroup.remove(b.mesh);
  boulders = [];
  const count = 2 + wave;
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.6, 1),
      new THREE.MeshStandardMaterial({ color: 0x9a8f7a, roughness: 1, flatShading: true })
    );
    mesh.castShadow = true;
    const axis = new THREE.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).normalize();
    const start = new THREE.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).normalize();
    const speed = (0.25 + rng() * 0.18) * (1 + wave * 0.13);
    const orbitR = radiusAt(start) + 2.0;
    boulderGroup.add(mesh);
    boulders.push({ mesh, axis, dir: start.clone().normalize(), angle: rng() * 6.28, speed, orbitR });
  }
}

// ---------- game state ----------
const hud = {
  gem: document.getElementById('gemLabel'),
  wave: document.getElementById('waveLabel'),
  time: document.getElementById('timeLabel'),
  toast: document.getElementById('toast'),
  flash: document.getElementById('flash'),
  start: document.getElementById('start')
};
let wave = 1, collected = 0, total = 0, started = false, elapsed = 0, toastT = 0;
function toast(text) {
  hud.toast.textContent = text;
  hud.toast.style.opacity = 1;
  toastT = 1.6;
}
function startWave() {
  total = spawnCrystals(wave);
  spawnBoulders(wave);
  collected = 0;
  hud.gem.textContent = '◆ 0 / ' + total;
  hud.wave.textContent = 'WAVE ' + wave;
}
function collect(c) {
  c.got = true;
  crystalGroup.remove(c.mesh);
  collected++;
  hud.gem.textContent = '◆ ' + collected + ' / ' + total;
  if (collected >= total) {
    wave++;
    toast('WAVE ' + wave);
    hud.wave.textContent = 'WAVE ' + wave;
    setTimeout(() => { startWave(); }, 600);
  } else {
    toast(collected + ' / ' + total);
    toastT = 0.7;
  }
}

// ---------- input ----------
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
hud.start.addEventListener('click', () => {
  if (started) return;
  started = true;
  hud.start.style.display = 'none';
  startWave();
  toast('GO');
});

// ---------- audio (tiny, procedural, optional) ----------
let audioCtx = null;
function blip(freq, dur, type, gain) {
  if (!audioCtx) return;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(gain || 0.08, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
  o.connect(g).connect(audioCtx.destination);
  o.start(); o.stop(audioCtx.currentTime + dur);
}
hud.start.addEventListener('click', () => {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
});

// ---------- main loop ----------
const clock = new THREE.Clock();
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), upv = new THREE.Vector3();
let camDir = new THREE.Vector3(0, 0, -1);
let flashT = 0;

function playerRadius() {
  const n = tmp.copy(player.pos).normalize();
  return radiusAt(n) + 1.0;
}

function tick() {
  const dt = Math.min(0.05, clock.getDelta());
  elapsed += started ? dt : 0;
  const mm = Math.floor(elapsed / 60), ss = Math.floor(elapsed % 60);
  hud.time.textContent = mm + ':' + String(ss).padStart(2, '0');
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) hud.toast.style.opacity = 0; }
  if (flashT > 0) { flashT -= dt; hud.flash.style.opacity = Math.max(0, flashT / 0.5); }

  // clouds drift
  for (const c of cloudGroup.children) {
    c.position.applyAxisAngle(c.userData.axis, c.userData.speed * dt);
    c.quaternion.setFromUnitVectors(up, c.position.clone().normalize());
  }

  if (started) {
    // input -> tangent wish dir (camera relative)
    const nUp = tmp.copy(player.pos).normalize();
    const fwd = player.heading.clone().sub(nUp.clone().multiplyScalar(player.heading.dot(nUp))).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, nUp).normalize();
    const wish = new THREE.Vector3();
    if (keys.KeyW || keys.ArrowUp) wish.add(fwd);
    if (keys.KeyS || keys.ArrowDown) wish.sub(fwd);
    if (keys.KeyD || keys.ArrowRight) wish.add(right);
    if (keys.KeyA || keys.ArrowLeft) wish.sub(right);
    const speed = 13;
    if (wish.lengthSq() > 0) {
      wish.normalize();
      player.heading.copy(wish);
      player.pos.add(wish.multiplyScalar(speed * dt));
    }
    // jump
    if ((keys.Space) && player.grounded) { player.jumpV = 10.5; player.grounded = false; blip(520, 0.12, 'sine', 0.05); }
    if (!player.grounded) {
      player.jumpV -= 24 * dt;
      player.pos.add(nUp.clone().multiplyScalar(player.jumpV * dt));
    }
    // re-project to surface
    const n = tmp.copy(player.pos).normalize();
    const ground = radiusAt(n);
    if (player.grounded || player.jumpV <= 0) {
      const target = ground + (player.grounded ? 1.0 : 0.4);
      if (player.pos.length() <= target + 0.02) {
        player.pos.setLength(target);
        player.jumpV = 0;
        if (!player.grounded) { player.grounded = true; blip(240, 0.06, 'sine', 0.03); }
      } else if (player.grounded) {
        player.pos.setLength(Math.max(player.pos.length() - 14 * dt, target));
        if (player.pos.length() <= target + 0.05) player.pos.setLength(target);
      }
    }
    if (player.pos.length() < ground + 0.9) { player.pos.setLength(ground + 1.0); player.grounded = true; player.jumpV = 0; }
    if (player.invuln > 0) player.invuln -= dt;

    // orient + place bot
    const hh = player.heading.clone().sub(nUp.clone().multiplyScalar(player.heading.dot(nUp))).normalize();
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), hh.clone().negate(), n);
    bot.quaternion.setFromRotationMatrix(m);
    const hover = 0.85 + Math.sin(elapsed * 4) * 0.08;
    bot.position.copy(player.pos).add(nUp.clone().multiplyScalar(hover));
    botGlowRing.position.copy(player.pos).add(nUp.clone().multiplyScalar(0.12));
    botGlowRing.quaternion.setFromUnitVectors(up, nUp);
    halo.position.copy(player.pos).add(nUp.clone().multiplyScalar(0.15));
    halo.quaternion.setFromUnitVectors(up, nUp);

    // crystals: bob + collect
    for (const c of crystals) {
      if (c.got) continue;
      c.mesh.rotation.y += dt * 2;
      c.mesh.position.copy(c.base);
      c.mesh.position.y += Math.sin(elapsed * 2.5 + c.phase) * 0.25;
      if (player.pos.distanceTo(c.mesh.position) < 2.3) {
        collect(c);
        blip(880, 0.15, 'triangle', 0.06);
        burst(c.mesh.position);
      }
    }

    // boulders roll + collide
    for (const b of boulders) {
      b.angle += b.speed * dt;
      const q2 = new THREE.Quaternion().setFromAxisAngle(b.axis, b.angle);
      const p3 = b.dir.clone().applyQuaternion(q2).normalize().multiplyScalar(b.orbitR);
      b.mesh.position.copy(p3);
      b.mesh.rotation.x += dt * b.speed * 3;
      b.mesh.rotation.z += dt * b.speed * 2;
      if (player.invuln <= 0 && player.pos.distanceTo(p3) < 2.6) {
        // knockback away from boulder
        const away = player.pos.clone().sub(p3).normalize();
        player.heading.copy(away.sub(nUp.clone().multiplyScalar(away.dot(nUp))).normalize());
        player.pos.add(player.heading.clone().multiplyScalar(2.4));
        player.invuln = 1.2;
        flashT = 0.5;
        blip(160, 0.2, 'sawtooth', 0.06);
      }
    }
  }

  // camera follow
  const nUp2 = tmp2.copy(player.pos).normalize();
  const back = player.heading.clone().sub(nUp2.clone().multiplyScalar(player.heading.dot(nUp2))).normalize();
  const desired = player.pos.clone()
    .add(nUp2.clone().multiplyScalar(7.0))
    .add(back.clone().multiplyScalar(-13.0));
  camera.position.lerp(desired, 1 - Math.pow(0.002, dt));
  camera.up.copy(nUp2);
  camera.lookAt(player.pos.clone().add(nUp2.clone().multiplyScalar(1.6)));

  fireflies.rotation.y += dt * 0.03;
  composer.render();
  requestAnimationFrame(tick);
}
function burst(pos) {
  const geo = new THREE.SphereGeometry(0.12, 6, 5);
  const mat = new THREE.MeshBasicMaterial({ color: 0xaef7ff });
  for (let i = 0; i < 10; i++) {
    const p = new THREE.Mesh(geo, mat);
    p.position.copy(pos);
    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 5);
    p.userData.v = v;
    scene.add(p);
    burstParts.push({ mesh: p, life: 0.5 });
  }
}
const burstParts = [];
setInterval(() => {
  for (let i = burstParts.length - 1; i >= 0; i--) {
    const b = burstParts[i];
    b.life -= 0.05;
    b.mesh.position.add(b.mesh.userData.v.clone().multiplyScalar(0.05));
    b.mesh.scale.setScalar(Math.max(0.01, b.life * 2));
    if (b.life <= 0) { scene.remove(b.mesh); burstParts.splice(i, 1); }
  }
}, 50);


addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.55, 0.8);
composer.addPass(bloom);
composer.addPass(new OutputPass());

tick();
