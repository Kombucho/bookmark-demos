import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const Forest = window.DigitalForest;
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const canvas = document.getElementById("view");
const failEl = document.getElementById("fail");
const densityInput = document.getElementById("density");
const linesInput = document.getElementById("lines");
const densityOut = document.getElementById("density-out");
const linesOut = document.getElementById("lines-out");
const seedInput = document.getElementById("seed");
const flyBtn = document.getElementById("fly");
const chmMap = document.getElementById("chm-map");
const riskMap = document.getElementById("risk-map");

const PALE = rgb("#f4f1e6");
const GROUND = rgb("#8d6b45");
const VEG = rgb("#2f7a45");
const LOW = rgb("#efe3b0");
const HIGH = rgb("#143d30");
const NAMES = ["north-gully", "dry-bench", "second-creek", "low-knoll", "ash-saddle"];

let forest = null;
let forestSeed = "";
let analysis = null;
let view = null;
let flying = false;
let flightT = 0;
let flightStart = 0;

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function mix(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function cssMix(a, b, t) {
  const c = mix(rgb(a), rgb(b), Math.max(0, Math.min(1, t)));
  return "rgb(" + Math.round(c[0] * 255) + "," + Math.round(c[1] * 255) + "," + Math.round(c[2] * 255) + ")";
}

function layers() {
  return {
    classify: document.getElementById("classify").checked,
    chm: document.getElementById("chm").checked,
    segment: document.getElementById("segment").checked,
    risk: document.getElementById("risk").checked,
  };
}

function showFail() {
  failEl.hidden = false;
}

function createView() {
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setClearColor(0xc5d5cc, 1);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc5d5cc, 150, 320);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
  camera.position.set(108, 72, 118);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(40, 8, 40);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.update();

  scene.add(new THREE.HemisphereLight(0xd5e6ef, 0x6a5438, 1.05));
  const sun = new THREE.DirectionalLight(0xfff3d8, 1.2);
  sun.position.set(24, 70, 12);
  scene.add(sun);

  const terrain = buildTerrain();
  scene.add(terrain);
  const trees = new THREE.Group();
  scene.add(trees);
  const cloud = new THREE.Points(
    new THREE.BufferGeometry(),
    new THREE.PointsMaterial({ size: 0.48, vertexColors: true, sizeAttenuation: true })
  );
  scene.add(cloud);
  const markers = new THREE.Group();
  scene.add(markers);
  const plane = buildPlane();
  scene.add(plane);
  const beamGeo = new THREE.BufferGeometry();
  beamGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
  const beam = new THREE.Line(beamGeo, new THREE.LineBasicMaterial({ color: 0xf4e7b0 }));
  beam.visible = false;
  scene.add(beam);

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1, 6);
  const crownGeo = new THREE.SphereGeometry(1, 10, 8);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6a4a32 });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x2c6a3c, transparent: true, opacity: 0.82 });
  const saplingMat = new THREE.MeshLambertMaterial({ color: 0x8fb356, transparent: true, opacity: 0.9 });
  const pinGeo = new THREE.CylinderGeometry(0.07, 0.07, 1, 5);
  const pinMat = new THREE.MeshLambertMaterial({ color: 0xe07a3d });
  const ringGeo = new THREE.RingGeometry(0.85, 1.15, 18);
  const missMat = new THREE.MeshBasicMaterial({ color: 0xb42318, side: THREE.DoubleSide });

  let sizedW = 0;
  let sizedH = 0;
  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    if (w === sizedW && h === sizedH) return;
    sizedW = w;
    sizedH = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function frame() {
    resize();
    if (flying) {
      const span = reduce ? 1 : 5200 + Number(linesInput.value) * 280;
      flightT = Math.min(1, (performance.now() - flightStart) / span);
      if (flightT >= 1) {
        flying = false;
        flyBtn.setAttribute("aria-pressed", "false");
        flyBtn.textContent = "Fly the swaths";
      }
      const count = revealCount(flightT);
      if (cloud.geometry.drawRange) cloud.geometry.setDrawRange(0, count);
    }
    placePlane();
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);

  return {
    terrain: terrain,
    trees: trees,
    cloud: cloud,
    markers: markers,
    plane: plane,
    beam: beam,
    trunkGeo: trunkGeo,
    crownGeo: crownGeo,
    trunkMat: trunkMat,
    leafMat: leafMat,
    saplingMat: saplingMat,
    pinGeo: pinGeo,
    pinMat: pinMat,
    ringGeo: ringGeo,
    missMat: missMat,
    resize: resize,
  };
}

function buildTerrain() {
  const seg = 64;
  const positions = new Float32Array((seg + 1) * (seg + 1) * 3);
  const colors = new Float32Array((seg + 1) * (seg + 1) * 3);
  const indices = [];
  for (let iz = 0; iz <= seg; iz++) {
    for (let ix = 0; ix <= seg; ix++) {
      const x = (ix / seg) * Forest.PATCH;
      const z = (iz / seg) * Forest.PATCH;
      const i = iz * (seg + 1) + ix;
      positions[i * 3] = x;
      positions[i * 3 + 1] = Forest.terrainHeight(x, z);
      positions[i * 3 + 2] = z;
    }
  }
  for (let iz = 0; iz < seg; iz++) {
    for (let ix = 0; ix < seg; ix++) {
      const a = iz * (seg + 1) + ix;
      const b = a + 1;
      const c = a + (seg + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

function buildPlane() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.42, 0.7),
    new THREE.MeshLambertMaterial({ color: 0xf6f1e6 })
  );
  const wing = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.08, 4.6),
    new THREE.MeshLambertMaterial({ color: 0xe7d7a1 })
  );
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.55, 0.1),
    new THREE.MeshLambertMaterial({ color: 0xc46a4a })
  );
  tail.position.set(-1.35, 0.32, 0);
  group.add(body, wing, tail);
  return group;
}

function clearGroup(group) {
  while (group.children.length) group.remove(group.children[0]);
}

function rebuildTrees() {
  if (!view || !forest) return;
  clearGroup(view.trees);
  forest.trees.forEach(function (tree) {
    const ground = Forest.terrainHeight(tree.x, tree.z);
    const trunk = new THREE.Mesh(view.trunkGeo, view.trunkMat);
    const trunkH = Math.max(0.5, tree.crownBase);
    const slim = tree.kind === "small" ? 0.4 : 1;
    trunk.scale.set(slim, trunkH, slim);
    trunk.position.set(tree.x, ground + trunkH / 2, tree.z);
    const crown = new THREE.Mesh(view.crownGeo, tree.kind === "small" ? view.saplingMat : view.leafMat);
    const crownH = Math.max(0.5, tree.height - tree.crownBase);
    crown.scale.set(tree.crownRadius, crownH * 0.55, tree.crownRadius);
    crown.position.set(tree.x, ground + tree.crownBase + crownH * 0.42, tree.z);
    view.trees.add(trunk, crown);
  });
}

function riskLookup() {
  const map = new Map();
  if (!analysis) return map;
  analysis.risk.forEach(function (cell) { map.set(cell.ix + "," + cell.iz, cell.score); });
  return map;
}

function groundLookup() {
  const map = new Map();
  if (!analysis) return map;
  analysis.model.cells.forEach(function (cell) {
    if (cell.ground != null) map.set(cell.ix + "," + cell.iz, cell.ground);
  });
  return map;
}

function paintTerrain() {
  if (!view) return;
  const geo = view.terrain.geometry;
  const pos = geo.attributes.position;
  const col = geo.attributes.color;
  const on = layers().risk;
  const scores = riskLookup();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (y - 1) / 12));
    let color = mix(rgb("#6f8f52"), rgb("#8d7b66"), t);
    if (on) {
      const score = scores.get(Math.floor(x / 2) + "," + Math.floor(z / 2));
      if (score != null) color = mix(color, mix(rgb("#d5e2c4"), rgb("#9c2f1a"), score), 0.78);
    }
    col.setXYZ(i, color[0], color[1], color[2]);
  }
  col.needsUpdate = true;
}

function pointColor(point, grounds, mode) {
  const ground = grounds.get(Math.floor(point.x / 2) + "," + Math.floor(point.z / 2));
  if (mode.chm && point.klass === "vegetation" && ground != null) {
    const hag = Math.max(0, point.y - ground);
    return mix(LOW, HIGH, Math.min(1, hag / 24));
  }
  if (mode.classify) return point.klass === "ground" ? GROUND : VEG;
  return PALE;
}

function rebuildCloud() {
  if (!view || !analysis) return;
  const points = analysis.classified;
  const mode = layers();
  const grounds = groundLookup();
  const positions = new Float32Array(points.length * 3);
  const colors = new Float32Array(points.length * 3);
  points.forEach(function (point, i) {
    positions[i * 3] = point.x;
    positions[i * 3 + 1] = point.y;
    positions[i * 3 + 2] = point.z;
    const color = pointColor(point, grounds, mode);
    colors[i * 3] = color[0];
    colors[i * 3 + 1] = color[1];
    colors[i * 3 + 2] = color[2];
  });
  view.cloud.geometry.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setDrawRange(0, flying ? revealCount(flightT) : points.length);
  view.cloud.geometry = geo;
  view.cloud.material.size = Number(densityInput.value) <= 2 ? 2.4 : 1.5;
}

function rebuildMarkers() {
  if (!view || !analysis) return;
  clearGroup(view.markers);
  if (!layers().segment) return;
  analysis.peaks.forEach(function (peak) {
    const y = Forest.terrainHeight(peak.x, peak.z);
    const pin = new THREE.Mesh(view.pinGeo, view.pinMat);
    pin.scale.y = 3.2;
    pin.position.set(peak.x, y + peak.height - 1.1, peak.z);
    const cap = new THREE.Mesh(view.crownGeo, view.pinMat);
    cap.scale.set(0.85, 0.85, 0.85);
    cap.position.set(peak.x, y + peak.height + 0.7, peak.z);
    view.markers.add(pin, cap);
  });
  analysis.score.missed.forEach(function (tree) {
    if (tree.kind !== "small") return;
    const ring = new THREE.Mesh(view.ringGeo, view.missMat);
    ring.rotation.x = -Math.PI / 2;
    ring.scale.set(2.1, 2.1, 2.1);
    ring.position.set(tree.x, Forest.terrainHeight(tree.x, tree.z) + 0.4, tree.z);
    view.markers.add(ring);
  });
}

function pathMetrics() {
  const path = Forest.flightPath(Number(densityInput.value), Number(linesInput.value));
  const seg = [];
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const d = Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
    seg.push(d);
    total += d;
  }
  return { path: path, seg: seg, total: total || 1 };
}

function pointOnPath(metrics, dist) {
  let left = dist;
  for (let i = 0; i < metrics.seg.length; i++) {
    if (left <= metrics.seg[i] || i === metrics.seg.length - 1) {
      const span = metrics.seg[i] || 1;
      const u = Math.max(0, Math.min(1, left / span));
      const a = metrics.path[i];
      const b = metrics.path[i + 1];
      return {
        x: a.x + (b.x - a.x) * u,
        z: a.z + (b.z - a.z) * u,
        dir: b.x >= a.x ? 1 : -1,
      };
    }
    left -= metrics.seg[i];
  }
  const last = metrics.path[metrics.path.length - 1];
  return { x: last.x, z: last.z, dir: 1 };
}

function placePlane() {
  if (!view) return;
  const metrics = pathMetrics();
  const at = pointOnPath(metrics, flightT * metrics.total);
  const y = 54;
  view.plane.position.set(at.x, y, at.z);
  view.plane.rotation.y = at.dir > 0 ? 0 : Math.PI;
  view.beam.visible = flying;
  const attr = view.beam.geometry.attributes.position;
  attr.setXYZ(0, at.x, y, at.z);
  attr.setXYZ(1, at.x, Forest.terrainHeight(at.x, at.z), at.z);
  attr.needsUpdate = true;
}

function revealCount(t) {
  if (!analysis) return 0;
  const points = analysis.classified;
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].progress <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function drawMap(canvasEl, active, empty, paint) {
  const ctx = canvasEl.getContext("2d");
  const w = canvasEl.width;
  const h = canvasEl.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#e6e0d4";
  ctx.fillRect(0, 0, w, h);
  if (!active || !analysis) {
    ctx.fillStyle = "#5c5348";
    ctx.font = "14px sans-serif";
    ctx.fillText(empty, 12, h / 2);
    return;
  }
  paint(ctx, w / Forest.PATCH);
}

function paintChm(ctx, scale) {
  const cell = analysis.model.cell;
  analysis.model.cells.forEach(function (item) {
    const t = Math.min(1, item.height / 26);
    ctx.fillStyle = item.height < 0.4 ? "#d9d0c2" : cssMix("#efe3b0", "#143d30", t);
    const x = item.x * scale - cell * scale * 0.5;
    const y = (Forest.PATCH - item.z) * scale - cell * scale * 0.5;
    ctx.fillRect(x, y, cell * scale + 0.5, cell * scale + 0.5);
  });
  if (!layers().segment) return;
  analysis.peaks.forEach(function (peak) {
    ctx.fillStyle = "#e07a3d";
    ctx.beginPath();
    ctx.arc(peak.x * scale, (Forest.PATCH - peak.z) * scale, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });
  analysis.score.missed.forEach(function (tree) {
    if (tree.kind !== "small") return;
    ctx.strokeStyle = "#b42318";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(tree.x * scale, (Forest.PATCH - tree.z) * scale, 4, 0, Math.PI * 2);
    ctx.stroke();
  });
}

function paintRisk(ctx, scale) {
  const cell = analysis.model.cell;
  analysis.risk.forEach(function (item) {
    ctx.fillStyle = cssMix("#d5e2c4", "#9c2f1a", item.score);
    const x = item.x * scale - cell * scale * 0.5;
    const y = (Forest.PATCH - item.z) * scale - cell * scale * 0.5;
    ctx.fillRect(x, y, cell * scale + 0.5, cell * scale + 0.5);
  });
}

function writeReadout() {
  const opt = analysis.scan.options;
  const score = analysis.score;
  const note = analysis.note;
  let ground = 0;
  let veg = 0;
  analysis.classified.forEach(function (point) {
    if (point.klass === "ground") ground += 1;
    else veg += 1;
  });
  const high = analysis.risk.filter(function (cell) { return cell.score >= 0.55; }).length;
  document.getElementById("points").textContent = String(analysis.scan.points.length);
  document.getElementById("spacing").textContent = note.alongStep.toFixed(2) + " m along · " + note.acrossStep.toFixed(2) + " m across";
  document.getElementById("gap").textContent = opt.gap < 0.05 ? "swaths overlap" : opt.gap.toFixed(1) + " m between swaths";
  document.getElementById("classes").textContent = ground + " ground · " + veg + " vegetation";
  document.getElementById("found").textContent = score.found + " found / " + score.trueCount + " true";
  document.getElementById("small").textContent = score.smallMissed + " of " + score.smallTotal + " missed";
  document.getElementById("risk-count").textContent = high + " cells at 0.55 or more";
  let sentence;
  if (note.missesSmall) {
    sentence = "Along-track spacing is " + note.alongStep.toFixed(1) + " m and small crowns average " + note.meanSmallCrown.toFixed(1) + " m across, so many small trees take no hit.";
  } else if (opt.gap > 1) {
    sentence = "Pulses are close, but the flight lines leave a " + opt.gap.toFixed(0) + " m gap. Trees in the gap are not scanned.";
  } else {
    sentence = "The swaths overlap and the pulses are close enough to catch most small crowns. " + score.smallMissed + " of " + score.smallTotal + " are still missed.";
  }
  document.getElementById("story").textContent = sentence + " The stand is synthetic.";
  densityOut.textContent = String(opt.density);
  linesOut.textContent = String(opt.lines);
}

function refresh(rebuildStand) {
  const seed = seedInput.value.trim() || "ridge-stand";
  if (rebuildStand || seed !== forestSeed || !forest) {
    forest = Forest.grow(seed);
    forestSeed = seed;
    rebuildTrees();
  }
  analysis = Forest.analyze(forest, Number(densityInput.value), Number(linesInput.value));
  writeReadout();
  const mode = layers();
  drawMap(chmMap, mode.chm, "Turn on the canopy height step.", paintChm);
  drawMap(riskMap, mode.risk, "Turn on the wildfire-risk step.", paintRisk);
  paintTerrain();
  rebuildCloud();
  rebuildMarkers();
  placePlane();
}

function setScan(density, lines) {
  densityInput.value = String(density);
  linesInput.value = String(lines);
  flying = false;
  flightT = 0;
  flyBtn.setAttribute("aria-pressed", "false");
  flyBtn.textContent = "Fly the swaths";
  refresh(false);
}

function fly() {
  if (reduce) {
    flightT = 1;
    flying = false;
    flyBtn.setAttribute("aria-pressed", "false");
    if (view && analysis) view.cloud.geometry.setDrawRange(0, analysis.classified.length);
    placePlane();
    document.getElementById("story").textContent = "Motion is reduced, so the cloud is shown at once. The stand is synthetic.";
    return;
  }
  flying = true;
  flightT = 0;
  flightStart = performance.now();
  flyBtn.setAttribute("aria-pressed", "true");
  flyBtn.textContent = "Flying";
  if (view) view.cloud.geometry.setDrawRange(0, 0);
}

try {
  view = createView();
  window.__forestReady = true;
} catch (err) {
  showFail();
}

document.getElementById("classify").addEventListener("change", function () { refresh(false); });
document.getElementById("chm").addEventListener("change", function () { refresh(false); });
document.getElementById("segment").addEventListener("change", function () { refresh(false); });
document.getElementById("risk").addEventListener("change", function () { refresh(false); });
densityInput.addEventListener("input", function () { setScan(densityInput.value, linesInput.value); });
linesInput.addEventListener("input", function () { setScan(densityInput.value, linesInput.value); });
document.getElementById("sparse").addEventListener("click", function () { setScan(1, 12); });
document.getElementById("dense").addEventListener("click", function () { setScan(8, 12); });
flyBtn.addEventListener("click", fly);
seedInput.addEventListener("change", function () {
  flying = false;
  flightT = 0;
  refresh(true);
});
document.getElementById("reroll").addEventListener("click", function () {
  const name = NAMES[Math.floor(Math.random() * NAMES.length)] + "-" + (10 + Math.floor(Math.random() * 90));
  seedInput.value = name;
  flying = false;
  flightT = 0;
  refresh(true);
});

refresh(true);
