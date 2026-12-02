import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const Share = window.SceneShare;
const canvas = document.getElementById('view');
const fail = document.getElementById('fail');
const savedEl = document.getElementById('saved');
const statusEl = document.getElementById('status');
const figuresEl = document.getElementById('figures');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const STAGE_LABEL = { neon: 'Neon grid', wood: 'Wood stage', void: 'Void' };
const LIGHT_LABEL = { warm: 'Warm', cool: 'Cool', night: 'Night', spot: 'Spot' };
const MOTION_LABEL = { idle: 'Idle sway', bounce: 'Bounce', spin: 'Spin', wave: 'Wave' };
const CLOTH_LABEL = { scarf: 'Scarf', ponytail: 'Ponytail' };

let state = loadState();
const world = {
  renderer: null,
  scene: null,
  camera: null,
  controls: null,
  composer: null,
  bloom: null,
  stageRoot: null,
  lightRoot: null,
  figureRoot: null,
  clothRoot: null,
  particles: null,
  clock: null,
};

function loadState() {
  const fromHash = Share.decodeHash(location.hash);
  if (fromHash) return fromHash;
  let stored = null;
  try { stored = Share.loadLocal(window.localStorage); } catch (err) { stored = null; }
  return stored || Share.defaultState();
}

function persist(opts) {
  let ok = false;
  try { ok = Share.saveLocal(window.localStorage, state); } catch (err) { ok = false; }
  savedEl.hidden = false;
  savedEl.textContent = ok ? 'Saved locally' : 'This browser blocked local save';
  if (!opts || opts.hash !== false) {
    const hash = Share.encodeHash(state);
    if (location.hash.replace(/^#/, '') !== hash) history.replaceState(null, '', '#' + hash);
  }
}

function findGroup(id) {
  if (!world.figureRoot) return null;
  return world.figureRoot.children.find(function (group) { return group.userData.id === id; });
}

function lighten(hex) {
  const color = new THREE.Color(hex);
  color.lerp(new THREE.Color('#fff4ea'), 0.42);
  return color;
}

function darken(hex) {
  const color = new THREE.Color(hex);
  color.lerp(new THREE.Color('#1a120c'), 0.45);
  return color;
}

function disposeNode(node) {
  const geometries = new Set();
  const materials = new Set();
  node.traverse(function (obj) {
    if (obj.geometry) geometries.add(obj.geometry);
    const list = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
    list.forEach(function (material) { materials.add(material); });
  });
  geometries.forEach(function (geometry) { geometry.dispose(); });
  materials.forEach(function (material) {
    if (material.map) material.map.dispose();
    material.dispose();
  });
}

function clearRoot(root) {
  const children = root.children.slice();
  children.forEach(function (child) {
    root.remove(child);
    disposeNode(child);
  });
}

function woodTexture() {
  const plate = document.createElement('canvas');
  plate.width = 256;
  plate.height = 256;
  const ctx = plate.getContext('2d');
  ctx.fillStyle = '#8d5b34';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? '#7a4e2c' : '#8d5c38';
    ctx.fillRect(0, y, 256, 30);
    ctx.strokeStyle = 'rgba(48, 24, 10, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, y + 29.5);
    ctx.lineTo(256, y + 29.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 220, 180, 0.15)';
    ctx.beginPath();
    ctx.moveTo(12, y + 8);
    ctx.bezierCurveTo(80, y + 4, 140, y + 16, 250, y + 7);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(plate);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStage(name) {
  clearRoot(world.stageRoot);
  const scene = world.scene;
  if (name === 'wood') {
    scene.background = new THREE.Color('#1a120e');
    scene.fog = new THREE.Fog('#1a120e', 12, 28);
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(12, 0.18, 8),
      new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.78, metalness: 0.02 })
    );
    floor.position.y = -0.09;
    floor.receiveShadow = true;
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 5),
      new THREE.MeshStandardMaterial({ color: '#3a2418', roughness: 0.9 })
    );
    back.position.set(0, 2.2, -4);
    const curtainGeo = new THREE.BoxGeometry(0.35, 4.2, 8);
    const curtainMat = new THREE.MeshStandardMaterial({ color: '#6e2430', roughness: 0.7 });
    const left = new THREE.Mesh(curtainGeo, curtainMat);
    left.position.set(-5.8, 2, 0);
    const right = new THREE.Mesh(curtainGeo, curtainMat);
    right.position.set(5.8, 2, 0);
    world.stageRoot.add(floor, back, left, right);
    return;
  }
  if (name === 'void') {
    scene.background = new THREE.Color('#09080f');
    scene.fog = new THREE.FogExp2('#1a1030', 0.08);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 1.72, 64),
      new THREE.MeshBasicMaterial({ color: '#c9b6ff', side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 48),
      new THREE.MeshStandardMaterial({ color: '#120e1c', roughness: 1 })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.receiveShadow = true;
    world.stageRoot.add(disc, ring);
    return;
  }
  scene.background = new THREE.Color('#0e1322');
  scene.fog = new THREE.Fog('#0e1322', 14, 32);
  const grid = new THREE.GridHelper(16, 16, 0x7ef0e4, 0x2a3a62);
  grid.position.y = 0.005;
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(9, 48),
    new THREE.MeshStandardMaterial({ color: '#12182c', roughness: 0.92, metalness: 0.08 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(6.2, 6.28, 80),
    new THREE.MeshBasicMaterial({ color: '#9af6ff', side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  world.stageRoot.add(floor, grid, ring);
}

function buildLights(name) {
  clearRoot(world.lightRoot);
  const amb = new THREE.AmbientLight('#ffffff', 0.35);
  world.lightRoot.add(amb);
  if (name === 'warm') {
    amb.color.set('#ffe4c4');
    amb.intensity = 0.55;
    const sun = new THREE.DirectionalLight('#fff1dc', 2.2);
    sun.position.set(4, 7, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 24;
    sun.shadow.camera.left = -8;
    sun.shadow.camera.right = 8;
    sun.shadow.camera.top = 8;
    sun.shadow.camera.bottom = -8;
    world.lightRoot.add(sun);
    const fill = new THREE.DirectionalLight('#f0c8a0', 0.45);
    fill.position.set(-4, 3, -2);
    world.lightRoot.add(fill);
    return;
  }
  if (name === 'cool') {
    amb.color.set('#d7e4ff');
    amb.intensity = 0.5;
    const sun = new THREE.DirectionalLight('#eef4ff', 2.1);
    sun.position.set(-3, 6, 4);
    sun.castShadow = true;
    world.lightRoot.add(sun);
    return;
  }
  if (name === 'spot') {
    amb.intensity = 0.16;
    amb.color.set('#c8c2b8');
    const spot = new THREE.SpotLight('#fff4e0', 40, 22, Math.PI / 7, 0.35, 1);
    spot.position.set(0.4, 7.5, 2.2);
    spot.target.position.set(0, 0.6, 0);
    spot.castShadow = true;
    world.lightRoot.add(spot, spot.target);
    return;
  }
  amb.color.set('#9eb0d4');
  amb.intensity = 0.28;
  const key = new THREE.DirectionalLight('#d5e4ff', 0.7);
  key.position.set(1, 5, 3);
  const cyan = new THREE.PointLight('#7ad7ff', 14, 16, 2);
  cyan.position.set(-2.4, 3.6, 2.2);
  const pink = new THREE.PointLight('#ff7ad1', 9, 14, 2);
  pink.position.set(2.6, 3.3, 1.4);
  world.lightRoot.add(key, cyan, pink);
}

function armPivot(side, material) {
  const pivot = new THREE.Group();
  pivot.position.set(side * 0.22, 0.98, 0);
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.2, 3, 8), material);
  mesh.position.y = -0.15;
  mesh.castShadow = true;
  pivot.add(mesh);
  return pivot;
}

function buildFigure(fig) {
  const group = new THREE.Group();
  group.position.set(fig.x, 0, fig.z);
  const clothMat = new THREE.MeshStandardMaterial({ color: fig.color, roughness: 0.55, metalness: 0.04 });
  const skinMat = new THREE.MeshStandardMaterial({ color: lighten(fig.color), roughness: 0.62 });
  const inkMat = new THREE.MeshStandardMaterial({ color: '#1c1a22', roughness: 0.4 });
  const legGeo = new THREE.CapsuleGeometry(0.07, 0.26, 3, 8);
  const legL = new THREE.Mesh(legGeo, clothMat);
  legL.position.set(-0.1, 0.28, 0);
  legL.castShadow = true;
  const legR = new THREE.Mesh(legGeo, clothMat);
  legR.position.set(0.1, 0.28, 0);
  legR.castShadow = true;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.26, 4, 10), clothMat);
  torso.position.y = 0.78;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), skinMat);
  head.position.y = 1.24;
  head.castShadow = true;
  const eyeGeo = new THREE.SphereGeometry(0.026, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, inkMat);
  eyeL.position.set(-0.055, 1.26, 0.13);
  const eyeR = new THREE.Mesh(eyeGeo, inkMat);
  eyeR.position.set(0.055, 1.26, 0.13);
  const footGeo = new THREE.SphereGeometry(0.07, 10, 8);
  const footL = new THREE.Mesh(footGeo, inkMat);
  footL.scale.y = 0.45;
  footL.position.set(-0.1, 0.04, 0.03);
  const footR = new THREE.Mesh(footGeo, inkMat);
  footR.scale.y = 0.45;
  footR.position.set(0.1, 0.04, 0.03);
  const rightArm = armPivot(1, clothMat);
  const leftArm = armPivot(-1, clothMat);
  const anchors = [];
  if (fig.accessory === 'ponytail') {
    const anchor = new THREE.Object3D();
    anchor.position.set(0, 1.16, -0.22);
    group.add(anchor);
    anchors.push(anchor);
  } else {
    const left = new THREE.Object3D();
    left.position.set(-0.07, 1.04, 0.18);
    const right = new THREE.Object3D();
    right.position.set(0.07, 1.04, 0.18);
    group.add(left, right);
    anchors.push(left, right);
  }
  group.add(legL, legR, torso, head, eyeL, eyeR, footL, footR, leftArm, rightArm);
  group.userData = {
    id: fig.id,
    fig: fig,
    rightArm: rightArm,
    clothMat: clothMat,
    skinMat: skinMat,
    anchors: anchors,
    strand: null,
    ribbon: null,
    beads: [],
  };
  return group;
}

function rebuildFigures() {
  clearRoot(world.figureRoot);
  clearRoot(world.clothRoot);
  state.figures.forEach(function (fig) {
    world.figureRoot.add(buildFigure(fig));
  });
  setGlow(state.glow);
}

function ensureCloth(group) {
  if (group.userData.strand) return;
  const anchors = group.userData.anchors.map(function (anchor) {
    return anchor.getWorldPosition(new THREE.Vector3());
  });
  const fig = group.userData.fig;
  if (fig.accessory === 'ponytail') {
    group.userData.strand = Share.makePonytail(anchors[0]);
    const beadGeo = new THREE.SphereGeometry(1, 10, 8);
    const color = darken(fig.color);
    group.userData.strand.points.forEach(function (p, index) {
      if (index === 0) return;
      const bead = new THREE.Mesh(
        beadGeo,
        new THREE.MeshStandardMaterial({ color: color, roughness: 0.45 })
      );
      const radius = Math.max(0.034, 0.075 - index * 0.006);
      bead.scale.setScalar(radius);
      bead.castShadow = true;
      bead.position.set(p.x, p.y, p.z);
      world.clothRoot.add(bead);
      group.userData.beads.push(bead);
    });
    return;
  }
  const strand = Share.makeScarf(anchors[0], anchors[1]);
  group.userData.strand = strand;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(strand.points.length * 3);
  const indices = [];
  for (let r = 0; r < strand.rows - 1; r += 1) {
    const a = r * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const ribbon = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color: fig.color,
      side: THREE.DoubleSide,
      roughness: 0.68,
    })
  );
  ribbon.castShadow = true;
  ribbon.frustumCulled = false;
  world.clothRoot.add(ribbon);
  group.userData.ribbon = ribbon;
}

function drivePins(group) {
  const strand = group.userData.strand;
  group.userData.anchors.forEach(function (anchor, index) {
    const pin = strand.points[strand.pins[index]];
    const pos = anchor.getWorldPosition(drivePins.vec);
    const dx = pos.x - pin.x;
    const dy = pos.y - pin.y;
    const dz = pos.z - pin.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const scale = dist > 0.08 ? 0.08 / dist : 1;
    pin.x += dx * scale;
    pin.y += dy * scale;
    pin.z += dz * scale;
  });
}
drivePins.vec = new THREE.Vector3();

function writeCloth(group) {
  const strand = group.userData.strand;
  if (group.userData.ribbon) {
    const attr = group.userData.ribbon.geometry.attributes.position;
    strand.points.forEach(function (p, index) { attr.setXYZ(index, p.x, p.y, p.z); });
    attr.needsUpdate = true;
    group.userData.ribbon.geometry.computeVertexNormals();
  }
  group.userData.beads.forEach(function (bead, index) {
    const p = strand.points[index + 1];
    bead.position.set(p.x, p.y, p.z);
  });
}

function pose(group, time) {
  const fig = group.userData.fig;
  group.position.set(fig.x, 0, fig.z);
  group.rotation.set(0, 0, 0);
  group.userData.rightArm.rotation.set(0, 0, 0.15);
  if (fig.motion === 'idle') {
    group.rotation.z = Math.sin(time * 1.4) * 0.05;
    group.rotation.y = Math.sin(time * 0.7) * 0.14;
    group.position.y = Math.abs(Math.sin(time * 1.5)) * 0.02;
  } else if (fig.motion === 'bounce') {
    const hop = Math.abs(Math.sin(time * 2.2));
    group.position.y = hop * 0.2;
    group.rotation.z = Math.sin(time * 2.2) * 0.03;
  } else if (fig.motion === 'spin') {
    group.rotation.y = time * 1.2;
    group.position.y = Math.abs(Math.sin(time * 2)) * 0.03;
  } else if (fig.motion === 'wave') {
    group.rotation.z = Math.sin(time * 1.6) * 0.04;
    group.rotation.y = Math.sin(time * 0.8) * 0.08;
    group.userData.rightArm.rotation.z = -0.35 + Math.sin(time * 4.2) * 0.95;
    group.userData.rightArm.rotation.x = -0.15;
  }
}

function particleColor(stage) {
  if (stage === 'wood') return '#e7c27a';
  if (stage === 'void') return '#d7b4ff';
  return '#9ae7ff';
}

function buildParticles() {
  if (world.particles) {
    world.scene.remove(world.particles);
    world.particles.geometry.dispose();
    world.particles.material.dispose();
    world.particles = null;
  }
  const count = 160;
  const positions = new Float32Array(count * 3);
  const seeds = [];
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 12;
    positions[i * 3 + 1] = Math.random() * 3.2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 8;
    seeds.push(Math.random() * Math.PI * 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: particleColor(state.stage),
    size: 0.045,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  world.particles = new THREE.Points(geo, mat);
  world.particles.userData.base = positions.slice();
  world.particles.userData.seeds = seeds;
  world.particles.visible = state.particles;
  world.scene.add(world.particles);
}

function driftParticles(time) {
  const attr = world.particles.geometry.attributes.position;
  const base = world.particles.userData.base;
  const seeds = world.particles.userData.seeds;
  for (let i = 0; i < seeds.length; i += 1) {
    attr.setX(i, base[i * 3] + Math.sin(time * 0.35 + seeds[i]) * 0.18);
    attr.setY(i, (base[i * 3 + 1] + time * 0.12 + seeds[i]) % 3.4);
    attr.setZ(i, base[i * 3 + 2]);
  }
  attr.needsUpdate = true;
}

function setGlow(on) {
  function paint(root, amount) {
    root.traverse(function (obj) {
      if (!obj.material || !obj.material.emissive) return;
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      list.forEach(function (material) {
        if (!material.emissive) return;
        if (on) material.emissive.copy(material.color);
        else material.emissive.set('#000000');
        material.emissiveIntensity = on ? amount : 0;
      });
    });
  }
  paint(world.figureRoot, 0.18);
  paint(world.clothRoot, 0.12);
  if (world.bloom) world.bloom.enabled = !!on;
}

function applyWorld() {
  buildStage(state.stage);
  buildLights(state.light);
  rebuildFigures();
  buildParticles();
  setGlow(state.glow);
}

function resize() {
  const width = canvas.clientWidth || 1;
  const height = canvas.clientHeight || 1;
  world.renderer.setSize(width, height, false);
  world.camera.aspect = width / Math.max(1, height);
  world.camera.updateProjectionMatrix();
  if (world.composer) world.composer.setSize(width, height);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(world.clock.getDelta(), 0.05);
  world.motionTime = (world.motionTime || 0) + dt * (reduce ? 0.22 : 1);
  const time = world.motionTime;
  world.figureRoot.children.forEach(function (group) { pose(group, time + group.position.x); });
  world.figureRoot.updateWorldMatrix(true, true);
  world.figureRoot.children.forEach(function (group) {
    ensureCloth(group);
    drivePins(group);
    Share.stepStrand(group.userData.strand, 1 / 60);
    writeCloth(group);
  });
  if (world.particles && world.particles.visible) driftParticles(time);
  world.controls.update();
  if (state.glow && world.composer) world.composer.render();
  else world.renderer.render(world.scene, world.camera);
  window.__sceneReady = true;
}

function syncPicks() {
  document.querySelectorAll('#stages button').forEach(function (button) {
    button.setAttribute('aria-pressed', String(button.dataset.value === state.stage));
  });
  document.querySelectorAll('#lights button').forEach(function (button) {
    button.setAttribute('aria-pressed', String(button.dataset.value === state.light));
  });
  document.getElementById('glow').checked = state.glow;
  document.getElementById('particles').checked = state.particles;
  const add = document.getElementById('add');
  add.disabled = state.figures.length >= Share.MAX_FIGURES;
  add.textContent = state.figures.length >= Share.MAX_FIGURES ? 'Stage is full' : 'Add figure';
}

function selectBox(label, value, options, names) {
  const wrap = document.createElement('label');
  wrap.className = 'stack';
  const name = document.createElement('span');
  name.textContent = label;
  const select = document.createElement('select');
  select.setAttribute('aria-label', label);
  options.forEach(function (option) {
    const item = document.createElement('option');
    item.value = option;
    item.textContent = names[option];
    if (option === value) item.selected = true;
    select.appendChild(item);
  });
  wrap.append(name, select);
  return { wrap: wrap, select: select };
}

function renderFigures() {
  figuresEl.replaceChildren();
  state.figures.forEach(function (fig, index) {
    const card = document.createElement('div');
    card.className = 'figure';
    const color = document.createElement('input');
    color.type = 'color';
    color.value = fig.color;
    color.setAttribute('aria-label', 'Colour of figure ' + (index + 1));
    color.addEventListener('input', function () {
      state = Share.updateFigure(state, fig.id, { color: color.value });
      const group = findGroup(fig.id);
      if (group) {
        const next = state.figures.find(function (item) { return item.id === fig.id; });
        group.userData.fig = next;
        group.userData.clothMat.color.set(next.color);
        group.userData.skinMat.color.set(lighten(next.color));
        if (group.userData.ribbon) group.userData.ribbon.material.color.set(next.color);
        group.userData.beads.forEach(function (bead) { bead.material.color.copy(darken(next.color)); });
        setGlow(state.glow);
      }
      persist();
    });
    const motion = selectBox('Motion of figure ' + (index + 1), fig.motion, Share.MOTIONS, MOTION_LABEL);
    motion.select.addEventListener('change', function () {
      state = Share.updateFigure(state, fig.id, { motion: motion.select.value });
      const group = findGroup(fig.id);
      if (group) group.userData.fig = state.figures.find(function (item) { return item.id === fig.id; });
      persist();
    });
    const cloth = selectBox('Cloth of figure ' + (index + 1), fig.accessory, Share.ACCESSORIES, CLOTH_LABEL);
    cloth.select.addEventListener('change', function () {
      state = Share.updateFigure(state, fig.id, { accessory: cloth.select.value });
      if (world.figureRoot) rebuildFigures();
      persist();
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove figure ' + (index + 1));
    remove.addEventListener('click', function () {
      state = Share.removeFigure(state, fig.id);
      if (world.figureRoot) rebuildFigures();
      renderFigures();
      syncPicks();
      persist();
    });
    const top = document.createElement('div');
    top.className = 'figure-top';
    top.append(color, remove);
    card.append(top, motion.wrap, cloth.wrap);
    figuresEl.appendChild(card);
  });
  if (!state.figures.length) {
    const empty = document.createElement('p');
    empty.className = 'deck';
    empty.textContent = 'The stage is empty. Add a figure.';
    figuresEl.appendChild(empty);
  }
}

function bindPicks(rootId, values, labels, key) {
  const root = document.getElementById(rootId);
  values.forEach(function (value) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = labels[value];
    button.dataset.value = value;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', function () {
      state = Share.setField(state, key, value);
      if (world.scene && key === 'stage') {
        buildStage(state.stage);
        if (world.particles) world.particles.material.color.set(particleColor(state.stage));
      } else if (world.scene) buildLights(state.light);
      syncPicks();
      persist();
    });
    root.appendChild(button);
  });
}

function bindUi() {
  bindPicks('stages', Share.STAGES, STAGE_LABEL, 'stage');
  bindPicks('lights', Share.LIGHTS, LIGHT_LABEL, 'light');
  document.getElementById('glow').addEventListener('change', function (event) {
    state = Share.setField(state, 'glow', event.target.checked);
    setGlow(state.glow);
    persist();
  });
  document.getElementById('particles').addEventListener('change', function (event) {
    state = Share.setField(state, 'particles', event.target.checked);
    if (world.particles) world.particles.visible = state.particles;
    persist();
  });
  document.getElementById('add').addEventListener('click', function () {
    state = Share.addFigure(state);
    if (world.figureRoot) rebuildFigures();
    renderFigures();
    syncPicks();
    persist();
  });
  document.getElementById('copy').addEventListener('click', async function () {
    const url = location.href.split('#')[0] + '#' + Share.encodeHash(state);
    persist();
    try {
      await navigator.clipboard.writeText(url);
      statusEl.textContent = 'Link copied';
    } catch (err) {
      statusEl.textContent = 'Link is in the address bar';
    }
  });
  const viewer = document.getElementById('viewer');
  viewer.addEventListener('click', function () {
    const on = !document.body.classList.contains('viewing');
    document.body.classList.toggle('viewing', on);
    viewer.setAttribute('aria-pressed', String(on));
    viewer.textContent = on ? 'Edit scene' : 'Viewer mode';
    requestAnimationFrame(resize);
  });
  window.addEventListener('hashchange', function () {
    const next = Share.decodeHash(location.hash);
    if (!next) return;
    state = next;
    if (world.scene) applyWorld();
    renderFigures();
    syncPicks();
    persist({ hash: false });
  });
}

function boot() {
  bindUi();
  renderFigures();
  syncPicks();
  persist();
  try {
    startView();
  } catch (err) {
    console.error(err);
    fail.hidden = false;
  }
}

function startView() {
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
  camera.position.set(4.2, 2.35, 6.4);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.set(0, 0.95, 0);
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 2.4;
  controls.maxDistance = 16;
  controls.update();
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.26, 0.38, 0.42);
  composer.addPass(bloom);
  world.renderer = renderer;
  world.scene = scene;
  world.camera = camera;
  world.controls = controls;
  world.composer = composer;
  world.bloom = bloom;
  world.stageRoot = new THREE.Group();
  world.lightRoot = new THREE.Group();
  world.figureRoot = new THREE.Group();
  world.clothRoot = new THREE.Group();
  world.clock = new THREE.Clock();
  scene.add(world.stageRoot, world.lightRoot, world.figureRoot, world.clothRoot);
  applyWorld();
  resize();
  window.addEventListener('resize', resize);
  animate();
}

boot();
