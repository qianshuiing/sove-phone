import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { IslandSeason } from './islandAtmosphere';

export interface FarmEstateHandle {
  group: THREE.Group;
  updateEnvironment: (season: IslandSeason, nightLampFactor: number, snowAccumulation: number) => void;
  dispose: () => void;
}

interface FarmTextures {
  soilMap: THREE.CanvasTexture;
  soilBump: THREE.CanvasTexture;
  soilRough: THREE.CanvasTexture;
  pastureDirtMap: THREE.CanvasTexture;
  pastureDirtBump: THREE.CanvasTexture;
  barnWoodMap: THREE.CanvasTexture;
  barnWoodBump: THREE.CanvasTexture;
  cedarTimberMap: THREE.CanvasTexture;
  cedarTimberBump: THREE.CanvasTexture;
  corrugatedMap: THREE.CanvasTexture;
  corrugatedBump: THREE.CanvasTexture;
  corrugatedRough: THREE.CanvasTexture;
  stoneBaseMap: THREE.CanvasTexture;
  stoneBaseBump: THREE.CanvasTexture;
  sackMap: THREE.CanvasTexture;
  orchardLeafMap: THREE.CanvasTexture;
  orchardBarkMap: THREE.CanvasTexture;
  mulchMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

function seededRand(x: number, y: number, seed = 1): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function makeTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createFarmTextures(maxAniso: number): FarmTextures {
  // 1. Rich Tilled Loam Soil (dark moist agricultural furrows + granular clods)
  const soilCol = document.createElement('canvas');
  const soilBump = document.createElement('canvas');
  const soilRough = document.createElement('canvas');
  soilCol.width = soilBump.width = soilRough.width = 512;
  soilCol.height = soilBump.height = soilRough.height = 512;
  const sc = soilCol.getContext('2d')!;
  const sb = soilBump.getContext('2d')!;
  const sr = soilRough.getContext('2d')!;

  sc.fillStyle = '#473222';
  sc.fillRect(0, 0, 512, 512);
  sb.fillStyle = '#787878';
  sb.fillRect(0, 0, 512, 512);
  sr.fillStyle = '#DCDCDC';
  sr.fillRect(0, 0, 512, 512);

  const ridgeCount = 5;
  for (let x = 0; x < 512; x += 2) {
    const phase = (x / 512) * ridgeCount * Math.PI * 2;
    const ridge = Math.sin(phase - Math.PI * 0.5) * 0.5 + 0.5;
    const shade = Math.round((ridge - 0.5) * 30);
    sc.fillStyle = `rgb(${71 + shade}, ${51 + Math.round(shade * 0.78)}, ${35 + Math.round(shade * 0.58)})`;
    sc.fillRect(x, 0, 2, 512);
    const rv = Math.round(238 - ridge * 42);
    sr.fillStyle = `rgb(${rv},${rv},${rv})`;
    sr.fillRect(x, 0, 2, 512);
  }

  for (let i = 0; i < 5600; i++) {
    const px = Math.floor(seededRand(i, 1, 14) * 508);
    const py = Math.floor(seededRand(i, 2, 19) * 508);
    const size = 2 + (i % 4);
    const n = seededRand(i, 3, 27);
    const r = Math.round(48 + n * 44);
    const g = Math.round(34 + n * 31);
    const b = Math.round(23 + n * 21);
    sc.fillStyle = `rgba(${r},${g},${b},0.68)`;
    sc.fillRect(px, py, size, size);

    const bv = Math.round(50 + n * 185);
    sb.fillStyle = `rgb(${bv},${bv},${bv})`;
    sb.fillRect(px, py, size, size);
  }

  // 2. Natural Unpaved Farm Dirt & Loamy Footpath Texture (NO brick, NO stone tile)
  const pdCol = document.createElement('canvas');
  const pdBump = document.createElement('canvas');
  pdCol.width = pdBump.width = 512;
  pdCol.height = pdBump.height = 512;
  const pdc = pdCol.getContext('2d')!;
  const pdb = pdBump.getContext('2d')!;
  pdc.fillStyle = '#756147';
  pdc.fillRect(0, 0, 512, 512);
  pdb.fillStyle = '#808080';
  pdb.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const px = Math.floor(seededRand(i, 4, 71) * 508);
    const py = Math.floor(seededRand(i, 6, 73) * 508);
    const rad = 1.5 + (i % 4) * 0.9;
    const n = seededRand(i, 9, 79);
    const r = Math.round(96 + n * 36);
    const g = Math.round(80 + n * 30);
    const b = Math.round(56 + n * 22);
    pdc.fillStyle = `rgba(${r},${g},${b},0.65)`;
    pdc.beginPath();
    pdc.arc(px, py, rad, 0, Math.PI * 2);
    pdc.fill();

    const bv = Math.round(85 + n * 130);
    pdb.fillStyle = `rgb(${bv},${bv},${bv})`;
    pdb.beginPath();
    pdb.arc(px, py, rad, 0, Math.PI * 2);
    pdb.fill();
  }
  // Subtle dry grass/straw flecks in rural dirt paths
  for (let i = 0; i < 420; i++) {
    const px = Math.floor(seededRand(i, 2, 83) * 506);
    const py = Math.floor(seededRand(i, 5, 85) * 506);
    pdc.fillStyle = i % 3 === 0 ? 'rgba(110,122,68,0.42)' : 'rgba(148,128,84,0.34)';
    pdc.fillRect(px, py, 3, 1.5);
  }

  // 3. Weathered Barn Board-and-Batten Timber
  const bwCol = document.createElement('canvas');
  const bwBump = document.createElement('canvas');
  bwCol.width = bwBump.width = 512;
  bwCol.height = bwBump.height = 512;
  const bwc = bwCol.getContext('2d')!;
  const bwb = bwBump.getContext('2d')!;
  const plankCount = 12;
  const pw = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const n = seededRand(i, 7, 33);
    const r = Math.round(142 + (n - 0.5) * 28);
    const g = Math.round(104 + (n - 0.5) * 22);
    const b = Math.round(68 + (n - 0.5) * 16);
    bwc.fillStyle = `rgb(${r},${g},${b})`;
    bwc.fillRect(i * pw + 2, 0, pw - 4, 512);
    bwc.fillStyle = '#382516';
    bwc.fillRect(i * pw, 0, 2.5, 512);

    bwb.fillStyle = '#CCCCCC';
    bwb.fillRect(i * pw + 2.5, 0, pw - 5, 512);
    bwb.fillStyle = '#2B2B2B';
    bwb.fillRect(i * pw, 0, 2.5, 512);

    for (let f = 0; f < 6; f++) {
      const fx = i * pw + 5 + (f * (pw - 10)) / 5;
      bwc.strokeStyle = f % 2 === 0 ? 'rgba(64,42,24,0.24)' : 'rgba(184,142,98,0.16)';
      bwc.lineWidth = 1.2;
      bwc.beginPath();
      bwc.moveTo(fx, 0);
      bwc.bezierCurveTo(fx + 2, 160, fx - 2, 350, fx, 512);
      bwc.stroke();
    }
  }

  // 4. Weathered Cedar Lumber (Fence Posts & Barn Trim)
  const ctCol = document.createElement('canvas');
  const ctBump = document.createElement('canvas');
  ctCol.width = ctBump.width = 256;
  ctCol.height = ctBump.height = 256;
  const ctc = ctCol.getContext('2d')!;
  const ctb = ctBump.getContext('2d')!;
  for (let i = 0; i < 6; i++) {
    const y = (i * 256) / 6;
    const h = 256 / 6;
    const n = seededRand(i, 5, 51);
    const d = Math.round((n - 0.5) * 20);
    ctc.fillStyle = `rgb(${144 + d},${106 + Math.round(d * 0.8)},${70 + Math.round(d * 0.6)})`;
    ctc.fillRect(0, y + 1, 256, h - 2);
    ctc.fillStyle = '#533822';
    ctc.fillRect(0, y, 256, 1.5);
    ctb.fillStyle = '#C4C4C4';
    ctb.fillRect(0, y + 1, 256, h - 2);
    ctb.fillStyle = '#404040';
    ctb.fillRect(0, y, 256, 1.5);
  }

  // 5. Corrugated Matte Architectural Charcoal-Green Barn Metal Roof
  const crCol = document.createElement('canvas');
  const crBump = document.createElement('canvas');
  const crRough = document.createElement('canvas');
  crCol.width = crBump.width = crRough.width = 256;
  crCol.height = crBump.height = crRough.height = 256;
  const crc = crCol.getContext('2d')!;
  const crb = crBump.getContext('2d')!;
  const crr = crRough.getContext('2d')!;
  const waves = 16;
  const ww = 256 / waves;
  for (let i = 0; i < waves; i++) {
    const g = crc.createLinearGradient(i * ww, 0, (i + 1) * ww, 0);
    g.addColorStop(0, '#36413C');
    g.addColorStop(0.35, '#4A5750');
    g.addColorStop(0.55, '#54625A');
    g.addColorStop(0.9, '#323C37');
    g.addColorStop(1, '#2B3430');
    crc.fillStyle = g;
    crc.fillRect(i * ww, 0, ww, 256);

    const bg = crb.createLinearGradient(i * ww, 0, (i + 1) * ww, 0);
    bg.addColorStop(0, '#444444');
    bg.addColorStop(0.5, '#EAEAEA');
    bg.addColorStop(1, '#444444');
    crb.fillStyle = bg;
    crb.fillRect(i * ww, 0, ww, 256);

    crr.fillStyle = '#888888';
    crr.fillRect(i * ww, 0, ww, 256);
    crr.fillStyle = '#6A6A6A';
    crr.fillRect(i * ww + ww * 0.42, 0, ww * 0.16, 256);
  }

  // 6. Rural Fieldstone Barn Foundation Masonry
  const stCol = document.createElement('canvas');
  const stBump = document.createElement('canvas');
  stCol.width = stBump.width = 512;
  stCol.height = stBump.height = 256;
  const stc = stCol.getContext('2d')!;
  const stb = stBump.getContext('2d')!;
  stc.fillStyle = '#7A7368';
  stc.fillRect(0, 0, 512, 256);
  stb.fillStyle = '#484848';
  stb.fillRect(0, 0, 512, 256);
  const rows = 4;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * 44;
    const cols = 6;
    const cw = 512 / cols;
    for (let c = -1; c <= cols; c++) {
      const n = seededRand(c + 3, r + 1, 91);
      const tone = Math.round((n - 0.5) * 32);
      stc.fillStyle = `rgb(${156 + tone},${148 + tone},${136 + Math.round(tone * 0.8)})`;
      stc.fillRect(c * cw + shift + 3, r * rowH + 3, cw - 6, rowH - 6);
      const bv = Math.round(160 + (n - 0.5) * 40);
      stb.fillStyle = `rgb(${bv},${bv},${bv})`;
      stb.fillRect(c * cw + shift + 3, r * rowH + 3, cw - 6, rowH - 6);
    }
  }

  // 7. Burlap Grain Sack Weave
  const sackCanvas = document.createElement('canvas');
  sackCanvas.width = 128;
  sackCanvas.height = 128;
  const sk = sackCanvas.getContext('2d')!;
  sk.fillStyle = '#B79C74';
  sk.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    sk.fillStyle = y % 8 === 0 ? 'rgba(92,68,40,0.16)' : 'rgba(222,202,168,0.14)';
    sk.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 4) {
    sk.fillStyle = x % 8 === 0 ? 'rgba(92,68,40,0.14)' : 'rgba(222,202,168,0.12)';
    sk.fillRect(x, 0, 2, 128);
  }

  // 8. Orchard Foliage Sprig Texture (glossy orchard fruit-tree leaves)
  const olCanvas = document.createElement('canvas');
  olCanvas.width = olCanvas.height = 256;
  const olc = olCanvas.getContext('2d')!;
  olc.clearRect(0, 0, 256, 256);
  olc.strokeStyle = '#533B28';
  olc.lineCap = 'round';
  olc.lineWidth = 3.5;
  olc.beginPath();
  olc.moveTo(128, 242);
  olc.quadraticCurveTo(124, 150, 129, 44);
  olc.stroke();
  const olTwigs = [
    [127, 195, 58, 142],
    [127, 174, 198, 130],
    [128, 132, 50, 76],
    [128, 118, 206, 70],
    [128, 76, 84, 32],
    [128, 72, 174, 30],
  ];
  olc.lineWidth = 2.1;
  for (const [x1, y1, x2, y2] of olTwigs) {
    olc.beginPath();
    olc.moveTo(x1, y1);
    olc.lineTo(x2, y2);
    olc.stroke();
  }
  for (let i = 0; i < 128; i++) {
    const b = olTwigs[i % olTwigs.length];
    const t = seededRand(i, 1, 91);
    const lx = b[0] + (b[2] - b[0]) * t + (seededRand(i, 2, 92) - 0.5) * 42;
    const ly = b[1] + (b[3] - b[1]) * t + (seededRand(i, 3, 93) - 0.5) * 42;
    if (lx < 16 || lx > 240 || ly < 14 || ly > 236) continue;
    const ang = seededRand(i, 4, 94) * Math.PI * 2;
    const rx = 12 + seededRand(i, 5, 95) * 8;
    const ry = 6.5 + seededRand(i, 6, 96) * 4.5;
    const shade = 0.76 + seededRand(i, 7, 97) * 0.42;
    olc.save();
    olc.translate(lx, ly);
    olc.rotate(ang);
    olc.fillStyle = `rgb(${Math.min(255, Math.round(145 * shade))},${Math.min(255, Math.round(196 * shade))},${Math.min(255, Math.round(112 * shade))})`;
    olc.beginPath();
    olc.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    olc.fill();
    olc.strokeStyle = 'rgba(46,72,30,0.42)';
    olc.lineWidth = 0.9;
    olc.beginPath();
    olc.moveTo(-rx * 0.85, 0);
    olc.lineTo(rx * 0.85, 0);
    olc.stroke();
    olc.restore();
  }

  // 9. Fruit Tree Bark & Composted Orchard Mulch Textures
  const obCanvas = document.createElement('canvas');
  obCanvas.width = 128;
  obCanvas.height = 256;
  const obc = obCanvas.getContext('2d')!;
  obc.fillStyle = '#5E4737';
  obc.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 220; i++) {
    const bx = Math.floor(seededRand(i, 1, 111) * 124);
    const by = Math.floor(seededRand(i, 2, 112) * 240);
    obc.fillStyle = i % 2 === 0 ? '#473326' : '#775D49';
    obc.fillRect(bx, by, 2 + (i % 3), 14 + (i % 24));
  }

  const mlCanvas = document.createElement('canvas');
  mlCanvas.width = mlCanvas.height = 256;
  const mlc = mlCanvas.getContext('2d')!;
  mlc.fillStyle = '#4B3624';
  mlc.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const mx = Math.floor(seededRand(i, 3, 121) * 252);
    const my = Math.floor(seededRand(i, 4, 122) * 252);
    const n = seededRand(i, 5, 123);
    mlc.fillStyle = n > 0.5 ? 'rgba(92,66,42,0.72)' : 'rgba(48,33,21,0.72)';
    mlc.fillRect(mx, my, 2 + (i % 5), 2 + (i % 3));
  }

  // 10. Soft Radial Contact Shadow
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 256;
  csCanvas.height = 256;
  const csCtx = csCanvas.getContext('2d')!;
  const rg = csCtx.createRadialGradient(128, 128, 28, 128, 128, 124);
  rg.addColorStop(0, 'rgba(24, 26, 22, 0.52)');
  rg.addColorStop(0.65, 'rgba(24, 26, 22, 0.22)');
  rg.addColorStop(1, 'rgba(24, 26, 22, 0.0)');
  csCtx.fillStyle = rg;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(csCanvas);
  contactShadow.needsUpdate = true;

  const orchardLeafTex = new THREE.CanvasTexture(olCanvas);
  orchardLeafTex.colorSpace = THREE.SRGBColorSpace;
  orchardLeafTex.wrapS = THREE.ClampToEdgeWrapping;
  orchardLeafTex.wrapT = THREE.ClampToEdgeWrapping;
  orchardLeafTex.anisotropy = maxAniso;
  orchardLeafTex.needsUpdate = true;

  return {
    soilMap: makeTex(soilCol, 1, 1, maxAniso, true),
    soilBump: makeTex(soilBump, 1, 1, maxAniso, false),
    soilRough: makeTex(soilRough, 1, 1, maxAniso, false),
    pastureDirtMap: makeTex(pdCol, 5, 5, maxAniso, true),
    pastureDirtBump: makeTex(pdBump, 5, 5, maxAniso, false),
    barnWoodMap: makeTex(bwCol, 2.5, 1.5, maxAniso, true),
    barnWoodBump: makeTex(bwBump, 2.5, 1.5, maxAniso, false),
    cedarTimberMap: makeTex(ctCol, 1, 1, maxAniso, true),
    cedarTimberBump: makeTex(ctBump, 1, 1, maxAniso, false),
    corrugatedMap: makeTex(crCol, 4, 2, maxAniso, true),
    corrugatedBump: makeTex(crBump, 4, 2, maxAniso, false),
    corrugatedRough: makeTex(crRough, 4, 2, maxAniso, false),
    stoneBaseMap: makeTex(stCol, 2.5, 1, maxAniso, true),
    stoneBaseBump: makeTex(stBump, 2.5, 1, maxAniso, false),
    sackMap: makeTex(sackCanvas, 2, 2, maxAniso, true),
    orchardLeafMap: orchardLeafTex,
    orchardBarkMap: makeTex(obCanvas, 1, 2, maxAniso, true),
    mulchMap: makeTex(mlCanvas, 2, 2, maxAniso, true),
    contactShadow,
  };
}

/** Build an authentic open-ground plowed soil mound (5 deep furrows + natural sloped soil shoulders, zero bricks/wood) */
function createOpenFieldPlotGeometry(width: number, depth: number): THREE.BufferGeometry {
  const segX = 44;
  const segZ = 22;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const ridgeCount = 5;
  const halfW = width * 0.5;
  const halfD = depth * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = (x + halfW) / width;
    const v = (z + halfD) / depth;

    // Gentle earthen bank bevel on all 4 edges so the tilled plot rises directly out of farm dirt
    const edgeX = Math.min(1, Math.min(u, 1 - u) * 6.5);
    const edgeZ = Math.min(1, Math.min(v, 1 - v) * 6.5);
    const slope = Math.pow(edgeX, 0.55) * Math.pow(edgeZ, 0.55);

    const furrow = (0.5 - 0.5 * Math.cos(u * ridgeCount * Math.PI * 2)) * 0.085;
    const clodNoise =
      (seededRand(Math.round(x * 28), Math.round(z * 28), 7) - 0.5) * 0.018;
    const y = (0.065 + furrow + clodNoise) * slope - 0.015 * (1 - slope);
    pos.setY(i, y);
  }

  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function safeMergeFarmGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geos.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    return nonIdx;
  });
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

/** Build pruned open-vase fruit tree trunk + 4 scaffold limbs & layered orchard crown */
function createOrchardTreeGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const crownParts: THREE.BufferGeometry[] = [];

  const mainTrunk = new THREE.CylinderGeometry(0.11, 0.19, 1.48, 8);
  mainTrunk.translate(0, 0.74, 0);
  trunkParts.push(mainTrunk);

  const scaffolds = [
    { rx: 0.56, rz: 0.42, len: 1.38, y: 1.32 },
    { rx: -0.52, rz: -0.38, len: 1.34, y: 1.36 },
    { rx: 0.34, rz: -0.58, len: 1.32, y: 1.4 },
    { rx: -0.36, rz: 0.54, len: 1.28, y: 1.34 },
  ];
  for (const sc of scaffolds) {
    const limb = new THREE.CylinderGeometry(0.045, 0.088, sc.len, 7);
    limb.translate(0, sc.len * 0.5, 0);
    limb.rotateX(sc.rx);
    limb.rotateZ(sc.rz);
    limb.translate(0, sc.y - 0.1, 0);
    trunkParts.push(limb);
  }

  const sprigClusters = [
    { x: 0.0, y: 2.55, z: 0.0, s: 1.78 },
    { x: 0.74, y: 2.25, z: 0.44, s: 1.52 },
    { x: -0.72, y: 2.28, z: -0.42, s: 1.5 },
    { x: 0.42, y: 2.34, z: -0.74, s: 1.48 },
    { x: -0.44, y: 2.22, z: 0.72, s: 1.48 },
    { x: 0.05, y: 3.02, z: 0.08, s: 1.45 },
  ];
  for (let i = 0; i < sprigClusters.length; i++) {
    const c = sprigClusters[i];
    for (let k = 0; k < 3; k++) {
      const card = new THREE.PlaneGeometry(c.s, c.s);
      card.rotateX((seededRand(i, k, 211) - 0.5) * 0.78);
      card.rotateY((k / 3) * Math.PI + i * 0.55);
      card.rotateZ((seededRand(k, i, 212) - 0.5) * 0.35);
      card.translate(c.x, c.y, c.z);
      crownParts.push(card);
    }
  }

  return {
    trunkGeo: safeMergeFarmGeometries(trunkParts),
    crownGeo: safeMergeFarmGeometries(crownParts),
  };
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  cast = true,
  receive = true
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

/** Build realistic rural agricultural warehouse / barn grounded directly on farm soil */
function buildFarmWarehouse(
  mats: {
    concrete: THREE.Material;
    fieldstone: THREE.Material;
    barnWood: THREE.Material;
    timber: THREE.Material;
    metalRoof: THREE.Material;
    darkIron: THREE.Material;
    glass: THREE.Material;
    darkInterior: THREE.Material;
    warmGlow: THREE.Material;
    crateWood: THREE.Material;
    sack: THREE.Material;
    barrelWood: THREE.Material;
  }
): THREE.Group {
  const barn = new THREE.Group();

  const W = 6.8;
  const D = 4.6;
  const wallH = 3.25;
  const ridgeExtra = 1.45;
  const stoneH = 0.78;
  const slabH = 0.14;

  // 1. Compact Concrete Foundation Sill (sunk flush into farm earth, no oversized brick apron)
  addMesh(barn, new THREE.BoxGeometry(W + 0.24, slabH, D + 0.24), mats.concrete, 0, slabH * 0.5, 0);

  // 2. Fieldstone Lower Wainscot + Weathered Board-and-Batten Timber Walls
  addMesh(barn, new THREE.BoxGeometry(W + 0.08, stoneH, D + 0.08), mats.fieldstone, 0, slabH + stoneH * 0.5, 0);
  addMesh(barn, new THREE.BoxGeometry(W, wallH - stoneH, D), mats.barnWood, 0, slabH + stoneH + (wallH - stoneH) * 0.5, 0);

  for (const cx of [-W * 0.5, W * 0.5]) {
    for (const cz of [-D * 0.5, D * 0.5]) {
      addMesh(barn, new THREE.BoxGeometry(0.18, wallH, 0.18), mats.timber, cx, slabH + wallH * 0.5, cz);
    }
  }
  addMesh(barn, new THREE.BoxGeometry(W + 0.14, 0.14, D + 0.14), mats.timber, 0, slabH + wallH - 0.07, 0);

  // 3. Gable End Walls
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-D * 0.5, 0);
  gableShape.lineTo(D * 0.5, 0);
  gableShape.lineTo(0, ridgeExtra);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: W, bevelEnabled: false });
  gableGeo.rotateY(Math.PI * 0.5);
  gableGeo.translate(-W * 0.5, slabH + wallH, 0);
  const gableMesh = new THREE.Mesh(gableGeo, mats.barnWood);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  barn.add(gableMesh);

  // 4. Corrugated Metal Gable Roof + Rafter Tails + Cupola Vents
  const overhangX = 0.48;
  const overhangZ = 0.52;
  const halfSpanZ = D * 0.5 + overhangZ;
  const slopeRise = (ridgeExtra / (D * 0.5)) * halfSpanZ;
  const slopeLen = Math.hypot(halfSpanZ, slopeRise);
  const roofPitch = Math.atan2(ridgeExtra, D * 0.5);
  const roofW = W + overhangX * 2;
  const ridgeY = slabH + wallH + ridgeExtra;

  const frontSlope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.08, slopeLen), mats.metalRoof);
  frontSlope.position.set(0, ridgeY - slopeRise * 0.5 + 0.04, halfSpanZ * 0.5);
  frontSlope.rotation.x = roofPitch;
  frontSlope.castShadow = true;
  frontSlope.receiveShadow = true;
  barn.add(frontSlope);

  const backSlope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.08, slopeLen), mats.metalRoof);
  backSlope.position.set(0, ridgeY - slopeRise * 0.5 + 0.04, -halfSpanZ * 0.5);
  backSlope.rotation.x = -roofPitch;
  backSlope.castShadow = true;
  backSlope.receiveShadow = true;
  barn.add(backSlope);

  addMesh(barn, new THREE.BoxGeometry(roofW + 0.08, 0.1, 0.24), mats.darkIron, 0, ridgeY + 0.06, 0);
  addMesh(barn, new THREE.BoxGeometry(roofW + 0.04, 0.11, 0.07), mats.darkIron, 0, ridgeY - slopeRise + 0.02, halfSpanZ);
  addMesh(barn, new THREE.BoxGeometry(roofW + 0.04, 0.11, 0.07), mats.darkIron, 0, ridgeY - slopeRise + 0.02, -halfSpanZ);

  for (let rx = -W * 0.5 + 0.3; rx <= W * 0.5 - 0.3; rx += 0.78) {
    const rf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.65), mats.timber);
    rf.position.set(rx, slabH + wallH - 0.06, D * 0.5 + 0.22);
    rf.rotation.x = roofPitch;
    barn.add(rf);
  }

  for (const vx of [-1.7, 1.7]) {
    addMesh(barn, new THREE.CylinderGeometry(0.18, 0.24, 0.28, 12), mats.darkIron, vx, ridgeY + 0.2, 0);
    addMesh(barn, new THREE.ConeGeometry(0.28, 0.18, 12), mats.metalRoof, vx, ridgeY + 0.4, 0);
  }

  // 5. Front Timber Loading Canopy
  const canopyY = slabH + 2.55;
  const canopySlope = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.07, 1.48), mats.metalRoof);
  canopySlope.position.set(0, canopyY - 0.12, D * 0.5 + 0.68);
  canopySlope.rotation.x = 0.22;
  canopySlope.castShadow = true;
  canopySlope.receiveShadow = true;
  barn.add(canopySlope);

  addMesh(barn, new THREE.BoxGeometry(4.4, 0.12, 0.12), mats.timber, 0, canopyY - 0.29, D * 0.5 + 1.24);
  for (const px of [-2.02, 2.02]) {
    addMesh(barn, new THREE.BoxGeometry(0.14, 2.34, 0.14), mats.timber, px, slabH + 1.11, D * 0.5 + 1.24);
    addMesh(barn, new THREE.BoxGeometry(0.22, 0.05, 0.22), mats.darkIron, px, 0.025, D * 0.5 + 1.24);
  }

  // 6. Double Sliding Barn Doors on Overhead Iron Track
  const doorH = 2.24;
  const doorW = 1.12;
  addMesh(barn, new THREE.BoxGeometry(2.15, doorH, 0.08), mats.darkInterior, 0, slabH + doorH * 0.5, D * 0.5 - 0.01, false, false);
  addMesh(barn, new THREE.BoxGeometry(3.5, 0.06, 0.06), mats.darkIron, 0, slabH + doorH + 0.12, D * 0.5 + 0.08);

  const buildDoorLeaf = (dx: number) => {
    const leaf = new THREE.Group();
    leaf.position.set(dx, slabH + doorH * 0.5, D * 0.5 + 0.07);
    addMesh(leaf, new THREE.BoxGeometry(doorW, doorH, 0.07), mats.timber, 0, 0, 0);
    addMesh(leaf, new THREE.BoxGeometry(doorW + 0.02, 0.11, 0.095), mats.barnWood, 0, doorH * 0.5 - 0.06, 0.01);
    addMesh(leaf, new THREE.BoxGeometry(doorW + 0.02, 0.11, 0.095), mats.barnWood, 0, -doorH * 0.5 + 0.06, 0.01);
    addMesh(leaf, new THREE.BoxGeometry(doorW + 0.02, 0.1, 0.095), mats.barnWood, 0, 0, 0.01);
    addMesh(leaf, new THREE.BoxGeometry(0.08, 0.26, 0.11), mats.darkIron, -doorW * 0.3, doorH * 0.5 + 0.06, 0.01);
    addMesh(leaf, new THREE.BoxGeometry(0.08, 0.26, 0.11), mats.darkIron, doorW * 0.3, doorH * 0.5 + 0.06, 0.01);
    barn.add(leaf);
  };
  buildDoorLeaf(-0.74);
  buildDoorLeaf(0.74);

  addMesh(barn, new THREE.CylinderGeometry(0.03, 0.03, 0.26, 10), mats.darkIron, 0, slabH + doorH + 0.34, D * 0.5 + 0.16);
  addMesh(barn, new THREE.ConeGeometry(0.18, 0.12, 16), mats.darkIron, 0, slabH + doorH + 0.3, D * 0.5 + 0.28);
  addMesh(barn, new THREE.SphereGeometry(0.055, 12, 10), mats.warmGlow, 0, slabH + doorH + 0.23, D * 0.5 + 0.28, false, false);

  // 7. Barn Multi-Pane Windows
  const addBarnWin = (wx: number, wy: number, wz: number, rotY: number, ww = 1.05, wh = 0.88) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    wg.rotation.y = rotY;
    addMesh(wg, new THREE.BoxGeometry(ww, wh, 0.1), mats.darkIron, 0, 0, 0);
    addMesh(wg, new THREE.BoxGeometry(ww - 0.1, wh - 0.1, 0.04), mats.glass, 0, 0, 0.03, false, true);
    addMesh(wg, new THREE.BoxGeometry(0.04, wh - 0.08, 0.08), mats.darkIron, 0, 0, 0.03);
    addMesh(wg, new THREE.BoxGeometry(ww - 0.08, 0.04, 0.08), mats.darkIron, 0, 0, 0.03);
    barn.add(wg);
  };
  addBarnWin(-2.2, slabH + 1.68, D * 0.5 + 0.02, 0, 0.95, 0.92);
  addBarnWin(2.2, slabH + 1.68, D * 0.5 + 0.02, 0, 0.95, 0.92);
  addBarnWin(W * 0.5 + 0.02, slabH + 1.68, 0, Math.PI * 0.5, 1.4, 0.92);
  addBarnWin(-W * 0.5 - 0.02, slabH + 1.68, 0, -Math.PI * 0.5, 1.4, 0.92);

  // 8. Harvest Crates, Burlap Grain Sacks, Water Barrel
  const addCrate = (x: number, y: number, z: number, s = 1, rotY = 0) => {
    const cg = new THREE.Group();
    cg.position.set(x, y, z);
    cg.rotation.y = rotY;
    cg.scale.setScalar(s);
    addMesh(cg, new THREE.BoxGeometry(0.56, 0.42, 0.44), mats.crateWood, 0, 0.21, 0);
    addMesh(cg, new THREE.BoxGeometry(0.6, 0.05, 0.48), mats.timber, 0, 0.39, 0);
    addMesh(cg, new THREE.BoxGeometry(0.6, 0.05, 0.48), mats.timber, 0, 0.04, 0);
    barn.add(cg);
  };
  addCrate(-1.58, 0.0, D * 0.5 + 0.42, 1.0, 0.08);
  addCrate(-1.56, 0.42, D * 0.5 + 0.41, 0.9, -0.14);
  addCrate(-2.22, 0.0, D * 0.5 + 0.46, 0.95, 0.24);

  const sackPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.22, 0.02),
    new THREE.Vector2(0.24, 0.16),
    new THREE.Vector2(0.19, 0.34),
    new THREE.Vector2(0.09, 0.44),
    new THREE.Vector2(0.13, 0.52),
    new THREE.Vector2(0.0, 0.52),
  ];
  const sackGeo = new THREE.LatheGeometry(sackPts, 16);
  const s1 = addMesh(barn, sackGeo, mats.sack, 1.52, 0.0, D * 0.5 + 0.44);
  s1.scale.set(1.05, 0.95, 0.85);
  const s2 = addMesh(barn, sackGeo, mats.sack, 1.94, 0.0, D * 0.5 + 0.52);
  s2.rotation.z = 0.12;
  s2.scale.set(0.95, 0.88, 0.85);

  const barrelX = W * 0.5 - 0.15;
  const barrelZ = D * 0.5 + 0.38;
  addMesh(barn, new THREE.CylinderGeometry(0.28, 0.26, 0.78, 16), mats.barrelWood, barrelX, 0.39, barrelZ);
  addMesh(barn, new THREE.TorusGeometry(0.285, 0.015, 8, 20), mats.darkIron, barrelX, 0.2, barrelZ).rotation.x = Math.PI * 0.5;
  addMesh(barn, new THREE.TorusGeometry(0.285, 0.015, 8, 20), mats.darkIron, barrelX, 0.58, barrelZ).rotation.x = Math.PI * 0.5;
  addMesh(barn, new THREE.CylinderGeometry(0.036, 0.036, wallH - 0.4, 10), mats.darkIron, W * 0.5 + 0.06, slabH + (wallH - 0.4) * 0.5 + 0.4, D * 0.5 + 0.05);

  return barn;
}

/**
 * Build realistic 4-group open-soil farmland (9 plowed furrow plots per group = 36 plots) + barn warehouse,
 * grounded directly on natural farm earth with zero brick/stone paving.
 */
export function buildFarmEstateScene(
  renderer: THREE.WebGLRenderer,
  _isSoftwareGl: boolean
): FarmEstateHandle {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex = createFarmTextures(maxAniso);

  const mats = {
    soil: new THREE.MeshStandardMaterial({
      map: tex.soilMap,
      bumpMap: tex.soilBump,
      bumpScale: 0.04,
      roughnessMap: tex.soilRough,
      roughness: 0.94,
      metalness: 0.0,
    }),
    pastureDirt: new THREE.MeshStandardMaterial({
      map: tex.pastureDirtMap,
      bumpMap: tex.pastureDirtBump,
      bumpScale: 0.032,
      roughness: 0.96,
      metalness: 0.0,
    }),
    earthBerm: new THREE.MeshStandardMaterial({
      color: 0x624c36,
      map: tex.pastureDirtMap,
      bumpMap: tex.pastureDirtBump,
      bumpScale: 0.035,
      roughness: 0.95,
      metalness: 0.0,
    }),
    barnWood: new THREE.MeshStandardMaterial({
      map: tex.barnWoodMap,
      bumpMap: tex.barnWoodBump,
      bumpScale: 0.028,
      roughness: 0.74,
      metalness: 0.02,
    }),
    timber: new THREE.MeshStandardMaterial({
      color: 0x6f4d32,
      map: tex.cedarTimberMap,
      bumpMap: tex.cedarTimberBump,
      bumpScale: 0.022,
      roughness: 0.82,
      metalness: 0.01,
    }),
    metalRoof: new THREE.MeshStandardMaterial({
      map: tex.corrugatedMap,
      bumpMap: tex.corrugatedBump,
      bumpScale: 0.03,
      roughnessMap: tex.corrugatedRough,
      roughness: 0.42,
      metalness: 0.72,
    }),
    darkIron: new THREE.MeshStandardMaterial({
      color: 0x26292d,
      roughness: 0.36,
      metalness: 0.82,
    }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0x9e9a91,
      roughness: 0.88,
      metalness: 0.02,
    }),
    fieldstone: new THREE.MeshStandardMaterial({
      map: tex.stoneBaseMap,
      bumpMap: tex.stoneBaseBump,
      bumpScale: 0.032,
      roughness: 0.88,
      metalness: 0.02,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x99b3c6,
      roughness: 0.05,
      metalness: 0.08,
      transparent: true,
      opacity: 0.42,
      clearcoat: 1.0,
      envMapIntensity: 1.7,
    }),
    darkInterior: new THREE.MeshStandardMaterial({
      color: 0x1e1a16,
      roughness: 0.95,
      metalness: 0.0,
    }),
    warmGlow: new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffc670,
      emissiveIntensity: 1.6,
      roughness: 0.3,
    }),
    crateWood: new THREE.MeshStandardMaterial({
      color: 0xc29b68,
      map: tex.cedarTimberMap,
      roughness: 0.8,
      metalness: 0.0,
    }),
    sack: new THREE.MeshStandardMaterial({
      map: tex.sackMap,
      roughness: 0.94,
      metalness: 0.0,
    }),
    barrelWood: new THREE.MeshStandardMaterial({
      color: 0x7c5334,
      map: tex.cedarTimberMap,
      roughness: 0.72,
      metalness: 0.04,
    }),
    contactShadow: new THREE.MeshBasicMaterial({
      map: tex.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  };

  const group = new THREE.Group();
  const baseY = -0.035; // Sits flush on the natural island meadow plateau (-0.04)

  const farmCenterX = 72.0;
  const farmCenterZ = -22.0;

  // 1. Natural Unpaved Trodden Dirt Footpaths (between Barn & 4 Farm Field Groups — NO bricks or stone pads)
  const pathLayerY = baseY + 0.008;
  // Central N-S dirt farm track from Barn front down between field quadrants
  addMesh(group, new THREE.PlaneGeometry(1.55, 19.8), mats.pastureDirt, farmCenterX, pathLayerY, farmCenterZ - 1.3, false, true).rotation.x = -Math.PI * 0.5;
  // Cross E-W dirt farm track between North & South field pairs, meeting the western meadow road at gate
  addMesh(group, new THREE.PlaneGeometry(16.6, 1.55), mats.pastureDirt, farmCenterX - 0.5, pathLayerY + 0.002, farmCenterZ, false, true).rotation.x = -Math.PI * 0.5;
  // Packed dirt yard immediately in front of the Barn doors
  addMesh(group, new THREE.PlaneGeometry(8.2, 4.4), mats.pastureDirt, farmCenterX, pathLayerY, farmCenterZ - 8.0, false, true).rotation.x = -Math.PI * 0.5;

  // Soft contact grounding shadow under warehouse
  const barnShadow = new THREE.Mesh(new THREE.PlaneGeometry(10.0, 7.6), mats.contactShadow);
  barnShadow.rotation.x = -Math.PI * 0.5;
  barnShadow.position.set(farmCenterX, baseY + 0.014, farmCenterZ - 9.6);
  group.add(barnShadow);

  // 2. Farm Warehouse (农田仓库)
  const warehouse = buildFarmWarehouse(mats);
  warehouse.position.set(farmCenterX, baseY, farmCenterZ - 9.6);
  group.add(warehouse);

  // 3. Four Farmland Groups (2x2), 9 Open-Earth Tilled Plots (3x3) per Group = 36 Plots
  const plotW = 1.72;
  const plotD = 1.72;
  const innerGap = 0.28; // Natural earth furrow walkways between plots
  const step = plotW + innerGap; // 2.0m center-to-center
  const groupSpan = plotW * 3 + innerGap * 2; // 5.72m
  const groupAvenue = 1.6;
  const groupOffset = (groupSpan + groupAvenue) * 0.5; // 3.66m

  const groupOffsets: Array<[number, number]> = [
    [-groupOffset, -groupOffset], // Group 1 (NW)
    [groupOffset, -groupOffset],  // Group 2 (NE)
    [-groupOffset, groupOffset],  // Group 3 (SW)
    [groupOffset, groupOffset],   // Group 4 (SE)
  ];

  // Underlying natural cultivated field earth patch for each of the 4 farmland groups (soft earthen bed, zero tiles/bricks)
  for (const [gx, gz] of groupOffsets) {
    addMesh(
      group,
      new THREE.PlaneGeometry(groupSpan + 0.52, groupSpan + 0.52),
      mats.earthBerm,
      farmCenterX + gx,
      baseY + 0.005,
      farmCenterZ + gz,
      false,
      true
    ).rotation.x = -Math.PI * 0.5;
  }

  const totalPlots = 36;
  const soilGeo = createOpenFieldPlotGeometry(plotW, plotD);
  const soilInst = new THREE.InstancedMesh(soilGeo, mats.soil, totalPlots);
  soilInst.castShadow = true;
  soilInst.receiveShadow = true;

  // Small rustic wooden corner boundary pegs at the 4 corners of each farmland group (16 total, authentic field markers)
  const pegGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.34, 6);
  const pegInst = new THREE.InstancedMesh(pegGeo, mats.timber, groupOffsets.length * 4);
  pegInst.castShadow = true;
  pegInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();

  let pIdx = 0;
  for (let g = 0; g < groupOffsets.length; g++) {
    const [gx, gz] = groupOffsets[g];

    // Place 4 subtle field corner stakes per group
    const cornerSpan = groupSpan * 0.5 + 0.14;
    const gCorners: Array<[number, number]> = [
      [-cornerSpan, -cornerSpan],
      [cornerSpan, -cornerSpan],
      [-cornerSpan, cornerSpan],
      [cornerSpan, cornerSpan],
    ];
    for (let c = 0; c < 4; c++) {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(farmCenterX + gx + gCorners[c][0], baseY + 0.16, farmCenterZ + gz + gCorners[c][1]);
      dummy.updateMatrix();
      pegInst.setMatrixAt(g * 4 + c, dummy.matrix);
    }

    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const px = farmCenterX + gx + (col - 1) * step;
        const pz = farmCenterZ + gz + (row - 1) * step;

        dummy.position.set(px, baseY + 0.015, pz);
        dummy.rotation.set(0, g % 2 === 1 ? Math.PI * 0.5 : 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        soilInst.setMatrixAt(pIdx, dummy.matrix);

        const toneShift = 0.88 + seededRand(pIdx, g, 12) * 0.2;
        tintColor.setRGB(toneShift, toneShift * 0.99, toneShift * 0.96);
        soilInst.setColorAt(pIdx, tintColor);

        pIdx++;
      }
    }
  }

  soilInst.instanceMatrix.needsUpdate = true;
  if (soilInst.instanceColor) soilInst.instanceColor.needsUpdate = true;
  soilInst.computeBoundingSphere();
  group.add(soilInst);

  pegInst.instanceMatrix.needsUpdate = true;
  pegInst.computeBoundingSphere();
  group.add(pegInst);

  // 4. Low Rustic Split-Rail Timber Perimeter Fence Framing the Farm Fields
  const railHeight = 0.66;
  const fenceSpanX = 14.9;
  const fenceMinX = farmCenterX - fenceSpanX * 0.5;
  const fenceMaxX = farmCenterX + fenceSpanX * 0.5;
  const fenceMinZ = farmCenterZ - 12.9;
  const fenceMaxZ = farmCenterZ + 8.1;

  const buildFenceSegment = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const fg = new THREE.Group();
    fg.position.set((x1 + x2) * 0.5, baseY, (z1 + z2) * 0.5);
    fg.rotation.y = angle;

    const posts = Math.max(2, Math.round(len / 2.2) + 1);
    for (let i = 0; i < posts; i++) {
      const pz = -len * 0.5 + (i * len) / (posts - 1);
      addMesh(fg, new THREE.CylinderGeometry(0.055, 0.065, railHeight, 7), mats.timber, 0, railHeight * 0.5, pz);
    }
    addMesh(fg, new THREE.BoxGeometry(0.045, 0.065, len), mats.timber, 0, railHeight * 0.78, 0);
    addMesh(fg, new THREE.BoxGeometry(0.045, 0.065, len), mats.timber, 0, railHeight * 0.42, 0);
    group.add(fg);
  };

  // South Farm Fence split cleanly for central gate leading directly into the Orchard
  buildFenceSegment(fenceMinX, fenceMaxZ, farmCenterX - 1.25, fenceMaxZ);
  buildFenceSegment(farmCenterX + 1.25, fenceMaxZ, fenceMaxX, fenceMaxZ);
  buildFenceSegment(fenceMaxX, fenceMinZ, fenceMaxX, fenceMaxZ);
  buildFenceSegment(fenceMinX, fenceMinZ, fenceMaxX, fenceMinZ);
  buildFenceSegment(fenceMinX, fenceMinZ, fenceMinX, farmCenterZ - 1.35);
  buildFenceSegment(fenceMinX, farmCenterZ + 1.35, fenceMinX, fenceMaxZ);

  // =========================================================================
  // 5. ADJACENT SUNLIT FRUIT ORCHARD (果园: 12 Pruned Fruit Trees + Mulched Beds + Harvest Props)
  // =========================================================================
  const orchardCenterX = farmCenterX; // 72.0
  const orchardCenterZ = -2.8;

  const orchardMulchMat = new THREE.MeshStandardMaterial({
    map: tex.mulchMap,
    roughness: 0.96,
    metalness: 0.0,
  });
  const orchardBarkMat = new THREE.MeshStandardMaterial({
    map: tex.orchardBarkMap,
    roughness: 0.9,
    metalness: 0.0,
  });
  const orchardLeafMat = new THREE.MeshStandardMaterial({
    map: tex.orchardLeafMap,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.0,
  });
  const fruitMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.0,
    clearcoat: 0.42,
    clearcoatRoughness: 0.25,
  });

  // Dirt lane connecting the South Farm Gate (Z=-13.9) into the Orchard central aisle
  addMesh(
    group,
    new THREE.PlaneGeometry(1.75, 18.8),
    mats.pastureDirt,
    orchardCenterX,
    pathLayerY + 0.002,
    -4.8,
    false,
    true
  ).rotation.x = -Math.PI * 0.5;

  const orchardRowsZ = [-8.2, -2.8, 2.6];
  const orchardColsX = [65.2, 69.3, 74.7, 78.8];

  // Cultivated orchard tree-row dirt strips beneath each row
  for (const rz of orchardRowsZ) {
    addMesh(
      group,
      new THREE.PlaneGeometry(16.4, 2.1),
      mats.pastureDirt,
      orchardCenterX,
      pathLayerY,
      rz,
      false,
      true
    ).rotation.x = -Math.PI * 0.5;
  }

  const treeCoords: Array<{ x: number; z: number; rowIdx: number; colIdx: number }> = [];
  orchardRowsZ.forEach((rz, rowIdx) => {
    orchardColsX.forEach((cx, colIdx) => {
      const jx = (seededRand(rowIdx, colIdx, 301) - 0.5) * 0.35;
      const jz = (seededRand(rowIdx, colIdx, 302) - 0.5) * 0.35;
      treeCoords.push({ x: cx + jx, z: rz + jz, rowIdx, colIdx });
    });
  });

  const treeCount = treeCoords.length; // 12 fruit trees
  const { trunkGeo: orchardTrunkGeo, crownGeo: orchardCrownGeo } = createOrchardTreeGeometries();
  const orchardTrunks = new THREE.InstancedMesh(orchardTrunkGeo, orchardBarkMat, treeCount);
  const orchardCrowns = new THREE.InstancedMesh(orchardCrownGeo, orchardLeafMat, treeCount);
  const treeBasins = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1.06, 1.24, 0.07, 18),
    orchardMulchMat,
    treeCount
  );
  const treeStakes = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.034, 0.04, 1.38, 6),
    mats.timber,
    treeCount
  );

  // Ripe fruits on branches: 14 fruits per tree = 168 instances (Apples, Oranges, Peaches)
  const fruitsPerTree = 14;
  const totalFruits = treeCount * fruitsPerTree;
  const fruitGeo = new THREE.SphereGeometry(0.095, 10, 8);
  fruitGeo.scale(1.0, 0.92, 1.0);
  const fruitInst = new THREE.InstancedMesh(fruitGeo, fruitMat, totalFruits);

  const rowFruitColors = [
    new THREE.Color('#CC2E2B'), // Row 0: Crisp Red Apples
    new THREE.Color('#EB851E'), // Row 1: Sunlit Golden Citrus Oranges
    new THREE.Color('#EA8074'), // Row 2: Rosy Blush Peaches
  ];

  const oDummy = new THREE.Object3D();
  const oTint = new THREE.Color();
  let fIdx = 0;

  for (let i = 0; i < treeCount; i++) {
    const t = treeCoords[i];
    const scale = 0.94 + seededRand(i, 1, 321) * 0.16;
    const rotY = seededRand(i, 2, 322) * Math.PI * 2;

    oDummy.position.set(t.x, baseY, t.z);
    oDummy.rotation.set(0, rotY, 0);
    oDummy.scale.setScalar(scale);
    oDummy.updateMatrix();
    orchardTrunks.setMatrixAt(i, oDummy.matrix);
    orchardCrowns.setMatrixAt(i, oDummy.matrix);

    const gShift = 0.88 + seededRand(i, 3, 323) * 0.22;
    oTint.setRGB(0.92 * gShift, 0.99 * gShift, 0.84 * gShift);
    orchardCrowns.setColorAt(i, oTint);

    oDummy.position.set(t.x, baseY + 0.028, t.z);
    oDummy.rotation.set(0, rotY, 0);
    oDummy.scale.setScalar(1.0);
    oDummy.updateMatrix();
    treeBasins.setMatrixAt(i, oDummy.matrix);

    oDummy.position.set(t.x + 0.34, baseY + 0.65, t.z + 0.16);
    oDummy.rotation.set(0.04, rotY, -0.14);
    oDummy.scale.setScalar(1.0);
    oDummy.updateMatrix();
    treeStakes.setMatrixAt(i, oDummy.matrix);

    const baseFruitColor = rowFruitColors[t.rowIdx];
    for (let k = 0; k < fruitsPerTree; k++) {
      const ang = (k / fruitsPerTree) * Math.PI * 2 + seededRand(i, k, 340) * 0.45;
      const rad = (0.62 + seededRand(i, k, 341) * 0.72) * scale;
      const fy = baseY + (1.88 + seededRand(i, k, 342) * 1.15) * scale;
      oDummy.position.set(t.x + Math.cos(ang) * rad, fy, t.z + Math.sin(ang) * rad);
      oDummy.rotation.set(0, ang, 0);
      oDummy.scale.setScalar(0.88 + seededRand(i, k, 343) * 0.34);
      oDummy.updateMatrix();
      fruitInst.setMatrixAt(fIdx, oDummy.matrix);

      const fVar = 0.9 + seededRand(i, k, 344) * 0.2;
      oTint.copy(baseFruitColor).multiplyScalar(fVar);
      fruitInst.setColorAt(fIdx, oTint);
      fIdx++;
    }
  }

  for (const im of [orchardTrunks, orchardCrowns, treeBasins, treeStakes, fruitInst]) {
    im.castShadow = im !== treeBasins;
    im.receiveShadow = true;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
  }

  // Orchard Perimeter Low Cedar Fence (open north entry aligning with South Farm Gate)
  const oMinX = orchardCenterX - 9.0; // 63.0
  const oMaxX = orchardCenterX + 9.0; // 81.0
  const oMinZ = orchardCenterZ - 8.0; // -10.8
  const oMaxZ = orchardCenterZ + 8.0; // +5.2

  buildFenceSegment(oMinX, oMinZ, orchardCenterX - 1.25, oMinZ);
  buildFenceSegment(orchardCenterX + 1.25, oMinZ, oMaxX, oMinZ);
  buildFenceSegment(oMinX, oMaxZ, oMaxX, oMaxZ);
  buildFenceSegment(oMinX, oMinZ, oMinX, oMaxZ);
  buildFenceSegment(oMaxX, oMinZ, oMaxX, oMaxZ);

  // Leaning Wooden Orchard Harvest Ladder beside a Citrus Tree (74.7, -2.8)
  const ladder = new THREE.Group();
  ladder.position.set(74.7 - 0.52, baseY, -2.8 + 0.65);
  ladder.rotation.y = 0.45;
  ladder.rotation.x = -0.34;
  for (const lx of [-0.22, 0.22]) {
    addMesh(ladder, new THREE.BoxGeometry(0.055, 2.35, 0.045), mats.timber, lx, 1.175, 0);
  }
  for (let r = 0; r < 6; r++) {
    addMesh(ladder, new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6), mats.crateWood, 0, 0.35 + r * 0.35, 0).rotation.z = Math.PI * 0.5;
  }
  group.add(ladder);

  // Harvested Fruit Crates & Wooden Orchard Bench along Central Aisle
  const addHarvestFruitCrate = (cx: number, cz: number, ry: number, fruitColor: THREE.Color) => {
    const cg = new THREE.Group();
    cg.position.set(cx, baseY, cz);
    cg.rotation.y = ry;
    addMesh(cg, new THREE.BoxGeometry(0.62, 0.34, 0.46), mats.crateWood, 0, 0.17, 0);
    addMesh(cg, new THREE.BoxGeometry(0.65, 0.04, 0.49), mats.timber, 0, 0.33, 0);
    const pileMat = new THREE.MeshStandardMaterial({ color: fruitColor, roughness: 0.42, metalness: 0.0 });
    for (let fx = -0.18; fx <= 0.18; fx += 0.14) {
      for (let fz = -0.11; fz <= 0.11; fz += 0.11) {
        addMesh(cg, fruitGeo, pileMat, fx, 0.36, fz, false, true);
      }
    }
    group.add(cg);
  };
  addHarvestFruitCrate(orchardCenterX - 1.15, -6.2, 0.18, rowFruitColors[0]);
  addHarvestFruitCrate(orchardCenterX - 1.25, -5.55, -0.12, rowFruitColors[1]);
  addHarvestFruitCrate(orchardCenterX + 1.22, -0.4, -0.24, rowFruitColors[2]);

  // Rustic Timber Orchard Bench facing south-west
  const bench = new THREE.Group();
  bench.position.set(orchardCenterX + 1.28, baseY, -7.2);
  bench.rotation.y = -Math.PI * 0.5;
  addMesh(bench, new THREE.BoxGeometry(1.45, 0.07, 0.42), mats.timber, 0, 0.45, 0);
  addMesh(bench, new THREE.BoxGeometry(0.11, 0.43, 0.34), mats.timber, -0.56, 0.215, 0);
  addMesh(bench, new THREE.BoxGeometry(0.11, 0.43, 0.34), mats.timber, 0.56, 0.215, 0);
  group.add(bench);

  const dispose = () => {
    Object.values(tex).forEach((t) => t.dispose());
    const geos = new Set<THREE.BufferGeometry>();
    const matSet = new Set<THREE.Material>();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        if (obj.geometry && !geos.has(obj.geometry)) {
          geos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) {
          if (m && !matSet.has(m)) {
            matSet.add(m);
            m.dispose();
          }
        }
      }
    });
  };

  const _springOrchard = new THREE.Color('#DDF5C8');
  const _summerOrchard = new THREE.Color('#FFFFFF');
  const _autumnOrchard = new THREE.Color('#E8A64A');
  const _winterOrchard = new THREE.Color('#C4CDD2');
  const _winterFrost = new THREE.Color('#D6DEE4');
  const _baseDirt = new THREE.Color('#FFFFFF');

  const updateEnvironment = (
    season: IslandSeason,
    nightLampFactor: number,
    snowAccumulation: number
  ) => {
    if (season === 'spring') {
      orchardLeafMat.color.copy(_springOrchard);
    } else if (season === 'summer') {
      orchardLeafMat.color.copy(_summerOrchard);
    } else if (season === 'autumn') {
      orchardLeafMat.color.copy(_autumnOrchard);
    } else {
      orchardLeafMat.color.copy(_winterOrchard);
    }
    if (snowAccumulation > 0.1) {
      orchardLeafMat.color.lerp(_winterFrost, snowAccumulation * 0.35);
    }
    mats.pastureDirt.color.copy(_baseDirt).lerp(_winterFrost, snowAccumulation * 0.32);
    mats.warmGlow.emissiveIntensity = 0.25 + nightLampFactor * 2.4;
    mats.glass.emissive.setHex(0xffc978);
    mats.glass.emissiveIntensity = nightLampFactor * 0.32;
    fruitInst.visible = season !== 'winter';
  };

  return { group, updateEnvironment, dispose };
}
