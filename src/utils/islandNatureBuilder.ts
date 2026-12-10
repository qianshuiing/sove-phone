import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AtmosphereSnapshot } from './islandAtmosphere';

export interface IslandNatureHandle {
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  boatHitTargets: THREE.Object3D[];
  museumHitTargets: THREE.Object3D[];
  sampleGroundAt: (x: number, z: number) => { y: number; walkable: boolean };
  updateEnvironment: (atmo: AtmosphereSnapshot, elapsedTime: number, dt: number) => void;
  dispose: () => void;
}

interface NatureTextures {
  terrainDetailMap: THREE.CanvasTexture;
  terrainDetailBump: THREE.CanvasTexture;
  waterRippleBump: THREE.CanvasTexture;
  waterRoughness: THREE.CanvasTexture;
  waterfallMap: THREE.CanvasTexture;
  foamMap: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  oakSprigMap: THREE.CanvasTexture;
  pineNeedleMap: THREE.CanvasTexture;
  shrubSprigMap: THREE.CanvasTexture;
  ginkgoLeafMap: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  petalMap: THREE.CanvasTexture;
  hempRopeMap: THREE.CanvasTexture;
  swingOakMap: THREE.CanvasTexture;
  boatHullMap: THREE.CanvasTexture;
}

interface RiverSample {
  x: number;
  z: number;
  t: number;
  halfW: number;
  waterY: number;
  tx: number;
  tz: number;
}

const SEA_LEVEL = -1.65;
const LAKE_LEVEL = -0.78;
const LAKE_CENTER = { x: -31.0, z: -31.0 };
const GINKGO_CENTER = { x: 24.0, z: -44.0 };
const PLATEAU_Y = -0.04;

function seededRand(x: number, y: number, seed = 1): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0.0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

function sdEllipse(
  x: number,
  z: number,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  angle = 0
): number {
  const dx = x - cx;
  const dz = z - cz;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const lx = dx * c + dz * s;
  const lz = -dx * s + dz * c;
  const r = Math.hypot(lx / rx, lz / rz);
  return (r - 1.0) * Math.min(rx, rz);
}

function distToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { dist: number; t: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq <= 1e-6) return { dist: Math.hypot(px - ax, pz - az), t: 0 };
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return { dist: Math.hypot(px - (ax + dx * t), pz - (az + dz * t)), t };
}

function safeMergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geos.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    return nonIdx;
  });
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) {
    return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  }
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

function makeTex(
  canvas: HTMLCanvasElement,
  rx: number,
  ry: number,
  maxAniso: number,
  isColor: boolean,
  clamp = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!clamp) tex.repeat.set(rx, ry);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createCraggyRockGeometry(radius: number, detail: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const strata = Math.sin(vy * 3.8 + seed) * 0.12;
    const n1 = Math.sin(vx * 2.5 + vz * 1.9 + seed * 3.1) * 0.16;
    const n2 = Math.cos(vz * 3.6 - vx * 2.1 + seed * 1.7) * 0.11;
    const factor = 1.0 + strata + n1 + n2;
    const yScale = vy < 0 ? 0.72 : 1.0;
    pos.setXYZ(i, vx * factor, vy * factor * yScale, vz * factor);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createOakSprigCanvas(seedShift = 0): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.strokeStyle = '#523C29';
  ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 246);
  ctx.quadraticCurveTo(124, 150, 130, 42);
  ctx.stroke();

  const twigs = [
    [126, 195, 58, 140],
    [127, 175, 198, 128],
    [128, 132, 52, 74],
    [128, 118, 206, 68],
    [129, 78, 86, 30],
    [129, 72, 174, 28],
  ];
  ctx.lineWidth = 2.4;
  for (const [x1, y1, x2, y2] of twigs) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  for (let i = 0; i < 120; i++) {
    const baseBranch = twigs[i % twigs.length];
    const t = seededRand(i, 1, 51 + seedShift);
    const jx = (seededRand(i, 2, 52 + seedShift) - 0.5) * 44;
    const jy = (seededRand(i, 3, 53 + seedShift) - 0.5) * 44;
    const lx = lerp(baseBranch[0], baseBranch[2], t) + jx;
    const ly = lerp(baseBranch[1], baseBranch[3], t) + jy;
    if (lx < 16 || lx > 240 || ly < 14 || ly > 236) continue;

    const ang = seededRand(i, 4, 54 + seedShift) * Math.PI * 2;
    const rx = 11 + seededRand(i, 5, 55 + seedShift) * 8;
    const ry = 6 + seededRand(i, 6, 56 + seedShift) * 4;
    const shade = 0.72 + seededRand(i, 7, 57 + seedShift) * 0.45;
    const r = Math.min(255, Math.round((166 + seedShift * 3) * shade));
    const g = Math.min(255, Math.round(204 * shade));
    const b = Math.min(255, Math.round(136 * shade));

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(58,80,40,0.45)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.85, 0);
    ctx.lineTo(rx * 0.85, 0);
    ctx.stroke();
    ctx.restore();
  }
  return c;
}

function createPineNeedleCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.strokeStyle = '#4B3627';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 240);
  ctx.lineTo(128, 38);
  ctx.stroke();

  const boughs = [
    [128, 200, 48, 165],
    [128, 200, 208, 165],
    [128, 152, 36, 112],
    [128, 152, 220, 112],
    [128, 102, 54, 62],
    [128, 102, 202, 62],
    [128, 62, 88, 26],
    [128, 62, 168, 26],
  ];
  ctx.lineWidth = 2.2;
  for (const [x1, y1, x2, y2] of boughs) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const steps = 22;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const bx = lerp(x1, x2, t);
      const by = lerp(y1, y2, t);
      for (let n = 0; n < 7; n++) {
        const ang = Math.atan2(y2 - y1, x2 - x1) + (seededRand(s + n, x1, 61) - 0.5) * 1.9;
        const len = 14 + seededRand(n, s, 62) * 16;
        const shade = 0.72 + seededRand(s, n, 63) * 0.45;
        ctx.strokeStyle = `rgb(${Math.round(124 * shade)},${Math.round(176 * shade)},${Math.round(118 * shade)})`;
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ang) * len, by + Math.sin(ang) * len);
        ctx.stroke();
      }
    }
  }
  return c;
}

function createGinkgoLeafCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.strokeStyle = '#5B432C';
  ctx.lineCap = 'round';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(128, 244);
  ctx.quadraticCurveTo(126, 152, 129, 44);
  ctx.stroke();

  const twigs = [
    [127, 198, 56, 146],
    [127, 180, 198, 134],
    [128, 138, 48, 78],
    [128, 122, 208, 72],
    [128, 82, 82, 34],
    [128, 76, 176, 30],
  ];
  ctx.lineWidth = 2.0;
  for (const [x1, y1, x2, y2] of twigs) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  for (let i = 0; i < 115; i++) {
    const b = twigs[i % twigs.length];
    const t = seededRand(i, 1, 71);
    const lx = lerp(b[0], b[2], t) + (seededRand(i, 2, 72) - 0.5) * 42;
    const ly = lerp(b[1], b[3], t) + (seededRand(i, 3, 73) - 0.5) * 42;
    if (lx < 16 || lx > 240 || ly < 14 || ly > 236) continue;

    const ang = seededRand(i, 4, 74) * Math.PI * 2;
    const size = 12 + seededRand(i, 5, 75) * 8;
    const shade = 0.78 + seededRand(i, 6, 76) * 0.34;
    const r = Math.min(255, Math.round(244 * shade));
    const g = Math.min(255, Math.round((186 + (i % 3) * 8) * shade));
    const bl = Math.min(255, Math.round(54 * shade));

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang);
    ctx.fillStyle = `rgb(${r},${g},${bl})`;
    // Characteristic fan-shaped bilobed ginkgo leaf
    ctx.beginPath();
    ctx.moveTo(0, size * 0.45);
    ctx.lineTo(-size * 0.78, -size * 0.25);
    ctx.quadraticCurveTo(-size * 0.42, -size * 0.65, -size * 0.08, -size * 0.48);
    ctx.lineTo(0, -size * 0.22);
    ctx.lineTo(size * 0.08, -size * 0.48);
    ctx.quadraticCurveTo(size * 0.42, -size * 0.65, size * 0.78, -size * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  return c;
}

function createNatureTextures(maxAniso: number): NatureTextures {
  const tdCol = document.createElement('canvas');
  const tdBump = document.createElement('canvas');
  tdCol.width = tdBump.width = 512;
  tdCol.height = tdBump.height = 512;
  const tdc = tdCol.getContext('2d')!;
  const tdb = tdBump.getContext('2d')!;
  tdc.fillStyle = '#E6E7DF';
  tdc.fillRect(0, 0, 512, 512);
  tdb.fillStyle = '#808080';
  tdb.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    for (let x = 0; x < 512; x += 2) {
      const n = seededRand(x, y, 5);
      const ripple = Math.sin((x + y * 0.35) * 0.18) * 12;
      const v = Math.round(212 + n * 42);
      tdc.fillStyle = `rgb(${v},${v},${Math.round(v * 0.97)})`;
      tdc.fillRect(x, y, 2, 2);
      const bv = Math.max(20, Math.min(240, Math.round(72 + n * 130 + ripple)));
      tdb.fillStyle = `rgb(${bv},${bv},${bv})`;
      tdb.fillRect(x, y, 2, 2);
    }
  }

  const wrBump = document.createElement('canvas');
  const wrRough = document.createElement('canvas');
  wrBump.width = wrRough.width = 256;
  wrBump.height = wrRough.height = 256;
  const wbc = wrBump.getContext('2d')!;
  const wrc = wrRough.getContext('2d')!;
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const w1 = Math.sin(u * 5 + Math.cos(v * 4) * 0.85);
      const w2 = Math.cos(v * 7 - Math.sin(u * 6) * 0.75);
      const h = (w1 * 0.5 + w2 * 0.5) * 0.5 + 0.5;
      const bv = Math.round(80 + h * 115);
      wbc.fillStyle = `rgb(${bv},${bv},${bv})`;
      wbc.fillRect(x, y, 2, 2);
      const rv = Math.round(12 + h * 24);
      wrc.fillStyle = `rgb(${rv},${rv},${rv})`;
      wrc.fillRect(x, y, 2, 2);
    }
  }

  const wfCan = document.createElement('canvas');
  wfCan.width = 256;
  wfCan.height = 256;
  const wfc = wfCan.getContext('2d')!;
  const wfGrad = wfc.createLinearGradient(0, 0, 0, 256);
  wfGrad.addColorStop(0.0, '#CBEBF0');
  wfGrad.addColorStop(0.5, '#E4F7F9');
  wfGrad.addColorStop(1.0, '#F7FCFD');
  wfc.fillStyle = wfGrad;
  wfc.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 3) {
    const n = seededRand(x, 4, 21);
    wfc.fillStyle = n > 0.52 ? 'rgba(255,255,255,0.68)' : 'rgba(130,202,216,0.42)';
    const w = 1 + (x % 3);
    const offset = Math.floor(n * 40);
    wfc.fillRect(x, offset, w, 256 - offset);
  }

  const fmCan = document.createElement('canvas');
  fmCan.width = fmCan.height = 128;
  const fmc = fmCan.getContext('2d')!;
  fmc.fillStyle = '#D9F1F3';
  fmc.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 720; i++) {
    const px = Math.floor(seededRand(i, 1, 17) * 124);
    const py = Math.floor(seededRand(i, 2, 18) * 124);
    const rad = 1 + (i % 4);
    fmc.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.88)' : 'rgba(174,222,229,0.55)';
    fmc.beginPath();
    fmc.arc(px, py, rad, 0, Math.PI * 2);
    fmc.fill();
  }

  const bkCol = document.createElement('canvas');
  const bkBump = document.createElement('canvas');
  bkCol.width = bkBump.width = 128;
  bkCol.height = bkBump.height = 256;
  const bkc = bkCol.getContext('2d')!;
  const bkb = bkBump.getContext('2d')!;
  bkc.fillStyle = '#5B4535';
  bkc.fillRect(0, 0, 128, 256);
  bkb.fillStyle = '#808080';
  bkb.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 280; i++) {
    const x = Math.floor(seededRand(i, 3, 29) * 124);
    const y = Math.floor(seededRand(i, 4, 31) * 240);
    const h = 16 + (i % 30);
    const w = 2 + (i % 4);
    bkc.fillStyle = i % 2 === 0 ? '#402E21' : '#745946';
    bkc.fillRect(x, y, w, h);
    const bv = i % 2 === 0 ? 50 : 195;
    bkb.fillStyle = `rgb(${bv},${bv},${bv})`;
    bkb.fillRect(x, y, w, h);
  }

  const rkCol = document.createElement('canvas');
  const rkBump = document.createElement('canvas');
  rkCol.width = rkBump.width = 256;
  rkCol.height = rkBump.height = 256;
  const rkc = rkCol.getContext('2d')!;
  const rkb = rkBump.getContext('2d')!;
  rkc.fillStyle = '#75726A';
  rkc.fillRect(0, 0, 256, 256);
  rkb.fillStyle = '#808080';
  rkb.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    rkc.fillStyle = y % 12 === 0 ? 'rgba(62,59,54,0.22)' : 'rgba(156,151,140,0.16)';
    rkc.fillRect(0, y, 256, 3);
  }
  for (let i = 0; i < 1800; i++) {
    const x = Math.floor(seededRand(i, 1, 61) * 250);
    const y = Math.floor(seededRand(i, 2, 62) * 250);
    const s = 2 + (i % 5);
    const n = seededRand(i, 3, 63);
    const c = Math.round(88 + n * 62);
    rkc.fillStyle = `rgb(${c + 5},${c + 3},${c - 4})`;
    rkc.fillRect(x, y, s, s);
    const bv = Math.round(55 + n * 175);
    rkb.fillStyle = `rgb(${bv},${bv},${bv})`;
    rkb.fillRect(x, y, s, s);
  }

  const ptCan = document.createElement('canvas');
  ptCan.width = ptCan.height = 128;
  const ptc = ptCan.getContext('2d')!;
  const pGrad = ptc.createLinearGradient(0, 0, 0, 128);
  pGrad.addColorStop(0.0, '#FFFFFF');
  pGrad.addColorStop(0.75, '#F8F4F2');
  pGrad.addColorStop(1.0, '#EAE0DF');
  ptc.fillStyle = pGrad;
  ptc.fillRect(0, 0, 128, 128);
  for (let x = 8; x < 128; x += 12) {
    ptc.strokeStyle = 'rgba(205,190,195,0.28)';
    ptc.lineWidth = 1;
    ptc.beginPath();
    ptc.moveTo(x, 128);
    ptc.lineTo(x + (x - 64) * 0.1, 0);
    ptc.stroke();
  }

  const rpCan = document.createElement('canvas');
  rpCan.width = 64;
  rpCan.height = 256;
  const rpc = rpCan.getContext('2d')!;
  rpc.fillStyle = '#B79C72';
  rpc.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 8) {
    rpc.strokeStyle = 'rgba(92, 68, 38, 0.35)';
    rpc.lineWidth = 2.5;
    rpc.beginPath();
    rpc.moveTo(0, y);
    rpc.lineTo(64, y + 10);
    rpc.stroke();
  }

  const oakCan = document.createElement('canvas');
  oakCan.width = oakCan.height = 256;
  const oc = oakCan.getContext('2d')!;
  oc.fillStyle = '#916A46';
  oc.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) {
    const x = (i * 256) / 18;
    const n = seededRand(i, 2, 95);
    const d = Math.round((n - 0.5) * 26);
    oc.fillStyle = `rgb(${144 + d},${105 + Math.round(d * 0.8)},${68 + Math.round(d * 0.6)})`;
    oc.fillRect(x, 0, 15, 256);
  }

  // Planked wooden boat hull texture
  const bhCan = document.createElement('canvas');
  bhCan.width = bhCan.height = 256;
  const bhc = bhCan.getContext('2d')!;
  bhc.fillStyle = '#734B2D';
  bhc.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const n = seededRand(y, 1, 77);
    const d = Math.round((n - 0.5) * 22);
    bhc.fillStyle = `rgb(${115 + d},${75 + Math.round(d * 0.8)},${45 + Math.round(d * 0.6)})`;
    bhc.fillRect(0, y + 1.5, 256, 13.5);
    bhc.fillStyle = '#3B2313';
    bhc.fillRect(0, y, 256, 1.5);
  }

  return {
    terrainDetailMap: makeTex(tdCol, 48, 36, maxAniso, true),
    terrainDetailBump: makeTex(tdBump, 48, 36, maxAniso, false),
    waterRippleBump: makeTex(wrBump, 32, 32, maxAniso, false),
    waterRoughness: makeTex(wrRough, 32, 32, maxAniso, false),
    waterfallMap: makeTex(wfCan, 1, 2, maxAniso, true),
    foamMap: makeTex(fmCan, 3, 1, maxAniso, true),
    barkMap: makeTex(bkCol, 1, 2, maxAniso, true),
    barkBump: makeTex(bkBump, 1, 2, maxAniso, false),
    oakSprigMap: makeTex(createOakSprigCanvas(0), 1, 1, maxAniso, true, true),
    shrubSprigMap: makeTex(createOakSprigCanvas(7), 1, 1, maxAniso, true, true),
    pineNeedleMap: makeTex(createPineNeedleCanvas(), 1, 1, maxAniso, true, true),
    ginkgoLeafMap: makeTex(createGinkgoLeafCanvas(), 1, 1, maxAniso, true, true),
    rockMap: makeTex(rkCol, 2, 2, maxAniso, true),
    rockBump: makeTex(rkBump, 2, 2, maxAniso, false),
    petalMap: makeTex(ptCan, 1, 1, maxAniso, true, true),
    hempRopeMap: makeTex(rpCan, 1, 4, maxAniso, true),
    swingOakMap: makeTex(oakCan, 1, 2, maxAniso, true),
    boatHullMap: makeTex(bhCan, 2, 2, maxAniso, true),
  };
}

function sdCapsule(
  x: number,
  z: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  r: number
): number {
  const pax = x - ax;
  const paz = z - az;
  const bax = bx - ax;
  const baz = bz - az;
  const lenSq = Math.max(1e-5, bax * bax + baz * baz);
  const h = Math.max(0, Math.min(1, (pax * bax + paz * baz) / lenSq));
  return Math.hypot(pax - bax * h, paz - baz * h) - r;
}

/** Precompute river spline samples from Forest Lake down through SW forest valley into the fjord estuary */
function buildRiverSamples(): RiverSample[] {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-31.0, 0, -24.5),
    new THREE.Vector3(-28.8, 0, -10.5),
    new THREE.Vector3(-34.0, 0, 8.0),   // Arched wooden footbridge crosses here
    new THREE.Vector3(-42.5, 0, 24.0),
    new THREE.Vector3(-40.8, 0, 42.5),
    new THREE.Vector3(-45.5, 0, 61.5),
    new THREE.Vector3(-42.0, 0, 84.0),  // Winds naturally through irregular estuary into open sea
  ]);

  const count = 152;
  const samples: RiverSample[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    const widthRipple = 1 + 0.14 * Math.sin(t * 14.0 + 0.5);
    const halfW = lerp(1.55, 3.75, Math.pow(t, 1.35)) * widthRipple;
    const waterY = lerp(LAKE_LEVEL, SEA_LEVEL, smoothstep(0.04, 0.85, t));
    samples.push({
      x: p.x,
      z: p.z,
      t,
      halfW,
      waterY,
      tx: tan.x,
      tz: tan.z,
    });
  }
  return samples;
}

function queryNearestRiver(
  x: number,
  z: number,
  samples: RiverSample[]
): { dist: number; sample: RiverSample } {
  let bestDistSq = Infinity;
  let best = samples[0];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const dx = x - s.x;
    const dz = z - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = s;
    }
  }
  return { dist: Math.sqrt(bestDistSq), sample: best };
}

function lakeWobbleAtAngle(angle: number): number {
  return (
    1 +
    0.17 * Math.sin(angle * 3 + 0.55) +
    0.11 * Math.cos(angle * 5 - 1.05) +
    0.08 * Math.sin(angle * 2 + 1.4) +
    0.05 * Math.cos(angle * 7 + 0.3)
  );
}

function evaluateLakeNorm(x: number, z: number): number {
  const dx = (x - LAKE_CENTER.x) / 8.6;
  const dz = (z - LAKE_CENTER.z) / 6.9;
  const angle = Math.atan2(dz, dx);
  return Math.hypot(dx, dz) / lakeWobbleAtAngle(angle);
}

/** Organic multi-frequency field in [0..1] for irregular bottom-left wildflower drifts */
function evaluateFlowerField(x: number, z: number): number {
  // Asymmetric meandering pockets weaving around west forest glades & headland spurs
  const wx = x + Math.sin(z * 0.14 + 0.8) * 3.6 + Math.cos(z * 0.27) * 1.4;
  const wz = z + Math.cos(x * 0.12 - 0.6) * 3.4 + Math.sin(x * 0.24) * 1.3;

  const dGladeMain = sdCapsule(wx, wz, -58.5, 11.5, -83.5, 7.5, 6.2);
  const dGladeNorth = sdCapsule(wx, wz, -76.0, 6.5, -92.0, -5.5, 4.6);
  const dGladeSouth = sdCapsule(wx, wz, -77.5, 11.0, -84.0, 26.5, 4.8);
  const dGladeCoveEdge = sdCapsule(wx, wz, -64.0, 14.5, -69.5, 25.0, 3.8);
  const dGladeWestTip = sdCapsule(wx, wz, -85.5, 9.5, -99.5, 13.5, 3.9);

  let d = smin(dGladeMain, dGladeNorth, 4.5);
  d = smin(d, dGladeSouth, 4.5);
  d = smin(d, dGladeCoveEdge, 3.6);
  d = smin(d, dGladeWestTip, 3.8);

  // Break boundaries organically with multi-octave edge distortion
  const edgeNoise =
    Math.sin(x * 0.22 + z * 0.17) * 2.5 +
    Math.cos(x * 0.35 - z * 0.29) * 1.55 +
    Math.sin(x * 0.58 + z * 0.51) * 0.75;
  const effectiveDist = d + edgeNoise;

  return 1 - smoothstep(-1.8, 5.4, effectiveDist);
}

/**
 * Expansive, richly articulated crescent-sound & headland island SDF (~250m x 210m):
 * wide sunlit meadows, northern alpine massif + NE rolling highlands, SW sea-stack cape,
 * far-west forest-ringed flower sea, far-east farm valley, sheltered Harbor Bay, and ONE curving SE sandy beach.
 */
function createTerrainSampler(riverSamples: RiverSample[]) {
  return function terrainHeightAt(x: number, z: number): {
    y: number;
    islandSd: number;
    lakeNorm: number;
    riverDist: number;
    riverHalfW: number;
    waterfallDist: number;
    trailDist: number;
    farmRoadDist: number;
    harborRoadDist: number;
    flowerDist: number;
    flowerMeadowMask: number;
    sandyBeachMask: number;
  } {
    // Organic domain warp so headlands & coves sweep gracefully
    const wx = x + Math.sin(z * 0.032 + 0.4) * 5.8 + Math.cos(z * 0.072) * 2.0;
    const wz = z + Math.cos(x * 0.030 - 0.5) * 5.8 + Math.sin(x * 0.068) * 2.0;

    const dCentralMeadow = sdCapsule(wx, wz, -15, -3, 20, 4, 28.0);
    const dNorthMountain = sdCapsule(wx, wz, -60, -54, -8, -62, 26.0);
    const dNorthEastHighland = sdCapsule(wx, wz, -4, -56, 48, -42, 23.0);
    const dLakeValley = sdCapsule(wx, wz, -32, -46, -32, -8, 22.5);
    // Asymmetric multi-fingered western & SW woodland peninsula (breaks the circular outline)
    const dWestRidgeNorth = sdCapsule(wx, wz, -34, 4, -80, -13, 16.5);
    const dWestRidgeMain = sdCapsule(wx, wz, -56, 3, -100, 12, 14.5);
    const dWestSpurSouth = sdCapsule(wx, wz, -72, 10, -89, 36, 11.5);
    const dWestPromontoryHook = sdCapsule(wx, wz, -85, 24, -71, 35, 7.5);
    const dSouthWestCape = sdCapsule(wx, wz, -30, 14, -42, 62, 17.0);
    const dEastFarmValley = sdCapsule(wx, wz, 22, -10, 86, -20, 27.0);
    const dEastOverlookBluff = sdCapsule(wx, wz, 82, -14, 96, 16, 19.0);
    const dSouthHarborCape = sdCapsule(wx, wz, 4, 14, 8, 42, 21.0);
    const dSouthEastSpit = sdCapsule(wx, wz, 28, 16, 88, 22, 20.5);

    let islandSd = smin(dCentralMeadow, dNorthMountain, 13.0);
    islandSd = smin(islandSd, dNorthEastHighland, 12.5);
    islandSd = smin(islandSd, dLakeValley, 11.5);
    islandSd = smin(islandSd, dWestRidgeNorth, 10.5);
    islandSd = smin(islandSd, dWestRidgeMain, 10.0);
    islandSd = smin(islandSd, dWestSpurSouth, 9.0);
    islandSd = smin(islandSd, dWestPromontoryHook, 7.0);
    islandSd = smin(islandSd, dSouthWestCape, 11.0);
    islandSd = smin(islandSd, dEastFarmValley, 13.0);
    islandSd = smin(islandSd, dEastOverlookBluff, 10.5);
    islandSd = smin(islandSd, dSouthHarborCape, 11.0);
    islandSd = smin(islandSd, dSouthEastSpit, 12.0);

    // Multi-frequency rocky headland & cove shoreline detail
    const coastNoise =
      Math.sin(x * 0.065 + z * 0.048) * 2.5 +
      Math.cos(x * 0.125 - z * 0.098) * 1.45 +
      Math.sin(x * 0.23 + z * 0.19) * 0.65;
    islandSd += coastNoise;

    // Carve distinct scenic bays & irregular crooked fjord inlets
    const dHarborBay = sdEllipse(x, z, 6.5, 65.0, 16.5, 22.0, 0.05);
    const dBeachCove = sdEllipse(x, z, 58.0, 54.0, 29.0, 21.0, -0.20);
    const dNorthEastBay = sdEllipse(x, z, 28.0, -76.0, 20.0, 16.0, 0.25);

    // Warped coordinates for irregular western & SW coastal lagoons/inlets
    const ex = x + Math.sin(z * 0.105 + 0.7) * 4.5 + Math.cos(x * 0.09 - z * 0.08) * 2.5;
    const ez = z + Math.cos(x * 0.095 - 0.5) * 4.2 + Math.sin(z * 0.085 + x * 0.07) * 2.2;
    const dNorthWestSound = smin(
      sdCapsule(ex, ez, -62.0, -45.0, -88.0, -34.0, 14.0),
      sdCapsule(ex, ez, -74.0, -35.0, -96.0, -18.0, 9.5),
      5.0
    );
    const dWestCoveMid = smin(
      sdCapsule(ex, ez, -99.0, -9.0, -116.0, 2.0, 8.5),
      sdCapsule(ex, ez, -103.0, 4.0, -114.0, 18.0, 6.5),
      4.0
    );
    // Multi-lobed crooked fjord-lagoon beside the flower sea (breaks any oval/circle silhouette)
    let dSouthWestEstuary = smin(
      sdCapsule(ex, ez, -55.0, 52.0, -64.0, 31.0, 9.2),
      sdCapsule(ex, ez, -64.0, 33.0, -78.0, 41.0, 7.6),
      4.5
    );
    dSouthWestEstuary = smin(
      dSouthWestEstuary,
      sdCapsule(ex, ez, -58.0, 44.0, -72.0, 58.0, 11.0),
      5.0
    );
    // Rocky headland finger & small inner islet jutting into the SW bay for natural irregularity
    const dSwInnerSpit = sdCapsule(ex, ez, -52.0, 29.0, -62.5, 36.5, 3.8);
    dSouthWestEstuary = smax(dSouthWestEstuary, -dSwInnerSpit, 2.2);

    islandSd = smax(islandSd, -dHarborBay, 5.0);
    islandSd = smax(islandSd, -dBeachCove, 6.5);
    islandSd = smax(islandSd, -dNorthEastBay, 6.5);
    islandSd = smax(islandSd, -dNorthWestSound, 5.5);
    islandSd = smax(islandSd, -dWestCoveMid, 4.5);
    islandSd = smax(islandSd, -dSouthWestEstuary, 4.0);

    // SINGLE Sandy Beach Edge strictly along the SE Crescent Bay (X in [24, 92], Z > 18)
    const inBeachSectorX = smoothstep(21.0, 30.0, x) * (1 - smoothstep(84.0, 94.0, x));
    const inBeachSectorZ = smoothstep(16.0, 24.0, z);
    const sandySector = inBeachSectorX * inBeachSectorZ;

    let y = PLATEAU_Y;
    let sandyBeachMask = 0;

    if (sandySector > 0.02) {
      const sandShelf = smoothstep(-10.5, 1.6, islandSd);
      const seaFloor = smoothstep(0.6, 9.5, islandSd);
      const yBeach = lerp(PLATEAU_Y, SEA_LEVEL - 0.12, sandShelf) - seaFloor * 2.95;

      const bluffT = smoothstep(-3.8, 4.2, islandSd);
      const yBluff = lerp(PLATEAU_Y, -4.6, bluffT);

      y = lerp(yBluff, yBeach, sandySector);
      sandyBeachMask =
        sandySector *
        smoothstep(-9.8, -4.2, islandSd) *
        (1 - smoothstep(1.1, 5.2, islandSd));
    } else {
      const bluffT = smoothstep(-3.8, 4.2, islandSd);
      y = lerp(PLATEAU_Y, -4.6, bluffT);
    }

    const coastBlend = smoothstep(-7.5, 2.0, islandSd);
    const hillNoise =
      Math.sin(x * 0.058 + 0.4) * Math.cos(z * 0.062 - 0.3) * 0.68 +
      Math.sin(x * 0.135 - z * 0.115) * 0.28;
    y += hillNoise * (1 - coastBlend) * 0.72;

    // 2. Grand Northern Alpine Mountain Chain + NE Rolling Highland + Headland Bluffs
    const mPeak = Math.exp(-(((x + 34.0) ** 2) / 360 + ((z + 64.0) ** 2) / 210));
    const mEastPeak = Math.exp(-(((x + 10.0) ** 2) / 250 + ((z + 68.0) ** 2) / 160));
    const mWestSpur = Math.exp(-(((x + 58.0) ** 2) / 260 + ((z + 54.0) ** 2) / 170));
    const neHighland = Math.exp(-(((x - 24.0) ** 2) / 340 + ((z + 44.0) ** 2) / 220)) * 4.4;
    const neKnoll = Math.exp(-(((x - 42.0) ** 2) / 260 + ((z + 38.0) ** 2) / 190)) * 3.1;
    const swPromontory = Math.exp(-(((x + 54.0) ** 2) / 140 + ((z - 58.0) ** 2) / 130)) * 4.6;
    const eastBluff = Math.exp(-(((x - 92.0) ** 2) / 150 + ((z - 12.0) ** 2) / 180)) * 2.8;

    const cragDetail =
      (Math.sin(x * 0.34 + 0.8) * Math.cos(z * 0.32) * 0.75 +
        Math.sin(x * 0.72 - z * 0.58) * 0.32) *
      Math.min(1, mPeak + mEastPeak + mWestSpur + swPromontory * 0.2);
    y +=
      (mPeak * 16.8 + mEastPeak * 11.2 + mWestSpur * 9.5 + neHighland + neKnoll + swPromontory + eastBluff + cragDetail) *
      (1 - coastBlend * 0.58);

    // Level sunlit crest pad on NE Highland for Ancient Ginkgo Landmark
    const ginkgoPad = Math.exp(-(((x - GINKGO_CENTER.x) ** 2) / 30 + ((z - GINKGO_CENTER.z) ** 2) / 30));
    y = lerp(y, 4.35, ginkgoPad * 0.85);

    // 3. Organic Multi-Pocket Woodland Flower Sea Drift (non-circular meandering clearings)
    const flowerField = evaluateFlowerField(x, z);
    const flowerMeadowMask = flowerField * (1 - coastBlend);
    const flowerDist = (1 - flowerField) * 14.0;
    if (flowerMeadowMask > 0.02) {
      const targetFlowerY =
        0.24 +
        Math.sin(x * 0.11 + 0.4) * Math.cos(z * 0.12 - 0.3) * 0.26 +
        smoothstep(-78, -96, x) * 0.34;
      y = lerp(y, targetFlowerY, flowerMeadowMask * 0.78);
    }

    // 4. Grand Forest Waterfall Amphitheater Gorge Carving
    const wfSeg = distToSegment2D(x, z, -34.6, -56.2, -31.2, -37.2);
    const wfCarve = (1 - smoothstep(1.8, 6.0, wfSeg.dist)) * smoothstep(0.0, 0.22, wfSeg.t);
    y -= wfCarve * 3.1;

    // 5. Spacious Island Dirt Road & Trail Network
    const trailDist = Math.min(
      distToSegment2D(x, z, -8.5, 4.4, -21.0, 7.0).dist,
      distToSegment2D(x, z, -21.0, 7.0, -34.0, 8.0).dist,
      distToSegment2D(x, z, -34.0, 8.0, -54.0, 12.5).dist,
      distToSegment2D(x, z, -54.0, 12.5, -67.0, 9.5).dist,
      distToSegment2D(x, z, -67.0, 9.5, -77.5, 8.0).dist
    );

    const farmRoadDist = Math.min(
      distToSegment2D(x, z, 8.8, 1.0, 28.0, -5.0).dist,
      distToSegment2D(x, z, 28.0, -5.0, 48.0, -14.0).dist,
      distToSegment2D(x, z, 48.0, -14.0, 64.5, -22.0).dist
    );

    const harborRoadDist = Math.min(
      distToSegment2D(x, z, 1.65, 6.8, 4.0, 24.5).dist,
      distToSegment2D(x, z, 4.0, 24.5, 6.5, 44.0).dist
    );

    const bridgeApproach = Math.exp(-(((x + 34.0) ** 2) / 72 + ((z - 8.0) ** 2) / 20));
    y = lerp(y, PLATEAU_Y, bridgeApproach * 0.8);

    const quayApproach = Math.exp(-(((x - 6.5) ** 2) / 48 + ((z - 42.4) ** 2) / 22));
    y = lerp(y, PLATEAU_Y - 0.04, quayApproach * 0.86);

    // 6. Flat Homestead Plateaus: Spacious Villa Meadow & Far-East Valley Farm
    const dxVilla = Math.max(0, Math.max(-15.0 - x, x - 15.0));
    const dzVilla = Math.max(0, Math.max(-12.5 - z, z - 12.5));
    const villaBlend = smoothstep(0.0, 6.5, Math.hypot(dxVilla, dzVilla));
    y = lerp(PLATEAU_Y, y, villaBlend);

    const dxFarm = Math.max(0, Math.max(62.2 - x, x - 81.8));
    const dzFarm = Math.max(0, Math.max(-36.5 - z, z - 5.8));
    const farmBlend = smoothstep(0.0, 5.5, Math.hypot(dxFarm, dzFarm));
    y = lerp(PLATEAU_Y, y, farmBlend);

    const dxMuseum = Math.max(0, Math.max(15.8 - x, x - 25.2));
    const dzMuseum = Math.max(0, Math.max(8.2 - z, z - 16.8));
    const museumBlend = smoothstep(0.0, 4.2, Math.hypot(dxMuseum, dzMuseum));
    y = lerp(PLATEAU_Y, y, museumBlend);

    // 7. Forest Lake Basin
    const lakeNorm = evaluateLakeNorm(x, z);
    if (lakeNorm < 1.35) {
      const basinMask = 1 - smoothstep(0.58, 1.18, lakeNorm);
      const targetLakeFloor = -2.42 + lakeNorm * 0.58;
      y = lerp(y, Math.min(y, targetLakeFloor), basinMask);
    }

    // 8. Winding River Channel Connecting Lake to Sea
    const { dist: riverDist, sample: rSample } = queryNearestRiver(x, z, riverSamples);
    if (riverDist < rSample.halfW + 2.8) {
      const bankMask = 1 - smoothstep(rSample.halfW * 0.45, rSample.halfW + 2.1, riverDist);
      const riverbedY = rSample.waterY - 0.98;
      y = lerp(y, Math.min(y, riverbedY), bankMask);
    }

    return {
      y,
      islandSd,
      lakeNorm,
      riverDist,
      riverHalfW: rSample.halfW,
      waterfallDist: wfSeg.dist,
      trailDist,
      farmRoadDist,
      harborRoadDist,
      flowerDist,
      flowerMeadowMask,
      sandyBeachMask,
    };
  };
}

function buildRiverWaterMesh(
  samples: RiverSample[],
  mat: THREE.Material
): THREE.Mesh {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const nx = -s.tz;
    const nz = s.tx;
    const w = s.halfW + 0.35;

    positions.push(s.x - nx * w, s.waterY, s.z - nz * w);
    positions.push(s.x + nx * w, s.waterY, s.z + nz * w);
    uvs.push(0, s.t * 10);
    uvs.push(1, s.t * 10);

    if (i < samples.length - 1) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/** Build realistic arched wooden footbridge over the river */
function buildRiverFootbridge(
  oakMat: THREE.Material,
  barkMat: THREE.Material
): THREE.Group {
  const bridge = new THREE.Group();
  const span = 7.6;
  const width = 1.85;
  const plankCount = 28;
  const archRise = 0.38;
  const baseY = PLATEAU_Y + 0.02;

  const archY = (x: number) => {
    const u = Math.min(1, Math.abs(x) / (span * 0.5));
    return baseY + archRise * (1 - u * u);
  };

  for (const px of [-2.4, -1.1, 1.1, 2.4]) {
    const deckH = archY(px);
    for (const pz of [-width * 0.44, width * 0.44]) {
      const pileH = deckH - (LAKE_LEVEL - 1.0);
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, pileH, 10), barkMat);
      pile.position.set(px, deckH - pileH * 0.5, pz);
      pile.castShadow = true;
      pile.receiveShadow = true;
      bridge.add(pile);
    }
  }

  for (let i = 0; i < plankCount; i++) {
    const u = i / (plankCount - 1) - 0.5;
    const x = u * (span - 0.25);
    const y = archY(x);
    const slope = -2 * archRise * (x / ((span * 0.5) * (span * 0.5)));

    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.055, width), oakMat);
    plank.position.set(x, y + 0.02, 0);
    plank.rotation.z = Math.atan(slope);
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridge.add(plank);
  }

  const segs = 12;
  for (let i = 0; i < segs; i++) {
    const x1 = -span * 0.5 + (i * span) / segs;
    const x2 = -span * 0.5 + ((i + 1) * span) / segs;
    const xm = (x1 + x2) * 0.5;
    const y1 = archY(x1);
    const y2 = archY(x2);
    const segLen = Math.hypot(x2 - x1, y2 - y1) + 0.02;
    const ang = Math.atan2(y2 - y1, x2 - x1);

    for (const pz of [-width * 0.45, width * 0.45]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.14, 0.11), oakMat);
      beam.position.set(xm, (y1 + y2) * 0.5 - 0.07, pz);
      beam.rotation.z = ang;
      beam.castShadow = true;
      bridge.add(beam);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.075, 0.09), oakMat);
      rail.position.set(xm, (y1 + y2) * 0.5 + 0.78, pz);
      rail.rotation.z = ang;
      rail.castShadow = true;
      bridge.add(rail);

      const midRail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.05, 0.06), oakMat);
      midRail.position.set(xm, (y1 + y2) * 0.5 + 0.42, pz);
      midRail.rotation.z = ang;
      midRail.castShadow = true;
      bridge.add(midRail);
    }
  }

  for (const px of [-span * 0.48, -span * 0.24, 0, span * 0.24, span * 0.48]) {
    const py = archY(px);
    for (const pz of [-width * 0.45, width * 0.45]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), oakMat);
      post.position.set(px, py + 0.42, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      bridge.add(post);
    }
  }

  return bridge;
}

/** Build coastal harbor quay, wide timber dock pier, dockside cargo & moored 9.2m passenger-and-cargo cabin speedboat */
function buildHarborAndBoat(mats: {
  stone: THREE.Material;
  oak: THREE.Material;
  bark: THREE.Material;
  hullWood: THREE.Material;
  hullTrim: THREE.Material;
  iron: THREE.Material;
  rope: THREE.Material;
  warmGlow: THREE.Material;
}): { harbor: THREE.Group; boat: THREE.Group } {
  const harbor = new THREE.Group();
  // Anchored along sheltered South-Center Harbor Bay shore (quay at X=6.5, Z=44.5)
  harbor.position.set(6.5, 0, 44.5);

  const deckY = -0.82; // 0.83m comfortably above SEA_LEVEL (-1.65)
  const deckW = 3.1;
  const pierLen = 16.5; // world Z: 45.1 .. 61.6 into deep harbor bay

  // 1. Granite Quay Seawall & Stepped Stone Approach
  const quay = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.0, 2.6), mats.stone);
  quay.position.set(0, deckY - 0.88, -0.35);
  quay.castShadow = true;
  quay.receiveShadow = true;
  harbor.add(quay);

  for (let s = 0; s < 3; s++) {
    const stepY = lerp(-0.18, deckY + 0.12, s / 2);
    const stepZ = -1.25 + s * 0.72;
    const st = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.34, 0.78), mats.stone);
    st.position.set(0, stepY, stepZ);
    st.castShadow = true;
    st.receiveShadow = true;
    harbor.add(st);
  }

  // 2. Heavy Timber Pier Pilings, Mooring Bollards, Stringers & Oak Planks
  for (let pz = 1.2; pz <= pierLen; pz += 2.6) {
    for (const px of [-deckW * 0.44, deckW * 0.44]) {
      const isBollard = pz > 3.2;
      const topH = isBollard ? deckY + 0.48 : deckY;
      const botH = SEA_LEVEL - 2.6;
      const h = topH - botH;
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, h, 10), mats.bark);
      piling.position.set(px, botH + h * 0.5, pz);
      piling.castShadow = true;
      piling.receiveShadow = true;
      harbor.add(piling);
    }
  }

  for (const px of [-deckW * 0.38, 0, deckW * 0.38]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, pierLen), mats.oak);
    beam.position.set(px, deckY - 0.09, pierLen * 0.5 + 0.55);
    beam.castShadow = true;
    harbor.add(beam);
  }

  const plankCount = 48;
  for (let i = 0; i < plankCount; i++) {
    const pz = 0.7 + (i * (pierLen - 0.3)) / (plankCount - 1);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.065, 0.26), mats.oak);
    plank.position.set(0, deckY + 0.03, pz);
    plank.castShadow = true;
    plank.receiveShadow = true;
    harbor.add(plank);
  }

  // 3. East Side L-Shaped Boarding & Cargo Finger Pier (slip around Z=9.2..12.8)
  const fingerZ = 9.2;
  const fingerLen = 5.0;
  for (const px of [deckW * 0.5 + 2.3, deckW * 0.5 + fingerLen - 0.3]) {
    for (const pz of [fingerZ - 0.62, fingerZ + 0.62]) {
      const topH = deckY + 0.44;
      const botH = SEA_LEVEL - 2.6;
      const h = topH - botH;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, h, 10), mats.bark);
      p.position.set(px, botH + h * 0.5, pz);
      p.castShadow = true;
      harbor.add(p);
    }
  }
  for (const pz of [fingerZ - 0.48, fingerZ + 0.48]) {
    const fBeam = new THREE.Mesh(new THREE.BoxGeometry(fingerLen, 0.16, 0.14), mats.oak);
    fBeam.position.set(deckW * 0.5 + fingerLen * 0.5, deckY - 0.08, pz);
    harbor.add(fBeam);
  }
  for (let i = 0; i < 16; i++) {
    const px = deckW * 0.5 + 0.2 + (i * (fingerLen - 0.35)) / 15;
    const fPlank = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.06, 1.5), mats.oak);
    fPlank.position.set(px, deckY + 0.025, fingerZ);
    fPlank.castShadow = true;
    fPlank.receiveShadow = true;
    harbor.add(fPlank);
  }

  // Twin Warm Harbor Lantern Posts
  for (const lz of [6.4, pierLen + 0.15]) {
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 2.25, 8), mats.iron);
    lampPost.position.set(-deckW * 0.43, deckY + 1.12, lz);
    lampPost.castShadow = true;
    harbor.add(lampPost);
    const lampCap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.14, 8), mats.iron);
    lampCap.position.set(-deckW * 0.43, deckY + 2.3, lz);
    harbor.add(lampCap);
    const lampBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.15, 8), mats.warmGlow);
    lampBulb.position.set(-deckW * 0.43, deckY + 2.16, lz);
    harbor.add(lampBulb);
  }

  // Dockside Cargo Crates, Barrel & Coiled Mooring Rope staged for loading
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.055, 8, 18), mats.rope);
  coil.rotation.x = Math.PI * 0.5;
  coil.position.set(deckW * 0.24, deckY + 0.1, pierLen - 1.1);
  harbor.add(coil);

  for (const [cx, cy, cz, w, h, d, ry] of [
    [-deckW * 0.24, deckY + 0.32, 4.8, 0.78, 0.54, 0.62, 0.12],
    [-deckW * 0.2, deckY + 0.78, 4.78, 0.58, 0.38, 0.48, -0.18],
    [deckW * 0.22, deckY + 0.28, 7.6, 0.72, 0.48, 0.56, 0.06],
  ] as const) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.oak);
    crate.position.set(cx, cy, cz);
    crate.rotation.y = ry;
    crate.castShadow = true;
    crate.receiveShadow = true;
    harbor.add(crate);
  }
  const dockBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.24, 0.72, 12), mats.hullTrim);
  dockBarrel.position.set(deckW * 0.24, deckY + 0.4, 8.35);
  dockBarrel.castShadow = true;
  harbor.add(dockBarrel);

  // 4. LARGER 9.2m PASSENGER & CARGO CABIN SPEEDBOAT (载人装货快艇)
  const boat = new THREE.Group();
  // Moored neatly in deep calm bay alongside the East berth (world ~(11.2, SEA_LEVEL, 58.6))
  boat.position.set(4.7, SEA_LEVEL + 0.06, 14.1);
  boat.rotation.y = 0.14;

  const hullNavyMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e364f,
    roughness: 0.26,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    side: THREE.DoubleSide,
  });
  const cabinCreamMat = new THREE.MeshPhysicalMaterial({
    color: 0xece8de,
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.7,
    clearcoatRoughness: 0.15,
  });
  const cushionMat = new THREE.MeshStandardMaterial({
    color: 0xd9cfb8,
    roughness: 0.76,
    metalness: 0.0,
  });
  const glassTintMat = new THREE.MeshPhysicalMaterial({
    color: 0x3f5e73,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.62,
    clearcoat: 1.0,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd6dce2,
    roughness: 0.18,
    metalness: 0.92,
  });

  // 4a. Deep-V Planing Speedboat Hull (9.2m long x 2.75m wide)
  const hullLen = 9.2;
  const slices = 28;
  const rings = 11;
  const hPos: number[] = [];
  const hUvs: number[] = [];
  const hIdx: number[] = [];

  for (let i = 0; i <= slices; i++) {
    const u = i / slices; // 0 = stern (-4.6), 1 = sharp planing bow (+4.6)
    const z = lerp(-hullLen * 0.5, hullLen * 0.5, u);
    const beamFactor =
      u > 0.42
        ? Math.pow(Math.sin(((1 - u) / 0.58) * Math.PI * 0.5), 0.78)
        : 0.86 + 0.14 * Math.sin((u / 0.42) * Math.PI * 0.5);
    const halfBeam = 1.38 * Math.max(0.015, beamFactor);
    const sheerY = 0.76 + (u > 0.55 ? Math.pow((u - 0.55) / 0.45, 1.7) * 0.34 : 0);
    const keelY = -0.52 + (u > 0.74 ? Math.pow((u - 0.74) / 0.26, 2) * 0.58 : 0);

    for (let j = 0; j < rings; j++) {
      const v = (j / (rings - 1)) * 2 - 1;
      const absV = Math.abs(v);
      // Distinct planing chine + flared topside
      const px = Math.sign(v) * halfBeam * (absV < 0.55 ? absV * 1.45 : 0.8 + (absV - 0.55) * 0.44);
      const py =
        absV < 0.55
          ? lerp(keelY, keelY + 0.52, absV / 0.55)
          : lerp(keelY + 0.52, sheerY, (absV - 0.55) / 0.45);
      hPos.push(px, py, z);
      hUvs.push(u * 3, (v + 1) * 0.5);
    }

    if (i < slices) {
      for (let j = 0; j < rings - 1; j++) {
        const a = i * rings + j;
        const b = a + 1;
        const c = (i + 1) * rings + j;
        const d = c + 1;
        hIdx.push(a, c, b, b, c, d);
      }
    }
  }
  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(hPos, 3));
  hullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(hUvs, 2));
  hullGeo.setIndex(hIdx);
  hullGeo.computeVertexNormals();

  const hullMesh = new THREE.Mesh(hullGeo, hullNavyMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  boat.add(hullMesh);

  // Cream fiberglass upper coaming & bow foredeck + transom cap
  const sternCap = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.88, 0.14), cabinCreamMat);
  sternCap.position.set(0, 0.34, -hullLen * 0.49);
  sternCap.castShadow = true;
  boat.add(sternCap);

  const foreDeck = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, 2.55), cabinCreamMat);
  foreDeck.position.set(0, 0.78, 2.35);
  foreDeck.castShadow = true;
  boat.add(foreDeck);

  // Teak-planked Aft Passenger & Cargo Cockpit Sole
  const cockpitDeck = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 4.9), mats.hullWood);
  cockpitDeck.position.set(0, 0.12, -1.75);
  cockpitDeck.receiveShadow = true;
  boat.add(cockpitDeck);

  // Swim platform at stern
  const swimPlatform = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.09, 0.52), mats.hullWood);
  swimPlatform.position.set(0, 0.14, -hullLen * 0.5 - 0.24);
  swimPlatform.castShadow = true;
  boat.add(swimPlatform);

  // 4b. Forward Enclosed Half-Cabin / Pilothouse (驾驶室)
  const cabinBase = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.72, 2.3), cabinCreamMat);
  cabinBase.position.set(0, 1.04, 1.05);
  cabinBase.castShadow = true;
  cabinBase.receiveShadow = true;
  boat.add(cabinBase);

  // Wraparound dark-framed tinted pilothouse glass windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.56, 1.92), glassTintMat);
  windshield.position.set(0, 1.56, 1.02);
  boat.add(windshield);

  for (const px of [-0.94, 0.94]) {
    for (const pz of [0.1, 1.92]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.08), mats.iron);
      mullion.position.set(px, 1.56, pz);
      boat.add(mullion);
    }
  }

  // Hardtop Cabin Roof + Radar/Light Mast + Navigation Lights
  const hardtop = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.11, 2.65), cabinCreamMat);
  hardtop.position.set(0, 1.9, 0.85);
  hardtop.castShadow = true;
  boat.add(hardtop);

  const navMast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.62, 8), chromeMat);
  navMast.position.set(0, 2.24, 0.45);
  boat.add(navMast);
  const anchorLamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), mats.warmGlow);
  anchorLamp.position.set(0, 2.57, 0.45);
  boat.add(anchorLamp);

  // 4c. Passenger Bench Seating + Cargo Crates & Supply Cases on Aft Deck
  for (const side of [-1, 1]) {
    const benchBase = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 2.45), cabinCreamMat);
    benchBase.position.set(side * 0.84, 0.32, -1.05);
    benchBase.castShadow = true;
    boat.add(benchBase);
    const benchPad = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 2.42), cushionMat);
    benchPad.position.set(side * 0.84, 0.53, -1.05);
    boat.add(benchPad);
  }
  // Aft transom passenger seat cushion
  const sternSeat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 0.42), cushionMat);
  sternSeat.position.set(0, 0.48, -4.02);
  boat.add(sternSeat);

  // Loaded Wooden Cargo Crates & Supply Chests on Aft Cargo Bay
  for (const [cx, cy, cz, cw, ch, cd, ry] of [
    [-0.28, 0.42, -2.55, 0.72, 0.52, 0.64, 0.08],
    [0.42, 0.38, -2.65, 0.58, 0.44, 0.56, -0.14],
    [-0.08, 0.86, -2.6, 0.52, 0.36, 0.48, 0.22],
    [0.05, 0.36, -1.55, 0.68, 0.4, 0.54, -0.05],
  ] as const) {
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), mats.oak);
    cargo.position.set(cx, cy, cz);
    cargo.rotation.y = ry;
    cargo.castShadow = true;
    cargo.receiveShadow = true;
    boat.add(cargo);
  }

  // 4d. Twin Outboard Marine Engines + Stainless Bow Rail
  for (const ex of [-0.52, 0.52]) {
    const cowling = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.58), mats.iron);
    cowling.position.set(ex, 0.66, -hullLen * 0.5 - 0.36);
    cowling.castShadow = true;
    boat.add(cowling);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.28), mats.iron);
    leg.position.set(ex, 0.06, -hullLen * 0.5 - 0.32);
    boat.add(leg);
  }

  // Stainless bow rail posts
  for (const [bx, bz] of [
    [-0.86, 2.3],
    [0.86, 2.3],
    [-0.48, 3.65],
    [0.48, 3.65],
    [0, 4.35],
  ] as const) {
    const railPost = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 6), chromeMat);
    railPost.position.set(bx, 1.02, bz);
    boat.add(railPost);
  }

  // Fore & Aft Mooring Lines tying Speedboat to Finger Pier and Main Pier Bollards
  const bowBollardLocal = new THREE.Vector3(deckW * 0.5 + fingerLen - 0.3, deckY + 0.32, fingerZ + 0.62);
  const boatBowWorld = new THREE.Vector3(0, 0.96, hullLen * 0.39).applyEuler(boat.rotation).add(boat.position);
  const bowMid = bowBollardLocal.clone().lerp(boatBowWorld, 0.5);
  bowMid.y -= 0.28;
  const bowRope = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([bowBollardLocal, bowMid, boatBowWorld]), 14, 0.022, 6, false),
    mats.rope
  );
  bowRope.castShadow = true;
  harbor.add(bowRope);

  const sternBollardLocal = new THREE.Vector3(deckW * 0.44, deckY + 0.34, 11.6);
  const boatSternWorld = new THREE.Vector3(-0.98, 0.78, -hullLen * 0.36).applyEuler(boat.rotation).add(boat.position);
  const sternMid = sternBollardLocal.clone().lerp(boatSternWorld, 0.5);
  sternMid.y -= 0.25;
  const sternRope = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([sternBollardLocal, sternMid, boatSternWorld]), 14, 0.022, 6, false),
    mats.rope
  );
  sternRope.castShadow = true;
  harbor.add(sternRope);

  harbor.add(boat);
  return { harbor, boat };
}

/** Build the towering Landmark Ancient Ginkgo Tree (百年银杏树王) on the NE Highland */
function buildAncientGinkgoLandmark(
  mats: {
    bark: THREE.Material;
    ginkgoLeaf: THREE.Material;
    stone: THREE.Material;
    oak: THREE.Material;
  },
  groundY: number
): THREE.Group {
  const landmark = new THREE.Group();
  landmark.position.set(GINKGO_CENTER.x, groundY, GINKGO_CENTER.z);

  // 1. Weathered Circular Fieldstone Root Terrace & Root-Hugging Stones
  const terrace = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 3.15, 0.56, 16), mats.stone);
  terrace.position.set(0, 0.12, 0);
  terrace.castShadow = true;
  terrace.receiveShadow = true;
  landmark.add(terrace);

  const rimStoneGeo = createCraggyRockGeometry(0.55, 1, 77);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2;
    const st = new THREE.Mesh(rimStoneGeo, mats.stone);
    st.position.set(Math.cos(a) * 2.85, 0.08, Math.sin(a) * 2.85);
    st.scale.set(1.1 + (i % 3) * 0.25, 0.65, 0.95);
    st.rotation.y = a;
    st.castShadow = true;
    st.receiveShadow = true;
    landmark.add(st);
  }

  // 2. Massive Fluted Trunk + 6 Buttress Roots + Sweeping Primary & Secondary Boughs
  const trunkParts: THREE.BufferGeometry[] = [];
  const mainTrunk = new THREE.CylinderGeometry(0.56, 0.96, 5.2, 12);
  mainTrunk.translate(0, 2.75, 0);
  trunkParts.push(mainTrunk);

  for (let r = 0; r < 6; r++) {
    const a = (r / 6) * Math.PI * 2;
    const root = new THREE.CylinderGeometry(0.18, 0.34, 1.85, 7);
    root.translate(0, 0.9, 0);
    root.rotateZ(0.75);
    root.rotateY(a);
    root.translate(Math.cos(a) * 0.48, 0.12, Math.sin(a) * 0.48);
    trunkParts.push(root);
  }

  const primaryBoughs = [
    { rx: 0.55, rz: 0.52, len: 4.4, y: 4.85, rTop: 0.18, rBot: 0.34 },
    { rx: -0.58, rz: -0.44, len: 4.2, y: 5.05, rTop: 0.17, rBot: 0.32 },
    { rx: 0.42, rz: -0.62, len: 4.1, y: 5.15, rTop: 0.17, rBot: 0.32 },
    { rx: -0.46, rz: 0.58, len: 4.0, y: 4.95, rTop: 0.16, rBot: 0.3 },
    { rx: 0.15, rz: 0.25, len: 3.8, y: 5.6, rTop: 0.16, rBot: 0.28 },
    { rx: -0.22, rz: -0.18, len: 3.6, y: 5.75, rTop: 0.15, rBot: 0.26 },
  ];
  for (const b of primaryBoughs) {
    const bough = new THREE.CylinderGeometry(b.rTop, b.rBot, b.len, 8);
    bough.translate(0, b.len * 0.5, 0);
    bough.rotateX(b.rx);
    bough.rotateZ(b.rz);
    bough.translate(0, b.y - 0.2, 0);
    trunkParts.push(bough);
  }

  const trunkMesh = new THREE.Mesh(safeMergeGeometries(trunkParts), mats.bark);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  landmark.add(trunkMesh);

  // 3. Towering Billowing Golden-Amber Ginkgo Crown (~13m tall x 13m span)
  const crownParts: THREE.BufferGeometry[] = [];
  const crownNodes = [
    { x: 0.0, y: 8.6, z: 0.0, s: 5.8 },
    { x: 2.5, y: 7.4, z: 1.9, s: 4.6 },
    { x: -2.4, y: 7.6, z: -1.8, s: 4.5 },
    { x: 1.9, y: 7.7, z: -2.3, s: 4.4 },
    { x: -2.1, y: 7.3, z: 2.2, s: 4.5 },
    { x: 3.6, y: 6.4, z: -0.4, s: 3.9 },
    { x: -3.5, y: 6.5, z: 0.5, s: 3.9 },
    { x: 0.3, y: 6.8, z: 3.5, s: 3.8 },
    { x: -0.4, y: 6.9, z: -3.4, s: 3.8 },
    { x: 0.0, y: 10.4, z: 0.2, s: 4.5 },
    { x: 1.2, y: 9.8, z: -1.1, s: 3.8 },
    { x: -1.3, y: 9.7, z: 1.0, s: 3.8 },
  ];
  for (let i = 0; i < crownNodes.length; i++) {
    const n = crownNodes[i];
    for (let k = 0; k < 4; k++) {
      const card = new THREE.PlaneGeometry(n.s, n.s);
      card.rotateX((seededRand(i, k, 81) - 0.5) * 0.85);
      card.rotateY((k / 4) * Math.PI + i * 0.42);
      card.rotateZ((seededRand(k, i, 82) - 0.5) * 0.4);
      card.translate(n.x, n.y, n.z);
      crownParts.push(card);
    }
  }
  const crownMesh = new THREE.Mesh(safeMergeGeometries(crownParts), mats.ginkgoLeaf);
  crownMesh.castShadow = true;
  crownMesh.receiveShadow = true;
  landmark.add(crownMesh);

  // 4. Fallen Golden Ginkgo Leaf Carpet around Stone Terrace & Grass
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xf1b936,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const leafSpotGeo = new THREE.CircleGeometry(0.24, 6);
  leafSpotGeo.rotateX(-Math.PI * 0.5);
  const leafCarpet = new THREE.InstancedMesh(leafSpotGeo, petalMat, 68);
  const ld = new THREE.Object3D();
  const lCol = new THREE.Color();
  for (let i = 0; i < 68; i++) {
    const a = seededRand(i, 1, 901) * Math.PI * 2;
    const rad = 2.95 + seededRand(i, 2, 902) * 4.4;
    ld.position.set(Math.cos(a) * rad, 0.04, Math.sin(a) * rad);
    ld.rotation.set(0, a, 0);
    ld.scale.setScalar(0.65 + seededRand(i, 3, 903) * 1.15);
    ld.updateMatrix();
    leafCarpet.setMatrixAt(i, ld.matrix);
    const s = 0.85 + seededRand(i, 4, 904) * 0.28;
    lCol.setRGB(0.96 * s, 0.72 * s, 0.18 * s);
    leafCarpet.setColorAt(i, lCol);
  }
  leafCarpet.instanceMatrix.needsUpdate = true;
  if (leafCarpet.instanceColor) leafCarpet.instanceColor.needsUpdate = true;
  leafCarpet.computeBoundingSphere();
  landmark.add(leafCarpet);

  // 5. Rustic Oak Viewing Bench beneath the Ginkgo Canopy
  const bench = new THREE.Group();
  bench.position.set(2.5, 0.08, 2.7);
  bench.rotation.y = 0.65;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.48), mats.oak);
  seat.position.set(0, 0.45, 0);
  seat.castShadow = true;
  bench.add(seat);
  for (const lx of [-0.66, 0.66]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.4), mats.stone);
    leg.position.set(lx, 0.22, 0);
    leg.castShadow = true;
    bench.add(leg);
  }
  landmark.add(bench);

  return landmark;
}

/** Build realistic grand three-tier cascading waterfall inside a towering forested rock gorge */
function buildForestWaterfall(
  mats: {
    rock: THREE.Material;
    mossRock: THREE.Material;
    waterfallSheet: THREE.Material;
    springWater: THREE.Material;
    foam: THREE.Material;
  }
): THREE.Group {
  const wf = new THREE.Group();

  const cliffGeo = createCraggyRockGeometry(1.25, 2, 19);
  const boulderGeo = createCraggyRockGeometry(0.85, 2, 42);

  const alcoveRocks: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; moss: boolean }> = [
    // Upper crest headwall & mountain spring shelf (Y ~ 10..13)
    { x: -34.5, y: 11.4, z: -57.8, sx: 4.8, sy: 4.0, sz: 2.8, ry: 0.15, moss: false },
    { x: -38.8, y: 10.6, z: -54.8, sx: 2.9, sy: 4.5, sz: 3.2, ry: 0.65, moss: true },
    { x: -30.0, y: 10.4, z: -54.5, sx: 2.9, sy: 4.3, sz: 3.1, ry: -0.55, moss: true },
    // Middle cliff walls & stepped bedrock shelves (Y ~ 4.5..7.5)
    { x: -33.4, y: 5.8, z: -50.6, sx: 3.8, sy: 2.4, sz: 2.3, ry: 0.1, moss: true },
    { x: -38.2, y: 6.8, z: -48.8, sx: 2.6, sy: 4.2, sz: 3.1, ry: 0.85, moss: false },
    { x: -28.6, y: 6.4, z: -48.5, sx: 2.6, sy: 4.0, sz: 3.0, ry: -0.75, moss: true },
    // Lower gorge buttresses & splash boulders flanking the plunge into Forest Lake
    { x: -32.2, y: 2.1, z: -44.2, sx: 3.9, sy: 1.9, sz: 2.3, ry: -0.15, moss: true },
    { x: -37.2, y: 3.2, z: -43.5, sx: 2.4, sy: 3.4, sz: 2.7, ry: 0.5, moss: false },
    { x: -27.4, y: 3.0, z: -43.0, sx: 2.5, sy: 3.2, sz: 2.6, ry: -0.6, moss: true },
    { x: -35.8, y: 0.25, z: -38.8, sx: 2.2, sy: 1.9, sz: 2.0, ry: 0.35, moss: true },
    { x: -26.8, y: 0.3, z: -38.5, sx: 2.1, sy: 1.85, sz: 1.95, ry: -0.4, moss: true },
    { x: -33.8, y: -0.45, z: -36.8, sx: 1.35, sy: 0.95, sz: 1.25, ry: 0.7, moss: false },
    { x: -28.6, y: -0.42, z: -36.6, sx: 1.4, sy: 0.9, sz: 1.3, ry: -0.5, moss: true },
  ];

  for (const r of alcoveRocks) {
    const m = new THREE.Mesh(r.moss ? cliffGeo : boulderGeo, r.moss ? mats.mossRock : mats.rock);
    m.position.set(r.x, r.y, r.z);
    m.scale.set(r.sx, r.sy, r.sz);
    m.rotation.y = r.ry;
    m.castShadow = true;
    m.receiveShadow = true;
    wf.add(m);
  }

  const buildCascadeSheet = (
    curvePoints: THREE.Vector3[],
    startHalfW: number,
    endHalfW: number,
    segs = 48
  ) => {
    const curve = new THREE.CatmullRomCurve3(curvePoints);
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const nx = -tan.z;
      const nz = tan.x;
      const len = Math.max(0.001, Math.hypot(nx, nz));
      const hw = lerp(startHalfW, endHalfW, Math.pow(t, 0.85));
      pos.push(p.x - (nx / len) * hw, p.y, p.z - (nz / len) * hw);
      pos.push(p.x + (nx / len) * hw, p.y, p.z + (nz / len) * hw);
      uvs.push(0, t * 6);
      uvs.push(1, t * 6);
      if (i < segs) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mats.waterfallSheet);
    mesh.receiveShadow = true;
    wf.add(mesh);
  };

  // Main Grand Three-Tier Cascade Curtain (starts high at y=11.6m, widens to ~8.2m at base plunge)
  buildCascadeSheet(
    [
      new THREE.Vector3(-34.4, 11.7, -55.4),
      new THREE.Vector3(-34.1, 11.1, -53.2),
      new THREE.Vector3(-33.5, 6.85, -50.6),
      new THREE.Vector3(-33.1, 6.45, -48.6),
      new THREE.Vector3(-32.4, 3.15, -44.6),
      new THREE.Vector3(-32.0, 2.85, -42.4),
      new THREE.Vector3(-31.4, 0.55, -39.4),
      new THREE.Vector3(-31.1, LAKE_LEVEL + 0.04, -36.8),
    ],
    1.65,
    4.1,
    56
  );

  // Secondary Split Side-Stream Cascade spilling off western mossy ledge
  buildCascadeSheet(
    [
      new THREE.Vector3(-35.9, 8.9, -51.8),
      new THREE.Vector3(-35.6, 6.5, -49.2),
      new THREE.Vector3(-34.9, 3.4, -45.5),
      new THREE.Vector3(-34.4, 1.35, -41.5),
      new THREE.Vector3(-33.7, LAKE_LEVEL + 0.04, -37.8),
    ],
    0.72,
    1.55,
    36
  );

  // Upper Mountain Spring Basin & Middle Shelf Plunge Pools
  const upperPool = new THREE.Mesh(new THREE.CircleGeometry(2.8, 22), mats.springWater);
  upperPool.rotation.x = -Math.PI * 0.5;
  upperPool.position.set(-34.4, 11.45, -54.8);
  wf.add(upperPool);

  const midPool = new THREE.Mesh(new THREE.CircleGeometry(3.0, 22), mats.springWater);
  midPool.rotation.x = -Math.PI * 0.5;
  midPool.position.set(-33.3, 6.55, -49.4);
  wf.add(midPool);

  // Cascading Whitewater Foam & Splash Rings at each tier drop + Lake Plunge
  for (const [fx, fy, fz, rx, rz] of [
    [-33.3, 6.62, -49.5, 2.9, 1.9],
    [-32.2, 2.95, -43.2, 3.6, 2.2],
    [-31.2, LAKE_LEVEL + 0.04, -36.9, 4.9, 3.6],
    [-33.6, LAKE_LEVEL + 0.035, -37.9, 2.3, 1.9],
  ] as const) {
    const foam = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), mats.foam);
    foam.rotation.x = -Math.PI * 0.5;
    foam.scale.set(rx, rz, 1);
    foam.position.set(fx, fy, fz);
    wf.add(foam);
  }

  return wf;
}

/** Build handcrafted weathered-oak A-frame swing set amid the forest-enclosed flower sea */
function buildFlowerSeaSwing(
  oakMat: THREE.Material,
  ironMat: THREE.Material,
  ropeMat: THREE.Material
): THREE.Group {
  const swing = new THREE.Group();

  const beamH = 2.75;
  const beamW = 2.45;
  const spreadZ = 1.02;
  const legLen = Math.hypot(beamH, spreadZ);
  const legTilt = Math.atan2(spreadZ, beamH);

  const legGeo = new THREE.CylinderGeometry(0.068, 0.088, legLen + 0.14, 12);
  for (const sx of [-beamW * 0.5 + 0.14, beamW * 0.5 - 0.14]) {
    for (const dir of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, oakMat);
      leg.position.set(sx, beamH * 0.5, dir * spreadZ * 0.5);
      leg.rotation.x = dir * legTilt;
      leg.castShadow = true;
      leg.receiveShadow = true;
      swing.add(leg);

      const shoe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.12, 10), ironMat);
      shoe.position.set(sx, 0.04, dir * spreadZ);
      shoe.castShadow = true;
      swing.add(shoe);
    }

    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, spreadZ * 1.45, 10), oakMat);
    brace.rotation.x = Math.PI * 0.5;
    brace.position.set(sx, 0.78, 0);
    brace.castShadow = true;
    swing.add(brace);

    const apex = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.24), ironMat);
    apex.position.set(sx, beamH, 0);
    apex.castShadow = true;
    swing.add(apex);
  }

  const topBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, beamW + 0.45, 14), oakMat);
  topBeam.rotation.z = Math.PI * 0.5;
  topBeam.position.set(0, beamH + 0.04, 0);
  topBeam.castShadow = true;
  topBeam.receiveShadow = true;
  swing.add(topBeam);

  const seatW = 0.92;
  const seatY = 0.64;
  const ropeLen = beamH - seatY;

  for (const rx of [-seatW * 0.42, seatW * 0.42]) {
    const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 8, 16), ironMat);
    clamp.rotation.y = Math.PI * 0.5;
    clamp.position.set(rx, beamH + 0.04, 0);
    swing.add(clamp);

    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, ropeLen, 8), ropeMat);
    rope.position.set(rx, seatY + ropeLen * 0.5, -0.04);
    rope.rotation.x = -0.04;
    rope.castShadow = true;
    swing.add(rope);
  }

  const seat = new THREE.Mesh(new THREE.BoxGeometry(seatW, 0.055, 0.34), oakMat);
  seat.position.set(0, seatY, -0.08);
  seat.rotation.x = -0.04;
  seat.castShadow = true;
  seat.receiveShadow = true;
  swing.add(seat);

  return swing;
}

function createDetailedFlowerClusterGeometries(): {
  stemGeo: THREE.BufferGeometry;
  petalGeo: THREE.BufferGeometry;
  centerGeo: THREE.BufferGeometry;
} {
  const stemParts: THREE.BufferGeometry[] = [];
  const petalParts: THREE.BufferGeometry[] = [];
  const centerParts: THREE.BufferGeometry[] = [];

  const blooms = [
    { x: 0.0, y: 0.45, z: 0.0, tiltX: 0.06, tiltZ: -0.07, scale: 1.04 },
    { x: 0.14, y: 0.36, z: 0.09, tiltX: 0.24, tiltZ: -0.22, scale: 0.88 },
    { x: -0.12, y: 0.39, z: -0.08, tiltX: -0.2, tiltZ: 0.18, scale: 0.92 },
    { x: -0.09, y: 0.28, z: 0.13, tiltX: 0.28, tiltZ: 0.16, scale: 0.72 },
    { x: 0.11, y: 0.31, z: -0.12, tiltX: -0.24, tiltZ: -0.19, scale: 0.76 },
  ];

  for (let l = 0; l < 8; l++) {
    const a = (l / 8) * Math.PI * 2 + 0.22;
    const leaf = new THREE.PlaneGeometry(0.06, 0.25, 1, 3);
    const lPos = leaf.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < lPos.count; v++) {
      const py = lPos.getY(v);
      const t = (py + 0.125) / 0.25;
      lPos.setX(v, lPos.getX(v) * (1 - t * 0.72));
      lPos.setZ(v, Math.sin(t * Math.PI * 0.5) * 0.05);
    }
    leaf.rotateX(-0.92);
    leaf.rotateY(a);
    leaf.translate(Math.sin(a) * 0.09, 0.08, Math.cos(a) * 0.09);
    stemParts.push(leaf);
  }

  for (const b of blooms) {
    const h = b.y;
    const stem = new THREE.CylinderGeometry(0.008, 0.013, h, 5);
    stem.translate(0, h * 0.5, 0);
    stem.rotateX(b.tiltX * 0.45);
    stem.rotateZ(b.tiltZ * 0.45);
    stem.translate(b.x * 0.45, 0, b.z * 0.45);
    stemParts.push(stem);

    const calyx = new THREE.ConeGeometry(0.032 * b.scale, 0.036 * b.scale, 6);
    calyx.rotateX(Math.PI + b.tiltX);
    calyx.rotateZ(b.tiltZ);
    calyx.translate(b.x, b.y - 0.015, b.z);
    stemParts.push(calyx);

    const center = new THREE.SphereGeometry(0.029 * b.scale, 8, 5);
    center.scale(1.0, 0.45, 1.0);
    center.rotateX(b.tiltX);
    center.rotateZ(b.tiltZ);
    center.translate(b.x, b.y + 0.009, b.z);
    centerParts.push(center);

    const numPetals = 10;
    const pLen = 0.095 * b.scale;
    const pWid = 0.042 * b.scale;
    const tiltMatrix = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(b.tiltX, 0, b.tiltZ)
    );

    for (let p = 0; p < numPetals; p++) {
      const ang = (p / numPetals) * Math.PI * 2;
      const petal = new THREE.PlaneGeometry(pWid, pLen, 1, 2);
      const pPos = petal.attributes.position as THREE.BufferAttribute;
      for (let v = 0; v < pPos.count; v++) {
        const py = pPos.getY(v);
        const t = (py + pLen * 0.5) / pLen;
        const widthProfile = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92);
        pPos.setX(v, pPos.getX(v) * (0.26 + widthProfile * 0.85));
        pPos.setZ(v, Math.pow(t, 1.35) * 0.024 * b.scale);
      }
      petal.translate(0, pLen * 0.52 + 0.014 * b.scale, 0);
      petal.rotateX(-Math.PI * 0.5 + (p % 2 === 0 ? 0.14 : 0.25));
      petal.rotateY(ang);
      petal.applyMatrix4(tiltMatrix);
      petal.translate(b.x, b.y, b.z);
      petalParts.push(petal);
    }
  }

  return {
    stemGeo: safeMergeGeometries(stemParts),
    petalGeo: safeMergeGeometries(petalParts),
    centerGeo: safeMergeGeometries(centerParts),
  };
}

function createLowWildflowerGroundcoverGeometries(): {
  leafGeo: THREE.BufferGeometry;
  bloomGeo: THREE.BufferGeometry;
} {
  const leafParts: THREE.BufferGeometry[] = [];
  const bloomParts: THREE.BufferGeometry[] = [];

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const r = 0.07 + (i % 2) * 0.04;
    const leaf = new THREE.CircleGeometry(0.055, 5);
    leaf.rotateX(-Math.PI * 0.5 + 0.25);
    leaf.rotateY(a);
    leaf.translate(Math.cos(a) * r, 0.045, Math.sin(a) * r);
    leafParts.push(leaf);
  }

  const buds = [
    { x: 0.0, y: 0.16, z: 0.02, s: 1.0 },
    { x: 0.09, y: 0.13, z: -0.05, s: 0.85 },
    { x: -0.08, y: 0.14, z: -0.04, s: 0.88 },
    { x: 0.04, y: 0.11, z: 0.09, s: 0.78 },
  ];
  for (const b of buds) {
    const stem = new THREE.CylinderGeometry(0.005, 0.007, b.y, 4);
    stem.translate(b.x, b.y * 0.5, b.z);
    leafParts.push(stem);

    for (let p = 0; p < 5; p++) {
      const ang = (p / 5) * Math.PI * 2;
      const pet = new THREE.PlaneGeometry(0.028 * b.s, 0.052 * b.s);
      pet.translate(0, 0.028 * b.s, 0);
      pet.rotateX(-Math.PI * 0.42);
      pet.rotateY(ang);
      pet.translate(b.x, b.y, b.z);
      bloomParts.push(pet);
    }
  }

  return {
    leafGeo: safeMergeGeometries(leafParts),
    bloomGeo: safeMergeGeometries(bloomParts),
  };
}

function createDetailedLavenderGeometries(): {
  stalkGeo: THREE.BufferGeometry;
  floretGeo: THREE.BufferGeometry;
} {
  const stalkParts: THREE.BufferGeometry[] = [];
  const floretParts: THREE.BufferGeometry[] = [];

  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2 + 0.35;
    const radOff = s === 0 ? 0.0 : 0.075;
    const ox = Math.cos(a) * radOff;
    const oz = Math.sin(a) * radOff;
    const h = 0.50 + (s % 3) * 0.09;

    const stalk = new THREE.CylinderGeometry(0.007, 0.012, h, 5);
    stalk.translate(0, h * 0.5, 0);
    stalk.rotateX((s % 2 === 0 ? 1 : -1) * 0.07);
    stalk.rotateZ((s % 3 === 0 ? -1 : 1) * 0.06);
    stalk.translate(ox, 0, oz);
    stalkParts.push(stalk);

    const leafA = new THREE.PlaneGeometry(0.032, 0.2);
    leafA.rotateX(-0.55);
    leafA.rotateY(s * 1.3);
    leafA.translate(ox, 0.095, oz);
    stalkParts.push(leafA);

    for (let f = 0; f < 6; f++) {
      const fy = h * 0.62 + f * 0.044;
      const rad = (0.038 - f * 0.004) * 1.12;
      const floret = new THREE.OctahedronGeometry(rad, 0);
      floret.scale(1.0, 1.38, 1.0);
      floret.rotateY(f * 0.7);
      floret.translate(ox, fy, oz);
      floretParts.push(floret);
    }
  }

  return {
    stalkGeo: safeMergeGeometries(stalkParts),
    floretGeo: safeMergeGeometries(floretParts),
  };
}

function createTallLupineSpikeGeometries(): {
  stalkGeo: THREE.BufferGeometry;
  spikeGeo: THREE.BufferGeometry;
} {
  const stalkParts: THREE.BufferGeometry[] = [];
  const spikeParts: THREE.BufferGeometry[] = [];

  for (let l = 0; l < 5; l++) {
    const a = (l / 5) * Math.PI * 2 + 0.2;
    const leaf = new THREE.PlaneGeometry(0.05, 0.26, 1, 2);
    leaf.rotateX(-0.88);
    leaf.rotateY(a);
    leaf.translate(Math.cos(a) * 0.08, 0.1, Math.sin(a) * 0.08);
    stalkParts.push(leaf);
  }

  const spires = [
    { x: 0.0, z: 0.0, h: 0.92, tiltX: 0.04, tiltZ: -0.05 },
    { x: 0.09, z: 0.06, h: 0.76, tiltX: 0.11, tiltZ: -0.09 },
    { x: -0.08, z: -0.05, h: 0.81, tiltX: -0.09, tiltZ: 0.08 },
  ];
  for (const sp of spires) {
    const stem = new THREE.CylinderGeometry(0.009, 0.016, sp.h, 5);
    stem.translate(0, sp.h * 0.5, 0);
    stem.rotateX(sp.tiltX);
    stem.rotateZ(sp.tiltZ);
    stem.translate(sp.x, 0, sp.z);
    stalkParts.push(stem);

    for (let w = 0; w < 8; w++) {
      const t = w / 7;
      const wy = sp.h * 0.54 + t * (sp.h * 0.45);
      const rad = lerp(0.054, 0.022, Math.pow(t, 0.9));
      const whorl = new THREE.DodecahedronGeometry(rad, 0);
      whorl.scale(1.0, 1.25, 1.0);
      whorl.rotateY(w * 0.65);
      whorl.translate(sp.x + Math.sin(sp.tiltZ) * wy * -0.5, wy, sp.z + Math.sin(sp.tiltX) * wy * 0.5);
      spikeParts.push(whorl);
    }
  }

  return {
    stalkGeo: safeMergeGeometries(stalkParts),
    spikeGeo: safeMergeGeometries(spikeParts),
  };
}

function createGrassTuftGeometry(bladeCount = 8, baseHeight = 0.28, spread = 0.22): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < bladeCount; i++) {
    const a = (i / bladeCount) * Math.PI * 2 + (seededRand(i, 3, 91) - 0.5) * 0.4;
    const h = baseHeight * (0.72 + seededRand(i, 4, 92) * 0.55);
    const w = 0.034;
    const g = new THREE.PlaneGeometry(w, h, 1, 3);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const t = (pos.getY(v) + h * 0.5) / h;
      pos.setX(v, pos.getX(v) * (1 - t * 0.85));
      pos.setZ(v, Math.pow(t, 1.7) * 0.09);
    }
    g.translate(0, h * 0.5, 0);
    g.rotateX(0.14 + seededRand(i, 5, 93) * 0.22);
    g.rotateY(a);
    g.translate(Math.sin(a) * spread * 0.35, 0, Math.cos(a) * spread * 0.35);
    blades.push(g);
  }
  return safeMergeGeometries(blades);
}

function createDetailedShrubGeometry(): THREE.BufferGeometry {
  const cards: THREE.BufferGeometry[] = [];
  const offsets = [
    { x: 0.0, y: 0.42, z: 0.0, s: 0.95 },
    { x: 0.24, y: 0.34, z: 0.16, s: 0.78 },
    { x: -0.22, y: 0.36, z: -0.14, s: 0.76 },
    { x: 0.05, y: 0.56, z: -0.1, s: 0.7 },
  ];
  for (let i = 0; i < offsets.length; i++) {
    const o = offsets[i];
    for (let k = 0; k < 2; k++) {
      const card = new THREE.PlaneGeometry(o.s, o.s * 0.88);
      card.rotateX((seededRand(i, k, 33) - 0.5) * 0.55);
      card.rotateY(i * 0.9 + k * 1.45);
      card.translate(o.x, o.y, o.z);
      cards.push(card);
    }
  }
  return safeMergeGeometries(cards);
}

function createRealisticOakGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const crownParts: THREE.BufferGeometry[] = [];

  const mainTrunk = new THREE.CylinderGeometry(0.14, 0.28, 2.5, 9);
  mainTrunk.translate(0, 1.25, 0);
  trunkParts.push(mainTrunk);

  const limbs = [
    { rx: 0.45, rz: 0.4, len: 1.5, y: 2.35 },
    { rx: -0.42, rz: -0.35, len: 1.45, y: 2.4 },
    { rx: 0.25, rz: -0.5, len: 1.4, y: 2.55 },
  ];
  for (const lb of limbs) {
    const branch = new THREE.CylinderGeometry(0.055, 0.11, lb.len, 7);
    branch.translate(0, lb.len * 0.5, 0);
    branch.rotateX(lb.rx);
    branch.rotateZ(lb.rz);
    branch.translate(0, lb.y - 0.15, 0);
    trunkParts.push(branch);
  }

  const sprigClusters = [
    { x: 0.0, y: 3.7, z: 0.0, s: 2.15 },
    { x: 0.72, y: 3.1, z: 0.42, s: 1.75 },
    { x: -0.7, y: 3.2, z: -0.35, s: 1.7 },
    { x: 0.15, y: 3.35, z: -0.75, s: 1.65 },
    { x: -0.35, y: 2.95, z: 0.68, s: 1.6 },
    { x: 0.0, y: 4.15, z: 0.15, s: 1.55 },
  ];
  for (let i = 0; i < sprigClusters.length; i++) {
    const c = sprigClusters[i];
    for (let k = 0; k < 3; k++) {
      const card = new THREE.PlaneGeometry(c.s, c.s);
      card.rotateX((seededRand(i, k, 11) - 0.5) * 0.75);
      card.rotateY((k / 3) * Math.PI + i * 0.5);
      card.rotateZ((seededRand(k, i, 12) - 0.5) * 0.35);
      card.translate(c.x, c.y, c.z);
      crownParts.push(card);
    }
  }

  return {
    trunkGeo: safeMergeGeometries(trunkParts),
    crownGeo: safeMergeGeometries(crownParts),
  };
}

function createRealisticPineGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const crownParts: THREE.BufferGeometry[] = [];

  const trunk = new THREE.CylinderGeometry(0.08, 0.22, 4.4, 9);
  trunk.translate(0, 2.2, 0);
  trunkParts.push(trunk);

  const tiers = [
    { y: 2.35, r: 1.65, count: 5 },
    { y: 3.15, r: 1.4, count: 5 },
    { y: 3.9, r: 1.12, count: 4 },
    { y: 4.55, r: 0.85, count: 4 },
    { y: 5.05, r: 0.58, count: 3 },
  ];
  for (let t = 0; t < tiers.length; t++) {
    const tier = tiers[t];
    for (let k = 0; k < tier.count; k++) {
      const yaw = (k / tier.count) * Math.PI * 2 + t * 0.65;
      const card = new THREE.PlaneGeometry(tier.r * 1.45, tier.r * 1.25);
      card.rotateX(Math.PI * 0.32 + (seededRand(t, k, 21) - 0.5) * 0.24);
      card.rotateY(yaw);
      card.translate(Math.sin(yaw) * tier.r * 0.34, tier.y, Math.cos(yaw) * tier.r * 0.34);
      crownParts.push(card);
    }
  }

  return {
    trunkGeo: safeMergeGeometries(trunkParts),
    crownGeo: safeMergeGeometries(crownParts),
  };
}

export function buildIslandNatureScene(
  renderer: THREE.WebGLRenderer,
  _isSoftwareGl: boolean
): IslandNatureHandle {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex = createNatureTextures(maxAniso);

  const riverSamples = buildRiverSamples();
  const sampleTerrain = createTerrainSampler(riverSamples);

  const group = new THREE.Group();

  // =========================================================================
  // 1. CREATIVE ASYMMETRIC MULTI-PENINSULA ISLAND TERRAIN + SINGLE SE SANDY BEACH
  // =========================================================================
  const terrW = 350;
  const terrD = 290;
  const segX = 340;
  const segZ = 272;
  const terrGeo = new THREE.PlaneGeometry(terrW, terrD, segX, segZ);
  terrGeo.rotateX(-Math.PI * 0.5);
  terrGeo.translate(-8.0, 0, -4.0);

  const tPos = terrGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(tPos.count * 3);
  const col = new THREE.Color();

  const cGrass = new THREE.Color('#5F7A46');
  const cForestFloor = new THREE.Color('#465D33');
  const cFlowerGrass = new THREE.Color('#66844B');
  const cDirtTrail = new THREE.Color('#8A7455');
  const cDrySand = new THREE.Color('#D8CAA6');
  const cWarmSand = new THREE.Color('#C8B88E');
  const cWetSand = new THREE.Color('#978A6A');
  const cCoastalCliff = new THREE.Color('#706C62');
  const cSeabed = new THREE.Color('#436062');
  const cRock = new THREE.Color('#6F6C63');
  const cHighRock = new THREE.Color('#58564F');

  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    const sample = sampleTerrain(x, z);
    tPos.setY(i, sample.y);

    const n = seededRand(Math.round(x * 2), Math.round(z * 2), 13);

    if (sample.y < SEA_LEVEL - 0.55) {
      const depthMix = smoothstep(SEA_LEVEL - 0.55, -4.2, sample.y);
      col.copy(sample.sandyBeachMask > 0.05 ? cWetSand : cCoastalCliff).lerp(cSeabed, depthMix);
    } else if (sample.sandyBeachMask > 0.05) {
      const wetMix = smoothstep(SEA_LEVEL + 0.16, SEA_LEVEL - 0.25, sample.y);
      col.copy(cGrass).lerp(cDrySand, Math.min(1, sample.sandyBeachMask * 1.15));
      col.lerp(cWarmSand, sample.sandyBeachMask * 0.36);
      col.lerp(cWetSand, wetMix * 0.72);
    } else if (
      (sample.riverDist < sample.riverHalfW + 0.9 && sample.y < -0.25) ||
      (sample.lakeNorm < 1.18 && sample.y < -0.25)
    ) {
      col.copy(cForestFloor).lerp(cWetSand, 0.48);
    } else if (sample.islandSd > -3.0 && sample.y < -0.15) {
      const cliffMix = smoothstep(-0.15, SEA_LEVEL - 0.1, sample.y);
      col.copy(cGrass).lerp(cCoastalCliff, cliffMix * 0.88);
    } else if (sample.y > 2.2 && sample.flowerMeadowMask < 0.35) {
      const rockMix = smoothstep(2.1, 5.4, sample.y);
      col.copy(cForestFloor).lerp(cRock, rockMix).lerp(cHighRock, smoothstep(6.2, 13.5, sample.y));
    } else {
      const forestMask = smoothstep(-16.0, -28.0, x) * (1 - sample.flowerMeadowMask);
      col.copy(cGrass).lerp(cForestFloor, forestMask * 0.68);
      if (sample.flowerMeadowMask > 0.05) {
        col.lerp(cFlowerGrass, sample.flowerMeadowMask * 0.75);
      }
      if (sample.trailDist < 1.45 && x < -7.5 && x > -78.5) {
        const trailBlend = 1 - smoothstep(0.38, 1.45, sample.trailDist);
        col.lerp(cDirtTrail, trailBlend * 0.8);
      }
      if (sample.farmRoadDist < 1.45 && x > 8.2 && x < 65.0) {
        const roadBlend = 1 - smoothstep(0.38, 1.45, sample.farmRoadDist);
        col.lerp(cDirtTrail, roadBlend * 0.74);
      }
      if (sample.harborRoadDist < 1.4 && z > 6.4 && z < 44.5) {
        const hBlend = 1 - smoothstep(0.38, 1.4, sample.harborRoadDist);
        col.lerp(cDirtTrail, hBlend * 0.75);
      }
    }

    const vShift = 0.93 + n * 0.14;
    col.multiplyScalar(vShift);
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  terrGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrGeo.computeVertexNormals();

  const terrainUniforms = {
    uSeasonWeights: { value: new THREE.Vector4(1, 0, 0, 0) },
    uSnowCover: { value: 0 },
    uWetness: { value: 0 },
  };

  const terrainMat = new THREE.MeshStandardMaterial({
    map: tex.terrainDetailMap,
    bumpMap: tex.terrainDetailBump,
    bumpScale: 0.045,
    vertexColors: true,
    roughness: 0.93,
    metalness: 0.0,
  });
  terrainMat.customProgramCacheKey = () => 'island-terrain-seasonal-v1';
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSeasonWeights = terrainUniforms.uSeasonWeights;
    shader.uniforms.uSnowCover = terrainUniforms.uSnowCover;
    shader.uniforms.uWetness = terrainUniforms.uWetness;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTerrainWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec4 uSeasonWeights;
        uniform float uSnowCover;
        uniform float uWetness;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNorm;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float turfMask = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b) * 0.86) * 5.5, 0.0, 1.0);
        vec3 springCol = diffuseColor.rgb * vec3(1.04, 1.09, 0.95);
        vec3 summerCol = diffuseColor.rgb * vec3(0.91, 1.04, 0.88);
        vec3 autumnCol = diffuseColor.rgb * vec3(1.28, 0.95, 0.62);
        vec3 winterCol = diffuseColor.rgb * vec3(0.84, 0.85, 0.80);
        vec3 seasonTurf = springCol * uSeasonWeights.x + summerCol * uSeasonWeights.y + autumnCol * uSeasonWeights.z + winterCol * uSeasonWeights.w;
        diffuseColor.rgb = mix(diffuseColor.rgb, seasonTurf, turfMask * 0.82);

        float snowNoise = sin(vTerrainWorldPos.x * 0.23 + vTerrainWorldPos.z * 0.19) * 0.5 +
                          cos(vTerrainWorldPos.x * 0.53 - vTerrainWorldPos.z * 0.41) * 0.5;
        float elevSnow = smoothstep(${(SEA_LEVEL + 0.35).toFixed(2)}, ${(SEA_LEVEL + 2.6).toFixed(2)}, vTerrainWorldPos.y + snowNoise * 0.45);
        float slopeSnow = smoothstep(0.48, 0.84, vTerrainWorldNorm.y);
        float groundSnow = clamp(uSnowCover * elevSnow * slopeSnow * (0.85 + snowNoise * 0.25), 0.0, 0.92);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.89, 0.95), groundSnow);
        diffuseColor.rgb *= mix(1.0, 0.78, uWetness * (1.0 - groundSnow) * 0.72);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.26, uWetness * 0.75);`
      );
  };

  const terrainMesh = new THREE.Mesh(terrGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  group.add(terrainMesh);

  // =========================================================================
  // 2. SEA, SINGLE-BEACH SURF FOAM, HARBOR WITH SPEEDBOAT, LAKE, RIVER, BRIDGE & WATERFALL
  // =========================================================================
  const waterUniforms = {
    uTime: { value: 0 },
    uSkyZenith: { value: new THREE.Color('#487EC0') },
    uSkyHorizon: { value: new THREE.Color('#E8EAE5') },
    uSunDir: { value: new THREE.Vector3(-0.4, 0.7, 0.6).normalize() },
    uSunColor: { value: new THREE.Color('#FFF2DA') },
    uDeepWaterColor: { value: new THREE.Color('#26767F') },
    uRainIntensity: { value: 0 },
    uWindStrength: { value: 0.35 },
  };

  const applySkyReflectionWaterShader = (
    mat: THREE.MeshPhysicalMaterial,
    skyReflectStrength: number,
    deepTintWeight: number
  ) => {
    mat.customProgramCacheKey = () => `sky-water-${skyReflectStrength}-${deepTintWeight}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = waterUniforms.uTime;
      shader.uniforms.uSkyZenith = waterUniforms.uSkyZenith;
      shader.uniforms.uSkyHorizon = waterUniforms.uSkyHorizon;
      shader.uniforms.uSunDir = waterUniforms.uSunDir;
      shader.uniforms.uSunColor = waterUniforms.uSunColor;
      shader.uniforms.uDeepWaterColor = waterUniforms.uDeepWaterColor;
      shader.uniforms.uRainIntensity = waterUniforms.uRainIntensity;
      shader.uniforms.uWindStrength = waterUniforms.uWindStrength;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vWaterWorldPos;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform vec3 uSkyZenith;
          uniform vec3 uSkyHorizon;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform vec3 uDeepWaterColor;
          uniform float uRainIntensity;
          uniform float uWindStrength;
          varying vec3 vWaterWorldPos;`
        )
        .replace(
          '#include <opaque_fragment>',
          `float wSpeed = 0.65 + uWindStrength * 0.9;
          vec2 wp = vWaterWorldPos.xz;
          float waveA = sin(wp.x * 1.15 + uTime * 1.45 * wSpeed + wp.y * 0.55);
          float waveB = cos(wp.y * 1.55 - uTime * 1.25 * wSpeed + wp.x * 0.42);
          float waveC = sin((wp.x - wp.y) * 2.4 + uTime * 2.1 * wSpeed);
          vec2 rippleGrad = vec2(waveA * 0.055 + waveC * 0.032, waveB * 0.055 - waveC * 0.032) * (0.65 + uWindStrength * 0.8);

          if (uRainIntensity > 0.02) {
            vec2 cell = floor(wp * 1.35);
            vec2 f = fract(wp * 1.35) - 0.5;
            float seed = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
            float tRing = fract(uTime * 1.35 + seed);
            float dist = length(f);
            float ring = sin((dist - tRing * 0.48) * 38.0) * exp(-abs(dist - tRing * 0.48) * 18.0) * (1.0 - tRing);
            rippleGrad += normalize(f + 0.0001) * ring * 0.14 * uRainIntensity;
          }

          vec3 wNorm = normalize(vec3(rippleGrad.x, 1.0, rippleGrad.y));
          vec3 viewDirW = normalize(cameraPosition - vWaterWorldPos);
          vec3 reflDir = reflect(-viewDirW, wNorm);
          float fresnel = pow(1.0 - max(dot(viewDirW, wNorm), 0.0), 3.1);
          float reflMix = clamp(mix(0.24, 0.93, fresnel) * ${skyReflectStrength.toFixed(2)}, 0.0, 0.94);

          float skyElev = clamp(reflDir.y * 1.15, 0.0, 1.0);
          vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, pow(skyElev, 0.56));
          vec3 sDir = normalize(uSunDir);
          float sunGlint = pow(max(dot(reflDir, sDir), 0.0), 68.0);
          float sunHalo = pow(max(dot(reflDir, sDir), 0.0), 9.0) * 0.18;

          vec3 waterBase = mix(outgoingLight, uDeepWaterColor, ${deepTintWeight.toFixed(2)});
          outgoingLight = mix(waterBase, skyRefl, reflMix) + uSunColor * (sunGlint * 0.9 + sunHalo);
          #include <opaque_fragment>`
        );
    };
  };

  const seaMat = new THREE.MeshPhysicalMaterial({
    color: 0x257282,
    bumpMap: tex.waterRippleBump,
    bumpScale: 0.036,
    roughnessMap: tex.waterRoughness,
    roughness: 0.08,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    ior: 1.333,
    transparent: true,
    opacity: 0.88,
    envMapIntensity: 1.8,
  });
  applySkyReflectionWaterShader(seaMat, 0.72, 0.34);

  const seaMesh = new THREE.Mesh(new THREE.CircleGeometry(520, 92), seaMat);
  seaMesh.rotation.x = -Math.PI * 0.5;
  seaMesh.position.set(-8.0, SEA_LEVEL, -4.0);
  seaMesh.receiveShadow = true;
  group.add(seaMesh);

  const freshWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0x2c7b7b,
    bumpMap: tex.waterRippleBump,
    bumpScale: 0.024,
    roughnessMap: tex.waterRoughness,
    roughness: 0.07,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.333,
    transparent: true,
    opacity: 0.86,
    envMapIntensity: 1.85,
  });
  applySkyReflectionWaterShader(freshWaterMat, 0.88, 0.28);

  const lakeShape = new THREE.Shape();
  const lakePts = 64;
  for (let i = 0; i <= lakePts; i++) {
    const a = (i / lakePts) * Math.PI * 2;
    const wobble = lakeWobbleAtAngle(a);
    const lx = Math.cos(a) * 9.0 * wobble;
    const lz = Math.sin(a) * 7.2 * wobble;
    if (i === 0) lakeShape.moveTo(lx, -lz);
    else lakeShape.lineTo(lx, -lz);
  }
  const lakeGeo = new THREE.ShapeGeometry(lakeShape);
  lakeGeo.rotateX(-Math.PI * 0.5);
  const lakeMesh = new THREE.Mesh(lakeGeo, freshWaterMat);
  lakeMesh.position.set(LAKE_CENTER.x, LAKE_LEVEL, LAKE_CENTER.z);
  lakeMesh.receiveShadow = true;
  group.add(lakeMesh);

  const riverMesh = buildRiverWaterMesh(riverSamples, freshWaterMat);
  group.add(riverMesh);

  const waterfallSheetMat = new THREE.MeshPhysicalMaterial({
    map: tex.waterfallMap,
    color: 0xdcf6f9,
    bumpMap: tex.waterRippleBump,
    bumpScale: 0.034,
    roughness: 0.14,
    metalness: 0.03,
    clearcoat: 0.95,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    envMapIntensity: 1.7,
  });
  const springWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0x62b4bd,
    bumpMap: tex.waterRippleBump,
    bumpScale: 0.022,
    roughness: 0.09,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.85,
  });
  applySkyReflectionWaterShader(springWaterMat, 0.78, 0.22);
  const foamMat = new THREE.MeshStandardMaterial({
    map: tex.foamMap,
    color: 0xf1fafb,
    roughness: 0.65,
    metalness: 0.0,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    map: tex.rockMap,
    bumpMap: tex.rockBump,
    bumpScale: 0.05,
    roughness: 0.9,
    metalness: 0.03,
  });
  const mossRockMat = new THREE.MeshStandardMaterial({
    map: tex.rockMap,
    bumpMap: tex.rockBump,
    bumpScale: 0.045,
    color: 0x6f7f5c,
    roughness: 0.92,
    metalness: 0.0,
  });

  const waterfallGroup = buildForestWaterfall({
    rock: rockMat,
    mossRock: mossRockMat,
    waterfallSheet: waterfallSheetMat,
    springWater: springWaterMat,
    foam: foamMat,
  });
  group.add(waterfallGroup);

  // Subtle shoreline wave-surf foam along the SINGLE SE sandy beach crescent
  const surfSpots: Array<[number, number, number, number]> = [];
  for (let gx = 24; gx <= 94; gx += 2.4) {
    for (let gz = 18; gz <= 54; gz += 2.4) {
      const s = sampleTerrain(gx, gz);
      if (s.sandyBeachMask > 0.2 && Math.abs(s.y - SEA_LEVEL) < 0.26) {
        surfSpots.push([gx, gz, 1.9, 1.35]);
      }
    }
  }
  if (surfSpots.length > 0) {
    const surfCircleGeo = new THREE.CircleGeometry(1.0, 16);
    surfCircleGeo.rotateX(-Math.PI * 0.5);
    const surfInst = new THREE.InstancedMesh(surfCircleGeo, foamMat, surfSpots.length);
    const sd = new THREE.Object3D();
    for (let i = 0; i < surfSpots.length; i++) {
      const [sx, sz, rx, rz] = surfSpots[i];
      sd.position.set(sx, SEA_LEVEL + 0.02, sz);
      sd.rotation.set(0, seededRand(sx, sz, 99) * Math.PI, 0);
      sd.scale.set(rx, 1, rz);
      sd.updateMatrix();
      surfInst.setMatrixAt(i, sd.matrix);
    }
    surfInst.instanceMatrix.needsUpdate = true;
    surfInst.computeBoundingSphere();
    group.add(surfInst);
  }

  const barkMat = new THREE.MeshStandardMaterial({
    map: tex.barkMap,
    bumpMap: tex.barkBump,
    bumpScale: 0.032,
    roughness: 0.92,
    metalness: 0.0,
  });
  const bridgeOakMat = new THREE.MeshStandardMaterial({
    map: tex.swingOakMap,
    bumpMap: tex.barkBump,
    bumpScale: 0.024,
    roughness: 0.74,
    metalness: 0.02,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2a2d32,
    roughness: 0.44,
    metalness: 0.82,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    map: tex.hempRopeMap,
    roughness: 0.9,
    metalness: 0.0,
  });
  const boatHullMat = new THREE.MeshStandardMaterial({
    map: tex.boatHullMap,
    bumpMap: tex.barkBump,
    bumpScale: 0.022,
    roughness: 0.68,
    metalness: 0.03,
  });
  const boatTrimMat = new THREE.MeshStandardMaterial({
    color: 0x4f3420,
    roughness: 0.72,
    metalness: 0.02,
  });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    emissive: 0xffc670,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });

  // Small Arched Wooden Footbridge Over the River
  const riverBridge = buildRiverFootbridge(bridgeOakMat, barkMat);
  riverBridge.position.set(-34.0, 0, 8.0);
  riverBridge.rotation.y = 0.25;
  group.add(riverBridge);

  // Coastal Granite Quay, Timber Pier & 9.2m Passenger/Cargo Speedboat
  const { harbor: harborGroup, boat: speedboatGroup } = buildHarborAndBoat({
    stone: rockMat,
    oak: bridgeOakMat,
    bark: barkMat,
    hullWood: boatHullMat,
    hullTrim: boatTrimMat,
    iron: ironMat,
    rope: ropeMat,
    warmGlow: warmGlowMat,
  });
  group.add(harborGroup);

  // Landmark A: Giant Ancient Ginkgo Tree (百年银杏树王) on the NE Highland Crest
  const ginkgoLeafMat = new THREE.MeshStandardMaterial({
    map: tex.ginkgoLeafMap,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.0,
  });
  const ginkgoGround = sampleTerrain(GINKGO_CENTER.x, GINKGO_CENTER.z);
  const ginkgoLandmark = buildAncientGinkgoLandmark(
    {
      bark: barkMat,
      ginkgoLeaf: ginkgoLeafMat,
      stone: rockMat,
      oak: bridgeOakMat,
    },
    ginkgoGround.y - 0.14
  );
  group.add(ginkgoLandmark);

  // Dramatic Sea-Stack Crags & Reef Skerries framing the irregular SW Bay & Estuary
  for (const [sx, sy, sz, scx, scy, scz] of [
    [-55.5, SEA_LEVEL + 1.8, 70.5, 2.8, 4.2, 2.4],
    [-51.0, SEA_LEVEL + 0.9, 75.5, 2.0, 2.6, 1.9],
    [-64.5, SEA_LEVEL + 0.65, 38.5, 1.85, 1.45, 1.55],
    [-70.5, SEA_LEVEL + 0.9, 47.0, 2.1, 2.1, 1.7],
    [-77.5, SEA_LEVEL + 0.55, 39.5, 1.35, 1.15, 1.3],
  ] as const) {
    const stack = new THREE.Mesh(createCraggyRockGeometry(1.1, 2, sx), rockMat);
    stack.position.set(sx, sy, sz);
    stack.scale.set(scx, scy, scz);
    stack.castShadow = true;
    stack.receiveShadow = true;
    group.add(stack);
  }

  // =========================================================================
  // 3. ORGANIC MULTI-LAYERED WOODLAND FLOWER SEA WITH SWING
  // =========================================================================
  const swingPos = { x: -79.6, z: 8.6 };
  const swingGround = sampleTerrain(swingPos.x, swingPos.z);
  const swingGroup = buildFlowerSeaSwing(bridgeOakMat, ironMat, ropeMat);
  swingGroup.position.set(swingPos.x, swingGround.y - 0.02, swingPos.z);
  swingGroup.rotation.y = 0.58;
  group.add(swingGroup);

  const flowerUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 0.35 },
    uSunDir: { value: new THREE.Vector3(-0.4, 0.7, 0.6).normalize() },
    uSunColor: { value: new THREE.Color('#FFF2DA') },
    uSnowCover: { value: 0 },
    uFlowerSeasonTint: { value: new THREE.Color(1, 1, 1) },
    uStemSeasonTint: { value: new THREE.Color(1, 1, 1) },
  };

  const applyFlowerWindShader = (mat: THREE.MeshStandardMaterial, isPetal: boolean) => {
    mat.customProgramCacheKey = () => (isPetal ? 'flower-petal-dyn-v1' : 'flower-stem-dyn-v1');
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = flowerUniforms.uTime;
      shader.uniforms.uWindStrength = flowerUniforms.uWindStrength;
      shader.uniforms.uSunDir = flowerUniforms.uSunDir;
      shader.uniforms.uSunColor = flowerUniforms.uSunColor;
      shader.uniforms.uSnowCover = flowerUniforms.uSnowCover;
      shader.uniforms.uFlowerSeasonTint = flowerUniforms.uFlowerSeasonTint;
      shader.uniforms.uStemSeasonTint = flowerUniforms.uStemSeasonTint;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uWindStrength;
          varying vec3 vFlowerWorldPos;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec4 fWp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          fWp = instanceMatrix * fWp;
          #endif
          fWp = modelMatrix * fWp;
          float swayHeight = clamp(transformed.y, 0.0, 1.4);
          float breeze = sin(uTime * 1.85 + fWp.x * 0.42 + fWp.z * 0.36) * 0.055
                       + cos(uTime * 2.9 + fWp.z * 0.75 - fWp.x * 0.25) * 0.025;
          transformed.x += breeze * uWindStrength * swayHeight;
          transformed.z += breeze * 0.65 * uWindStrength * swayHeight;
          vFlowerWorldPos = fWp.xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uSnowCover;
          uniform vec3 uFlowerSeasonTint;
          uniform vec3 uStemSeasonTint;
          varying vec3 vFlowerWorldPos;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          diffuseColor.rgb *= ${isPetal ? 'uFlowerSeasonTint' : 'uStemSeasonTint'};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.89, 0.94), uSnowCover * ${isPetal ? '0.52' : '0.42'});`
        )
        .replace(
          '#include <opaque_fragment>',
          `${isPetal ? `
          vec3 fViewDir = normalize(cameraPosition - vFlowerWorldPos);
          float backLight = pow(max(dot(fViewDir, -normalize(uSunDir)), 0.0), 3.0);
          float rimGlow = pow(1.0 - max(dot(fViewDir, vec3(0.0, 1.0, 0.0)), 0.0), 2.0);
          outgoingLight += diffuseColor.rgb * uSunColor * (backLight * 0.28 + rimGlow * 0.08);
          ` : ''}
          #include <opaque_fragment>`
        );
    };
  };

  const flowerStemMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.76,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  applyFlowerWindShader(flowerStemMat, false);

  const flowerPetalMat = new THREE.MeshStandardMaterial({
    map: tex.petalMap,
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  applyFlowerWindShader(flowerPetalMat, true);

  const flowerCenterMat = new THREE.MeshStandardMaterial({
    color: 0xe2a428,
    roughness: 0.72,
    metalness: 0.0,
  });

  const groundcoverPlacements: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rot: number;
    leafTint: THREE.Color;
    bloomTint: THREE.Color;
  }> = [];
  const daisyPlacements: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rot: number;
    stemTint: THREE.Color;
    petalTint: THREE.Color;
  }> = [];
  const lavenderPlacements: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rot: number;
    stemTint: THREE.Color;
    floretTint: THREE.Color;
  }> = [];
  const lupinePlacements: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rot: number;
    stemTint: THREE.Color;
    spikeTint: THREE.Color;
  }> = [];

  const groundcoverPalette = [
    new THREE.Color('#F7F5EE'),
    new THREE.Color('#F2D263'),
    new THREE.Color('#8FB5E8'),
    new THREE.Color('#F3BFD0'),
  ];
  const daisyPalette = [
    new THREE.Color('#EA8CA3'),
    new THREE.Color('#F8F4EA'),
    new THREE.Color('#DF6E8A'),
    new THREE.Color('#F2C262'),
    new THREE.Color('#F4A990'),
  ];
  const lavenderPalette = [
    new THREE.Color('#9578CC'),
    new THREE.Color('#A88EE0'),
    new THREE.Color('#7C60B8'),
  ];
  const lupinePalette = [
    new THREE.Color('#C96494'),
    new THREE.Color('#8474D4'),
    new THREE.Color('#E8B55B'),
    new THREE.Color('#DF839E'),
  ];

  for (let fx = -108.0; fx <= -48.0; fx += 0.66) {
    for (let fz = -14.0; fz <= 36.0; fz += 0.66) {
      const jx = (seededRand(fx, fz, 701) - 0.5) * 0.56;
      const jz = (seededRand(fx, fz, 702) - 0.5) * 0.56;
      const x = fx + jx;
      const z = fz + jz;

      const s = sampleTerrain(x, z);
      if (s.islandSd > -3.6 || s.y < -0.05) continue;
      if (s.riverDist < s.riverHalfW + 1.5 || s.lakeNorm < 1.2) continue;

      const distSwing = Math.hypot(x - swingPos.x, z - swingPos.z);
      if (distSwing < 1.85) continue;
      if (s.trailDist < 0.85 && x > -78.2) continue;

      // Natural organic probability fade toward woodland perimeter (eliminates sharp circle/edge)
      const density = s.flowerMeadowMask;
      if (density < 0.07) continue;
      const spawnProb = Math.min(0.92, 0.14 + Math.pow(density, 0.72) * 0.82);
      if (seededRand(x, z, 703) > spawnProb) continue;

      const patch =
        Math.sin(x * 0.21 + z * 0.16) * 0.45 +
        Math.cos(x * 0.11 - z * 0.25) * 0.35 +
        Math.sin(x * 0.41 - z * 0.33) * 0.2;
      const g = 0.78 + seededRand(x, z, 706) * 0.3;
      const stemTint = new THREE.Color(0.28 * g, 0.46 * g, 0.22 * g);
      const shade = 0.86 + seededRand(x, z, 705) * 0.24;
      const rot = seededRand(x, z, 708) * Math.PI * 2;
      const layerRoll = seededRand(x, z, 712);

      // Sparse outer fringe favors low groundcover & tall forest-edge spires
      if (layerRoll < 0.28 || (density < 0.28 && layerRoll < 0.55)) {
        const gIdx = Math.floor(seededRand(x, z, 713) * groundcoverPalette.length);
        groundcoverPlacements.push({
          x,
          y: s.y - 0.02,
          z,
          scale: 0.9 + seededRand(x, z, 707) * 0.65,
          rot,
          leafTint: stemTint,
          bloomTint: groundcoverPalette[gIdx].clone().multiplyScalar(shade),
        });
      } else if (patch < -0.26) {
        const lIdx = Math.floor(seededRand(x, z, 704) * lavenderPalette.length);
        lavenderPlacements.push({
          x,
          y: s.y - 0.02,
          z,
          scale: 0.88 + seededRand(x, z, 707) * 0.55,
          rot,
          stemTint,
          floretTint: lavenderPalette[lIdx].clone().multiplyScalar(shade),
        });
      } else if (patch > 0.38 && layerRoll > 0.62) {
        const spIdx = Math.floor(seededRand(x, z, 714) * lupinePalette.length);
        lupinePlacements.push({
          x,
          y: s.y - 0.02,
          z,
          scale: 0.85 + seededRand(x, z, 707) * 0.52,
          rot,
          stemTint,
          spikeTint: lupinePalette[spIdx].clone().multiplyScalar(shade),
        });
      } else {
        let pIdx = 0;
        if (patch < 0.02) pIdx = 0;
        else if (patch < 0.28) pIdx = 1;
        else if (patch < 0.48) pIdx = 2;
        else if (patch < 0.68) pIdx = 4;
        else pIdx = 3;

        if (seededRand(x, z, 709) > 0.78) {
          pIdx = (pIdx + 1) % daisyPalette.length;
        }
        daisyPlacements.push({
          x,
          y: s.y - 0.02,
          z,
          scale: 0.85 + seededRand(x, z, 707) * 0.58,
          rot,
          stemTint,
          petalTint: daisyPalette[pIdx].clone().multiplyScalar(shade),
        });
      }
    }
  }

  const dummy = new THREE.Object3D();

  if (groundcoverPlacements.length > 0) {
    const { leafGeo, bloomGeo } = createLowWildflowerGroundcoverGeometries();
    const count = groundcoverPlacements.length;
    const leaves = new THREE.InstancedMesh(leafGeo, flowerStemMat, count);
    const blooms = new THREE.InstancedMesh(bloomGeo, flowerPetalMat, count);

    for (let i = 0; i < count; i++) {
      const f = groundcoverPlacements[i];
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, f.rot, 0);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
      blooms.setMatrixAt(i, dummy.matrix);
      leaves.setColorAt(i, f.leafTint);
      blooms.setColorAt(i, f.bloomTint);
    }

    for (const im of [leaves, blooms]) {
      im.castShadow = false;
      im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    }
  }

  if (daisyPlacements.length > 0) {
    const { stemGeo, petalGeo, centerGeo } = createDetailedFlowerClusterGeometries();
    const count = daisyPlacements.length;
    const stems = new THREE.InstancedMesh(stemGeo, flowerStemMat, count);
    const petals = new THREE.InstancedMesh(petalGeo, flowerPetalMat, count);
    const centers = new THREE.InstancedMesh(centerGeo, flowerCenterMat, count);

    for (let i = 0; i < count; i++) {
      const f = daisyPlacements[i];
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, f.rot, 0);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      stems.setMatrixAt(i, dummy.matrix);
      petals.setMatrixAt(i, dummy.matrix);
      centers.setMatrixAt(i, dummy.matrix);
      stems.setColorAt(i, f.stemTint);
      petals.setColorAt(i, f.petalTint);
    }

    for (const im of [stems, petals, centers]) {
      im.castShadow = false;
      im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    }
  }

  if (lavenderPlacements.length > 0) {
    const { stalkGeo, floretGeo } = createDetailedLavenderGeometries();
    const count = lavenderPlacements.length;
    const stalks = new THREE.InstancedMesh(stalkGeo, flowerStemMat, count);
    const florets = new THREE.InstancedMesh(floretGeo, flowerPetalMat, count);

    for (let i = 0; i < count; i++) {
      const f = lavenderPlacements[i];
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, f.rot, 0);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      stalks.setMatrixAt(i, dummy.matrix);
      florets.setMatrixAt(i, dummy.matrix);
      stalks.setColorAt(i, f.stemTint);
      florets.setColorAt(i, f.floretTint);
    }

    for (const im of [stalks, florets]) {
      im.castShadow = false;
      im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    }
  }

  if (lupinePlacements.length > 0) {
    const { stalkGeo, spikeGeo } = createTallLupineSpikeGeometries();
    const count = lupinePlacements.length;
    const stalks = new THREE.InstancedMesh(stalkGeo, flowerStemMat, count);
    const spikes = new THREE.InstancedMesh(spikeGeo, flowerPetalMat, count);

    for (let i = 0; i < count; i++) {
      const f = lupinePlacements[i];
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, f.rot, 0);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      stalks.setMatrixAt(i, dummy.matrix);
      spikes.setMatrixAt(i, dummy.matrix);
      stalks.setColorAt(i, f.stemTint);
      spikes.setColorAt(i, f.spikeTint);
    }

    for (const im of [stalks, spikes]) {
      im.castShadow = true;
      im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    }
  }

  // =========================================================================
  // 4. LAYERED VEGETATION (TREES, SHRUBS, MEADOW GRASS, REEDS, BEACH DRIFTWOOD)
  // =========================================================================
  const oakCanopyMat = new THREE.MeshStandardMaterial({
    map: tex.oakSprigMap,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.0,
  });
  const shrubCanopyMat = new THREE.MeshStandardMaterial({
    map: tex.shrubSprigMap,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.8,
    metalness: 0.0,
  });
  const pineCanopyMat = new THREE.MeshStandardMaterial({
    map: tex.pineNeedleMap,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.8,
    metalness: 0.0,
  });

  const pinePositions: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: THREE.Color }> = [];
  const oakPositions: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: THREE.Color }> = [];
  const shrubPositions: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: THREE.Color }> = [];
  const grassPositions: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: THREE.Color }> = [];
  const reedPositions: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: THREE.Color }> = [];
  const boulderPositions: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rx: number; ry: number }> = [];
  const driftwoodPositions: Array<{ x: number; y: number; z: number; len: number; r: number; ry: number }> = [];

  const isInsideVillaFootprint = (x: number, z: number): boolean =>
    x >= -9.5 && x <= 9.5 && z >= -6.2 && z <= 7.2;

  const isInsideFarmFootprint = (x: number, z: number): boolean =>
    x >= 60.5 && x <= 82.5 && z >= -36.5 && z <= 7.0;

  const isInsideMuseumFootprint = (x: number, z: number): boolean =>
    x >= 16.0 && x <= 25.0 && z >= 8.4 && z <= 16.6;

  const isClearOfBuildingsAndFlowerGlade = (x: number, z: number): boolean => {
    if (x >= -13.5 && x <= 13.5 && z >= -10.5 && z <= 10.5) return false;
    if (x >= 60.0 && x <= 83.0 && z >= -37.5 && z <= 7.5) return false;
    if (Math.hypot(x - 20.5, z - 12.5) < 7.2) return false;
    if (Math.hypot(x - GINKGO_CENTER.x, z - GINKGO_CENTER.z) < 9.0) return false;
    return true;
  };

  for (let gx = -126; gx <= 112; gx += 3.85) {
    for (let gz = -86; gz <= 74; gz += 3.85) {
      const jx = (seededRand(gx, gz, 101) - 0.5) * 2.9;
      const jz = (seededRand(gx, gz, 102) - 0.5) * 2.9;
      const x = gx + jx;
      const z = gz + jz;
      if (!isClearOfBuildingsAndFlowerGlade(x, z)) continue;

      const s = sampleTerrain(x, z);
      if (s.islandSd > -4.2 || s.sandyBeachMask > 0.1 || s.y < -0.25) continue;
      if (s.flowerMeadowMask > 0.42) continue;
      if (Math.hypot(x - swingPos.x, z - swingPos.z) < 4.5) continue;
      if (s.lakeNorm < 1.24) continue;
      if (s.riverDist < s.riverHalfW + 1.6) continue;
      if (s.waterfallDist < 6.4) continue;
      if (s.trailDist < 2.0 && x < -7.5) continue;
      if (s.farmRoadDist < 2.2 && x > 8.0 && x < 65.0) continue;
      if (s.harborRoadDist < 2.6 && z > 6.2 && z < 45.0) continue;

      const isFlowerMargin = s.flowerMeadowMask >= 0.04 && s.flowerMeadowMask <= 0.42;
      const isWestForest = x < -22.0;
      const isNorthHighland = z < -28.0;
      const isEastHeadland = x > 83.0;
      const isSouthEntryOpen = z > 8.0 && x > -9.0 && x < 16.0 && z < 43.0;
      if (isSouthEntryOpen) continue;

      const bias = isFlowerMargin
        ? 0.72
        : isWestForest
        ? 0.8
        : isNorthHighland || isEastHeadland
        ? 0.68
        : 0.24;
      if (seededRand(x, z, 205) > bias) continue;

      const treeTypeRoll = seededRand(x, z, 307);
      const isSapling = seededRand(x, z, 315) < 0.24;
      const scale = isSapling
        ? 0.66 + seededRand(x, z, 308) * 0.26
        : 1.02 + seededRand(x, z, 308) * 0.72;
      const rot = seededRand(x, z, 309) * Math.PI * 2;

      if (treeTypeRoll < 0.52 || s.y > 2.4) {
        const g = 0.8 + seededRand(x, z, 310) * 0.25;
        pinePositions.push({
          x,
          y: s.y - 0.12,
          z,
          scale,
          rot,
          tint: new THREE.Color(0.84 * g, 0.96 * g, 0.82 * g),
        });
      } else {
        const g = 0.82 + seededRand(x, z, 311) * 0.24;
        const warmShift = seededRand(x, z, 312) * 0.08;
        oakPositions.push({
          x,
          y: s.y - 0.12,
          z,
          scale: scale * 0.98,
          rot,
          tint: new THREE.Color((0.92 + warmShift) * g, 0.98 * g, 0.84 * g),
        });
      }
    }
  }

  for (let i = 0; i < 1100; i++) {
    const rx = -124 + seededRand(i, 1, 501) * 234;
    const rz = -82 + seededRand(i, 2, 502) * 156;
    if (isInsideVillaFootprint(rx, rz) || isInsideFarmFootprint(rx, rz) || isInsideMuseumFootprint(rx, rz)) continue;
    const s = sampleTerrain(rx, rz);
    if (s.islandSd > -3.4 || s.sandyBeachMask > 0.18 || s.y < -0.28) continue;
    if (s.lakeNorm < 1.1 || s.riverDist < s.riverHalfW + 0.65) continue;
    if (s.trailDist < 1.45 && rx < -7.5) continue;
    if (s.farmRoadDist < 1.6 && rx > 8.0 && rx < 65.0) continue;
    if (s.harborRoadDist < 1.9 && rz > 6.2 && rz < 45.0) continue;

    if (s.flowerMeadowMask > 0.58 || Math.hypot(rx - swingPos.x, rz - swingPos.z) < 3.2) continue;
    if (Math.hypot(rx - GINKGO_CENTER.x, rz - GINKGO_CENTER.z) < 5.5) continue;

    const nearRiverOrLake =
      (s.riverDist >= s.riverHalfW + 0.65 && s.riverDist < s.riverHalfW + 4.0) ||
      (s.lakeNorm >= 1.1 && s.lakeNorm < 1.7) ||
      (s.waterfallDist >= 4.4 && s.waterfallDist < 8.5);
    if (s.waterfallDist < 4.4) continue;
    const nearVillaEdge = Math.hypot(rx, rz + 0.6) < 14.5 && !isInsideVillaFootprint(rx, rz);
    const inForestOrHighland = s.flowerMeadowMask > 0.08 || rx < -22.0 || rz < -28.0 || rx > 82.0;

    if ((nearRiverOrLake || nearVillaEdge || inForestOrHighland) && shrubPositions.length < 520) {
      const g = 0.78 + seededRand(i, 4, 504) * 0.28;
      shrubPositions.push({
        x: rx,
        y: s.y - 0.04,
        z: rz,
        scale: 0.78 + seededRand(i, 3, 503) * 0.75,
        rot: seededRand(i, 5, 505) * Math.PI * 2,
        tint: new THREE.Color(0.86 * g, 0.98 * g, 0.78 * g),
      });
    }
  }

  for (let gx = -124; gx <= 112; gx += 2.15) {
    for (let gz = -82; gz <= 74; gz += 2.15) {
      const x = gx + (seededRand(gx, gz, 601) - 0.5) * 1.75;
      const z = gz + (seededRand(gx, gz, 602) - 0.5) * 1.75;
      if (isInsideVillaFootprint(x, z) || isInsideFarmFootprint(x, z) || isInsideMuseumFootprint(x, z)) continue;

      const s = sampleTerrain(x, z);
      if (s.islandSd > -2.6 || s.y < SEA_LEVEL + 0.55) continue;
      if (s.lakeNorm < 1.08 || s.riverDist < s.riverHalfW + 0.5) continue;
      if (s.trailDist < 0.9 && x < -7.5) continue;
      if (s.farmRoadDist < 1.0 && x > 8.0 && x < 65.0) continue;
      if (s.harborRoadDist < 1.3 && z > 6.2 && z < 45.0) continue;
      if (s.y > 5.4) continue;
      if (s.sandyBeachMask > 0.36) continue;

      const nearVillaMargin = Math.abs(x) < 12.6 && Math.abs(z + 0.5) < 8.6;
      const density = nearVillaMargin ? 0.85 : s.sandyBeachMask > 0.08 ? 0.25 : 0.38;
      if (seededRand(x, z, 603) > density) continue;

      const g = 0.78 + seededRand(x, z, 604) * 0.3;
      const duneShift = s.sandyBeachMask > 0.1 ? 0.14 : 0.0;
      grassPositions.push({
        x,
        y: s.y - 0.02,
        z,
        scale: (nearVillaMargin ? 0.78 : 0.95) + seededRand(x, z, 605) * 0.7,
        rot: seededRand(x, z, 606) * Math.PI * 2,
        tint: new THREE.Color((0.36 + duneShift) * g, (0.52 + duneShift * 0.4) * g, 0.24 * g),
      });
    }
  }

  for (let i = 0; i < 1400; i++) {
    const rx = -52 + seededRand(i, 1, 801) * 34;
    const rz = -42 + seededRand(i, 2, 802) * 116;
    const s = sampleTerrain(rx, rz);
    if (s.y < SEA_LEVEL + 0.18 || s.y > 0.48) continue;

    const onRiverbank = s.riverDist >= s.riverHalfW - 0.15 && s.riverDist <= s.riverHalfW + 1.85;
    const onLakeshore = s.lakeNorm >= 0.94 && s.lakeNorm <= 1.28;
    if (!onRiverbank && !onLakeshore) continue;
    if (s.trailDist < 1.4) continue;

    if (reedPositions.length < 820) {
      const g = 0.8 + seededRand(i, 3, 803) * 0.28;
      reedPositions.push({
        x: rx,
        y: s.y - 0.04,
        z: rz,
        scale: 0.9 + seededRand(i, 4, 804) * 0.65,
        rot: seededRand(i, 5, 805) * Math.PI * 2,
        tint: new THREE.Color(0.32 * g, 0.48 * g, 0.22 * g),
      });
    }
  }

  for (let i = 0; i < 580; i++) {
    const rx = -124 + seededRand(i, 1, 401) * 234;
    const rz = -82 + seededRand(i, 2, 402) * 156;
    if (isInsideVillaFootprint(rx, rz) || isInsideFarmFootprint(rx, rz) || isInsideMuseumFootprint(rx, rz)) continue;
    const s = sampleTerrain(rx, rz);
    if (s.y < SEA_LEVEL + 0.05 || s.islandSd > 1.5) continue;
    if (s.trailDist < 1.6 && rx < -7.5) continue;
    if (s.harborRoadDist < 2.2 && rz > 6.2 && rz < 45.0) continue;

    const nearRockyShore = s.islandSd > -3.0 && s.sandyBeachMask < 0.25;
    const nearWater =
      nearRockyShore ||
      (s.riverDist >= s.riverHalfW + 0.4 && s.riverDist < s.riverHalfW + 3.8) ||
      (s.lakeNorm >= 1.05 && s.lakeNorm < 1.6) ||
      (s.waterfallDist >= 3.8 && s.waterfallDist < 7.8);
    if (s.waterfallDist < 3.8) continue;

    if (nearWater && boulderPositions.length < 260) {
      const bs = 0.4 + seededRand(i, 6, 406) * 0.82;
      boulderPositions.push({
        x: rx,
        y: s.y - 0.08,
        z: rz,
        sx: bs * (0.9 + seededRand(i, 7, 407) * 0.5),
        sy: bs * (0.5 + seededRand(i, 8, 408) * 0.35),
        sz: bs * (0.85 + seededRand(i, 9, 409) * 0.45),
        rx: seededRand(i, 10, 410) * 0.45,
        ry: seededRand(i, 11, 411) * Math.PI * 2,
      });
    } else if (s.sandyBeachMask > 0.45 && s.y > SEA_LEVEL + 0.18 && i % 5 === 0 && driftwoodPositions.length < 22) {
      driftwoodPositions.push({
        x: rx,
        y: s.y + 0.05,
        z: rz,
        len: 1.6 + seededRand(i, 12, 412) * 2.0,
        r: 0.08 + seededRand(i, 13, 413) * 0.07,
        ry: seededRand(i, 14, 414) * Math.PI,
      });
    }
  }

  if (pinePositions.length > 0) {
    const { trunkGeo, crownGeo } = createRealisticPineGeometries();
    const count = pinePositions.length;
    const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, count);
    const crowns = new THREE.InstancedMesh(crownGeo, pineCanopyMat, count);

    for (let i = 0; i < count; i++) {
      const p = pinePositions[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);
      crowns.setColorAt(i, p.tint);
    }

    for (const im of [trunks, crowns]) {
      im.castShadow = true;
      im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    }
  }

  if (oakPositions.length > 0) {
    const { trunkGeo, crownGeo } = createRealisticOakGeometries();
    const count = oakPositions.length;
    const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, count);
    const crowns = new THREE.InstancedMesh(crownGeo, oakCanopyMat, count);

    for (let i = 0; i < count; i++) {
      const p = oakPositions[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);
      crowns.setColorAt(i, p.tint);
    }

    for (const im of [trunks, crowns]) {
      im.castShadow = true;
      im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    }
  }

  if (shrubPositions.length > 0) {
    const shrubGeo = createDetailedShrubGeometry();
    const shrubs = new THREE.InstancedMesh(shrubGeo, shrubCanopyMat, shrubPositions.length);
    for (let i = 0; i < shrubPositions.length; i++) {
      const s = shrubPositions[i];
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rot, 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      shrubs.setMatrixAt(i, dummy.matrix);
      shrubs.setColorAt(i, s.tint);
    }
    shrubs.castShadow = true;
    shrubs.receiveShadow = true;
    shrubs.instanceMatrix.needsUpdate = true;
    if (shrubs.instanceColor) shrubs.instanceColor.needsUpdate = true;
    shrubs.computeBoundingSphere();
    group.add(shrubs);
  }

  if (grassPositions.length > 0) {
    const grassGeo = createGrassTuftGeometry(8, 0.27, 0.22);
    const grasses = new THREE.InstancedMesh(grassGeo, flowerStemMat, grassPositions.length);
    for (let i = 0; i < grassPositions.length; i++) {
      const g = grassPositions[i];
      dummy.position.set(g.x, g.y, g.z);
      dummy.rotation.set(0, g.rot, 0);
      dummy.scale.setScalar(g.scale);
      dummy.updateMatrix();
      grasses.setMatrixAt(i, dummy.matrix);
      grasses.setColorAt(i, g.tint);
    }
    grasses.castShadow = false;
    grasses.receiveShadow = true;
    grasses.instanceMatrix.needsUpdate = true;
    if (grasses.instanceColor) grasses.instanceColor.needsUpdate = true;
    grasses.computeBoundingSphere();
    group.add(grasses);
  }

  if (reedPositions.length > 0) {
    const reedGeo = createGrassTuftGeometry(10, 0.72, 0.26);
    const reeds = new THREE.InstancedMesh(reedGeo, flowerStemMat, reedPositions.length);
    for (let i = 0; i < reedPositions.length; i++) {
      const r = reedPositions[i];
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(0, r.rot, 0);
      dummy.scale.setScalar(r.scale);
      dummy.updateMatrix();
      reeds.setMatrixAt(i, dummy.matrix);
      reeds.setColorAt(i, r.tint);
    }
    reeds.castShadow = true;
    reeds.receiveShadow = true;
    reeds.instanceMatrix.needsUpdate = true;
    if (reeds.instanceColor) reeds.instanceColor.needsUpdate = true;
    reeds.computeBoundingSphere();
    group.add(reeds);
  }

  if (boulderPositions.length > 0) {
    const bGeo = createCraggyRockGeometry(0.65, 2, 131);
    const boulders = new THREE.InstancedMesh(bGeo, rockMat, boulderPositions.length);
    for (let i = 0; i < boulderPositions.length; i++) {
      const b = boulderPositions[i];
      dummy.position.set(b.x, b.y + b.sy * 0.24, b.z);
      dummy.rotation.set(b.rx, b.ry, 0);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      boulders.setMatrixAt(i, dummy.matrix);
    }
    boulders.castShadow = true;
    boulders.receiveShadow = true;
    boulders.instanceMatrix.needsUpdate = true;
    boulders.computeBoundingSphere();
    group.add(boulders);
  }

  if (driftwoodPositions.length > 0) {
    const driftwoodMat = new THREE.MeshStandardMaterial({
      color: 0xa4947e,
      map: tex.barkMap,
      bumpMap: tex.barkBump,
      bumpScale: 0.025,
      roughness: 0.92,
      metalness: 0.0,
    });
    const logGeo = new THREE.CylinderGeometry(0.75, 1.0, 1.0, 8);
    logGeo.rotateZ(Math.PI * 0.5);
    const logs = new THREE.InstancedMesh(logGeo, driftwoodMat, driftwoodPositions.length);
    for (let i = 0; i < driftwoodPositions.length; i++) {
      const d = driftwoodPositions[i];
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.ry, 0.03);
      dummy.scale.set(d.len, d.r, d.r);
      dummy.updateMatrix();
      logs.setMatrixAt(i, dummy.matrix);
    }
    logs.castShadow = true;
    logs.receiveShadow = true;
    logs.instanceMatrix.needsUpdate = true;
    logs.computeBoundingSphere();
    group.add(logs);
  }

  // =========================================================================
  // 5. FLOWER-SEA & LAKESIDE DUSK/NIGHT FIREFLIES, ACCENT LIGHTS & 3D WEATHER
  // =========================================================================
  const harborLanternLight = new THREE.PointLight(0xffbe66, 0, 18, 1.6);
  harborLanternLight.position.set(30.5, 1.6, 49.0);
  group.add(harborLanternLight);

  // =========================================================================
  // 5B. PRIVATE MEMORY MUSEUM PAVILION (私人博物馆实体建筑 @ x=20.5, z=12.5)
  // =========================================================================
  const museumGroup = new THREE.Group();
  museumGroup.name = 'privateMuseumPavilion';
  museumGroup.position.set(20.5, PLATEAU_Y, 12.5);
  museumGroup.rotation.y = -0.38;

  const mStoneMat = new THREE.MeshStandardMaterial({
    color: '#e8e0d2',
    roughness: 0.78,
    metalness: 0.04,
  });
  const mStuccoMat = new THREE.MeshStandardMaterial({
    color: '#f5efe6',
    roughness: 0.88,
    metalness: 0.02,
  });
  const mTrimMat = new THREE.MeshStandardMaterial({
    color: '#d4c5b1',
    roughness: 0.68,
    metalness: 0.05,
  });
  const mRoofMat = new THREE.MeshStandardMaterial({
    color: '#3f4954',
    roughness: 0.42,
    metalness: 0.32,
  });
  const mBronzeMat = new THREE.MeshStandardMaterial({
    color: '#b88b4a',
    roughness: 0.24,
    metalness: 0.72,
  });
  const mOakMat = new THREE.MeshStandardMaterial({
    color: '#764e34',
    roughness: 0.54,
    metalness: 0.04,
  });
  const mGlassMat = new THREE.MeshStandardMaterial({
    color: '#d9ecf4',
    emissive: '#ffdba6',
    emissiveIntensity: 0.28,
    roughness: 0.06,
    metalness: 0.14,
    transparent: true,
    opacity: 0.78,
  });
  const mPedestalGlowMat = new THREE.MeshStandardMaterial({
    color: '#fff5e4',
    emissive: '#ffd28e',
    emissiveIntensity: 0.35,
    roughness: 0.32,
    metalness: 0.1,
  });

  // Base plinth + welcoming steps
  const mPlinth = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.24, 5.4), mStoneMat);
  mPlinth.position.y = 0.12;
  mPlinth.castShadow = true;
  mPlinth.receiveShadow = true;
  museumGroup.add(mPlinth);

  const mStep1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.7), mStoneMat);
  mStep1.position.set(0, 0.06, 2.95);
  mStep1.castShadow = true;
  mStep1.receiveShadow = true;
  museumGroup.add(mStep1);

  // Main gallery block
  const mBody = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.75, 4.2), mStuccoMat);
  mBody.position.set(0, 1.615, -0.1);
  mBody.castShadow = true;
  mBody.receiveShadow = true;
  museumGroup.add(mBody);

  // Entablature cornice
  const mCornice = new THREE.Mesh(new THREE.BoxGeometry(6.05, 0.26, 4.9), mTrimMat);
  mCornice.position.set(0, 3.08, 0.08);
  mCornice.castShadow = true;
  mCornice.receiveShadow = true;
  museumGroup.add(mCornice);

  // Standing-seam hipped roof + raised skylight lantern
  const mRoof = new THREE.Mesh(new THREE.ConeGeometry(4.45, 1.35, 4), mRoofMat);
  mRoof.position.set(0, 3.85, 0.05);
  mRoof.rotation.y = Math.PI / 4;
  mRoof.scale.set(1.16, 1.0, 0.94);
  mRoof.castShadow = true;
  mRoof.receiveShadow = true;
  museumGroup.add(mRoof);

  const mSkylight = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.36, 1.5), mGlassMat);
  mSkylight.position.set(0, 4.32, 0.05);
  museumGroup.add(mSkylight);

  const mSkylightCap = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.12, 1.66), mRoofMat);
  mSkylightCap.position.set(0, 4.54, 0.05);
  mSkylightCap.castShadow = true;
  museumGroup.add(mSkylightCap);

  // Front portico columns + canopy
  const mPorticoTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 1.1), mTrimMat);
  mPorticoTop.position.set(0, 2.86, 2.38);
  mPorticoTop.castShadow = true;
  museumGroup.add(mPorticoTop);

  const colPositions = [-1.42, -0.78, 0.78, 1.42];
  for (const cx of colPositions) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.52, 12), mStoneMat);
    col.position.set(cx, 1.5, 2.56);
    col.castShadow = true;
    col.receiveShadow = true;
    museumGroup.add(col);
  }

  // Oak & brass double entrance door + commemorative bronze plaque
  const mDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.26, 2.15, 0.14), mOakMat);
  mDoorFrame.position.set(0, 1.315, 2.01);
  mDoorFrame.castShadow = true;
  museumGroup.add(mDoorFrame);

  const mDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.55, 0.17), mGlassMat);
  mDoorGlass.position.set(0, 1.42, 2.02);
  museumGroup.add(mDoorGlass);

  const mPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.24, 0.08), mBronzeMat);
  mPlaque.position.set(0, 2.86, 2.95);
  museumGroup.add(mPlaque);

  // Flanking showcase bay windows with tiny illuminated exhibit pedestals visible inside
  for (const sx of [-1.92, 1.92]) {
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.42, 0.12), mTrimMat);
    winFrame.position.set(sx, 1.55, 2.01);
    museumGroup.add(winFrame);

    const winPane = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.24, 0.15), mGlassMat);
    winPane.position.set(sx, 1.55, 2.02);
    museumGroup.add(winPane);

    const miniPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.56, 10), mPedestalGlowMat);
    miniPedestal.position.set(sx, 1.2, 1.92);
    museumGroup.add(miniPedestal);

    const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mPedestalGlowMat);
    sconce.position.set(sx * 0.62, 2.18, 2.08);
    museumGroup.add(sconce);
  }

  // Stepping stones leading from villa lawn to museum front
  for (let sIdx = 0; sIdx < 5; sIdx++) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.06, 10), mStoneMat);
    const t = sIdx / 4;
    stone.position.set(-1.6 - t * 3.8, 0.03, 3.6 + t * 1.4);
    stone.receiveShadow = true;
    museumGroup.add(stone);
  }

  const museumGalleryLight = new THREE.PointLight(0xffd28d, 0, 14, 1.7);
  museumGalleryLight.position.set(20.5, PLATEAU_Y + 2.5, 14.5);
  group.add(museumGalleryLight);
  group.add(museumGroup);


  const flowerGladeLight = new THREE.PointLight(0xffd79a, 0, 32, 1.4);
  flowerGladeLight.position.set(swingPos.x, swingGround.y + 4.2, swingPos.z);
  group.add(flowerGladeLight);

  // Glowing dusk/night fireflies drifting over the organic flower sea & lakeside
  const fireflyCount = 54;
  const fireflySeeds: Array<{ bx: number; by: number; bz: number; phase: number; speed: number }> = [];
  for (let i = 0; i < fireflyCount; i++) {
    const atLake = i >= 38;
    const fx = atLake
      ? LAKE_CENTER.x + (seededRand(i, 1, 911) - 0.5) * 18.0
      : -94 + seededRand(i, 2, 912) * 34.0;
    const fz = atLake
      ? LAKE_CENTER.z + (seededRand(i, 3, 913) - 0.5) * 15.0
      : -2 + seededRand(i, 4, 914) * 26.0;
    const groundY = Math.max(atLake ? LAKE_LEVEL : -0.1, sampleTerrain(fx, fz).y);
    fireflySeeds.push({
      bx: fx,
      by: groundY + 0.55 + seededRand(i, 5, 915) * 1.65,
      bz: fz,
      phase: seededRand(i, 6, 916) * Math.PI * 2,
      speed: 0.65 + seededRand(i, 7, 917) * 0.75,
    });
  }
  const fireflyGeo = new THREE.SphereGeometry(0.085, 6, 5);
  const fireflyMat = new THREE.MeshBasicMaterial({
    color: 0xffe885,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const fireflyInst = new THREE.InstancedMesh(fireflyGeo, fireflyMat, fireflyCount);
  fireflyInst.visible = false;
  fireflyInst.frustumCulled = false;
  group.add(fireflyInst);

  // 3D Rain streaks & Falling Snowflakes (zero-GC deterministic motion)
  const rainCount = 420;
  const rainSeeds: Array<{ x: number; z: number; yOff: number; speed: number }> = [];
  for (let i = 0; i < rainCount; i++) {
    rainSeeds.push({
      x: -115 + seededRand(i, 1, 931) * 210,
      z: -72 + seededRand(i, 2, 932) * 140,
      yOff: seededRand(i, 3, 933) * 44,
      speed: 26 + seededRand(i, 4, 934) * 10,
    });
  }
  const rainGeo = new THREE.BoxGeometry(0.036, 1.25, 0.036);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xcfdce6,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const rainInst = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
  rainInst.visible = false;
  rainInst.frustumCulled = false;
  group.add(rainInst);

  const snowCount = 360;
  const snowSeeds: Array<{ x: number; z: number; yOff: number; speed: number; phase: number; size: number }> = [];
  for (let i = 0; i < snowCount; i++) {
    snowSeeds.push({
      x: -115 + seededRand(i, 1, 951) * 210,
      z: -72 + seededRand(i, 2, 952) * 140,
      yOff: seededRand(i, 3, 953) * 44,
      speed: 3.4 + seededRand(i, 4, 954) * 2.1,
      phase: seededRand(i, 5, 955) * Math.PI * 2,
      size: 0.75 + seededRand(i, 6, 956) * 0.65,
    });
  }
  const snowGeo = new THREE.CircleGeometry(0.11, 6);
  const snowMat = new THREE.MeshBasicMaterial({
    color: 0xf4f8fc,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const snowInst = new THREE.InstancedMesh(snowGeo, snowMat, snowCount);
  snowInst.visible = false;
  snowInst.frustumCulled = false;
  group.add(snowInst);

  const _envObj = new THREE.Object3D();
  const _colTarget = new THREE.Color();
  const _colFrost = new THREE.Color('#DCE6F0');

  const updateEnvironment = (atmo: AtmosphereSnapshot, elapsedTime: number, _dt: number) => {
    // Scroll waterfall sheet continuously
    tex.waterfallMap.offset.y = -((elapsedTime * 0.48) % 1);

    // Terrain seasonal + snow + wetness uniforms
    terrainUniforms.uSeasonWeights.value.copy(atmo.seasonWeights);
    terrainUniforms.uSnowCover.value = atmo.snowAccumulation;
    terrainUniforms.uWetness.value = atmo.wetness;

    // Sky-reflecting water uniforms
    waterUniforms.uTime.value = elapsedTime;
    waterUniforms.uSkyZenith.value.copy(atmo.skyZenith);
    waterUniforms.uSkyHorizon.value.copy(atmo.skyHorizon);
    waterUniforms.uSunDir.value.copy(atmo.sunDir);
    waterUniforms.uSunColor.value.copy(atmo.sunColor);
    waterUniforms.uDeepWaterColor.value.copy(atmo.deepWaterColor);
    waterUniforms.uRainIntensity.value = atmo.rainIntensity;
    waterUniforms.uWindStrength.value = atmo.windStrength;

    // Flower sea uniforms
    flowerUniforms.uTime.value = elapsedTime;
    flowerUniforms.uWindStrength.value = atmo.windStrength;
    flowerUniforms.uSunDir.value.copy(atmo.sunDir);
    flowerUniforms.uSunColor.value.copy(atmo.sunColor);
    flowerUniforms.uSnowCover.value = atmo.snowAccumulation;

    // Seasonal foliage & flower palette shifts
    if (atmo.season === 'spring') {
      flowerUniforms.uFlowerSeasonTint.value.set(1.04, 1.03, 1.02);
      flowerUniforms.uStemSeasonTint.value.set(0.98, 1.06, 0.92);
      oakCanopyMat.color.set('#F4FFF0');
      shrubCanopyMat.color.set('#EFFCE8');
      pineCanopyMat.color.set('#EEFAEC');
      ginkgoLeafMat.color.set('#D2E876');
      flowerCenterMat.color.set('#E2A428');
    } else if (atmo.season === 'summer') {
      flowerUniforms.uFlowerSeasonTint.value.set(1.0, 0.99, 0.96);
      flowerUniforms.uStemSeasonTint.value.set(0.88, 1.02, 0.86);
      oakCanopyMat.color.set('#DCF2D6');
      shrubCanopyMat.color.set('#D6EDD0');
      pineCanopyMat.color.set('#D8EBD8');
      ginkgoLeafMat.color.set('#96CA5C');
      flowerCenterMat.color.set('#E5A022');
    } else if (atmo.season === 'autumn') {
      flowerUniforms.uFlowerSeasonTint.value.set(1.06, 0.88, 0.72);
      flowerUniforms.uStemSeasonTint.value.set(1.18, 0.90, 0.58);
      oakCanopyMat.color.set('#E89A4E');
      shrubCanopyMat.color.set('#CA9252');
      pineCanopyMat.color.set('#CBD4B8');
      ginkgoLeafMat.color.set('#FFCE42');
      flowerCenterMat.color.set('#CA7C24');
    } else {
      flowerUniforms.uFlowerSeasonTint.value.set(0.82, 0.84, 0.88);
      flowerUniforms.uStemSeasonTint.value.set(0.76, 0.79, 0.78);
      oakCanopyMat.color.set('#9EA8A6');
      shrubCanopyMat.color.set('#95A19F');
      pineCanopyMat.color.set('#B0C2C4');
      ginkgoLeafMat.color.set('#ABA89E');
      flowerCenterMat.color.set('#A38A5C');
    }

    if (atmo.snowAccumulation > 0.05) {
      const frostBlend = atmo.snowAccumulation * 0.34;
      oakCanopyMat.color.lerp(_colFrost, frostBlend);
      shrubCanopyMat.color.lerp(_colFrost, frostBlend);
      pineCanopyMat.color.lerp(_colFrost, frostBlend * 0.9);
      ginkgoLeafMat.color.lerp(_colFrost, frostBlend * 0.8);
    }

    // Harbor lantern & warm glow emissive scaling for dusk/night
    warmGlowMat.emissiveIntensity = 0.25 + atmo.nightLampFactor * 2.4;
    harborLanternLight.intensity = atmo.nightLampFactor * 3.0;
    mGlassMat.emissiveIntensity = 0.24 + atmo.nightLampFactor * 1.45;
    mPedestalGlowMat.emissiveIntensity = 0.3 + atmo.nightLampFactor * 2.2;
    museumGalleryLight.intensity = atmo.nightLampFactor * 2.4;
    flowerGladeLight.intensity = atmo.nightLampFactor * 1.45;
    _colTarget.copy(atmo.sunColor).lerp(new THREE.Color('#FFD79A'), 0.55);
    flowerGladeLight.color.copy(_colTarget);

    // Fireflies over flower sea & lakeside during calm dusk/night
    const fireflyVisibility =
      atmo.nightLampFactor *
      (1 - atmo.rainIntensity) *
      (atmo.season === 'winter' ? 0.0 : 1.0);
    if (fireflyVisibility > 0.08) {
      fireflyInst.visible = true;
      fireflyMat.opacity = Math.min(0.95, fireflyVisibility * 0.92);
      for (let i = 0; i < fireflyCount; i++) {
        const f = fireflySeeds[i];
        const t = elapsedTime * f.speed + f.phase;
        const pulse = 0.45 + 0.55 * Math.sin(t * 2.6 + f.phase);
        _envObj.position.set(
          f.bx + Math.sin(t * 0.9) * 1.35,
          f.by + Math.sin(t * 1.4) * 0.42,
          f.bz + Math.cos(t * 0.85) * 1.35
        );
        _envObj.rotation.set(0, 0, 0);
        _envObj.scale.setScalar((0.65 + pulse * 0.75) * Math.min(1, fireflyVisibility * 1.25));
        _envObj.updateMatrix();
        fireflyInst.setMatrixAt(i, _envObj.matrix);
      }
      fireflyInst.instanceMatrix.needsUpdate = true;
    } else {
      fireflyInst.visible = false;
    }

    // Rain streaks
    if (atmo.rainIntensity > 0.05) {
      rainInst.visible = true;
      rainMat.opacity = 0.44 * atmo.rainIntensity;
      for (let i = 0; i < rainCount; i++) {
        const r = rainSeeds[i];
        const y = 42 - ((r.yOff + elapsedTime * r.speed) % 44);
        _envObj.position.set(r.x + elapsedTime * 1.6 % 8, y, r.z);
        _envObj.rotation.set(0, 0, -0.09);
        _envObj.scale.set(1, 1, 1);
        _envObj.updateMatrix();
        rainInst.setMatrixAt(i, _envObj.matrix);
      }
      rainInst.instanceMatrix.needsUpdate = true;
    } else {
      rainInst.visible = false;
    }

    // Snowflakes
    if (atmo.snowIntensity > 0.05) {
      snowInst.visible = true;
      snowMat.opacity = 0.84 * atmo.snowIntensity;
      for (let i = 0; i < snowCount; i++) {
        const sn = snowSeeds[i];
        const y = 42 - ((sn.yOff + elapsedTime * sn.speed) % 44);
        const driftX = Math.sin(elapsedTime * 0.95 + sn.phase) * 1.4;
        const driftZ = Math.cos(elapsedTime * 0.8 + sn.phase * 1.3) * 1.2;
        _envObj.position.set(sn.x + driftX, y, sn.z + driftZ);
        _envObj.rotation.set(elapsedTime * 0.7 + sn.phase, elapsedTime * 0.5, sn.phase);
        _envObj.scale.setScalar(sn.size);
        _envObj.updateMatrix();
        snowInst.setMatrixAt(i, _envObj.matrix);
      }
      snowInst.instanceMatrix.needsUpdate = true;
    } else {
      snowInst.visible = false;
    }
  };

  const dispose = () => {
    Object.values(tex).forEach((t) => t.dispose());
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        if (obj.geometry && !geos.has(obj.geometry)) {
          geos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) {
          if (m && !mats.has(m)) {
            mats.add(m);
            m.dispose();
          }
        }
      }
    });
  };

  const sampleGroundAt = (x: number, z: number): { y: number; walkable: boolean } => {
    const bx = x + 34.0;
    const bz = z - 8.0;
    const cosB = Math.cos(-0.25);
    const sinB = Math.sin(-0.25);
    const lx = bx * cosB - bz * sinB;
    const lz = bx * sinB + bz * cosB;
    if (Math.abs(lx) <= 4.0 && Math.abs(lz) <= 0.92) {
      const u = Math.min(1, Math.abs(lx) / 3.8);
      const bridgeY = PLATEAU_Y + 0.02 + 0.38 * (1 - u * u) + 0.048;
      return { y: bridgeY, walkable: true };
    }

    const s = sampleTerrain(x, z);
    const aboveSea = s.y > SEA_LEVEL + 0.18;
    const outOfLake = !(s.lakeNorm < 0.96 && s.y < LAKE_LEVEL + 0.08);
    const outOfRiver = s.riverDist > s.riverHalfW + 0.35;
    const outOfMuseum = Math.hypot(x - 20.5, z - 12.5) > 3.5;
    const notVerticalCliff = s.y < 14.5;
    return {
      y: s.y,
      walkable: aboveSea && outOfLake && outOfRiver && outOfMuseum && notVerticalCliff,
    };
  };

  return {
    group,
    terrainMesh,
    boatHitTargets: [speedboatGroup],
    museumHitTargets: [museumGroup],
    sampleGroundAt,
    updateEnvironment,
    dispose,
  };
}
