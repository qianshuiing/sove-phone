import * as THREE from 'three';
import { buildFarmEstateScene } from './farmEstateBuilder';
import { buildIslandNatureScene } from './islandNatureBuilder';
import type { AtmosphereSnapshot } from './islandAtmosphere';

export interface HouseExteriorHandle {
  rootGroup: THREE.Group;
  houseHitTargets: THREE.Object3D[];
  boatHitTargets: THREE.Object3D[];
  museumHitTargets: THREE.Object3D[];
  groundHitTargets: THREE.Object3D[];
  groundHeightAt: (x: number, z: number) => { y: number; walkable: boolean };
  updateEnvironment: (atmo: AtmosphereSnapshot, elapsedTime: number, dt: number) => void;
  dispose: () => void;
}

interface PbrMapBundle {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

interface ExteriorTextureCollection {
  stucco: PbrMapBundle;
  travertine: PbrMapBundle;
  cedarCladding: PbrMapBundle;
  soffitWood: PbrMapBundle;
  roofMetal: PbrMapBundle;
  pavingStone: PbrMapBundle;
  turf: PbrMapBundle;
  gravel: PbrMapBundle;
  curtainBacking: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

function seededNoise(x: number, y: number, seed = 1): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createPbrTextures(maxAnisotropy: number): ExteriorTextureCollection {
  // 1. Real Mineral Architectural Stucco (albedo + fine trowel bump + roughness)
  const stuccoCol = document.createElement('canvas');
  const stuccoBump = document.createElement('canvas');
  stuccoCol.width = stuccoBump.width = 256;
  stuccoCol.height = stuccoBump.height = 256;
  const scCtx = stuccoCol.getContext('2d')!;
  const sbCtx = stuccoBump.getContext('2d')!;
  scCtx.fillStyle = '#F1EFE9';
  scCtx.fillRect(0, 0, 256, 256);
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const n = seededNoise(x, y, 3);
      const cDelta = Math.round((n - 0.5) * 14);
      scCtx.fillStyle = `rgb(${241 + cDelta},${239 + cDelta},${232 + cDelta})`;
      scCtx.fillRect(x, y, 2, 2);
      const bVal = Math.round(115 + n * 45);
      sbCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      sbCtx.fillRect(x, y, 2, 2);
    }
  }

  // 2. Natural Roman Travertine / Limestone Blocks (albedo + mortar/pitted bump + roughness)
  const travCol = document.createElement('canvas');
  const travBump = document.createElement('canvas');
  const travRough = document.createElement('canvas');
  travCol.width = travBump.width = travRough.width = 512;
  travCol.height = travBump.height = travRough.height = 512;
  const tc = travCol.getContext('2d')!;
  const tb = travBump.getContext('2d')!;
  const tr = travRough.getContext('2d')!;
  tc.fillStyle = '#C9B9A2';
  tc.fillRect(0, 0, 512, 512);
  tb.fillStyle = '#555555';
  tb.fillRect(0, 0, 512, 512);
  tr.fillStyle = '#C8C8C8';
  tr.fillRect(0, 0, 512, 512);

  const stoneRows = 8;
  const stoneRowH = 512 / stoneRows;
  for (let r = 0; r < stoneRows; r++) {
    const shift = (r % 2) * 84;
    const cols = 3;
    const colW = 512 / cols;
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + shift;
      const by = r * stoneRowH;
      const n = seededNoise(c + 5, r + 2, 11);
      const tone = Math.round((n - 0.5) * 26);
      tc.fillStyle = `rgb(${205 + tone}, ${189 + Math.round(tone * 0.9)}, ${166 + Math.round(tone * 0.8)})`;
      tc.fillRect(bx + 3, by + 3, colW - 6, stoneRowH - 6);

      // Raised stone face in bump map, recessed mortar joint
      const faceBump = Math.round(170 + (n - 0.5) * 30);
      tb.fillStyle = `rgb(${faceBump},${faceBump},${faceBump})`;
      tb.fillRect(bx + 3, by + 3, colW - 6, stoneRowH - 6);

      const roughVal = Math.round(165 + n * 40);
      tr.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      tr.fillRect(bx + 3, by + 3, colW - 6, stoneRowH - 6);

      // Travertine horizontal sedimentary striations & pores
      for (let s = 0; s < 5; s++) {
        const sy = by + 10 + s * ((stoneRowH - 18) / 4);
        tc.fillStyle = s % 2 === 0 ? 'rgba(154,135,112,0.18)' : 'rgba(232,222,206,0.20)';
        tc.fillRect(bx + 6, sy, colW - 12, 3);
        tb.fillStyle = 'rgba(110,110,110,0.4)';
        tb.fillRect(bx + 8, sy, colW - 16, 2);
      }
    }
  }

  // 3. Natural Oiled Western Red Cedar Vertical Cladding (albedo + groove bump + roughness)
  const cedarCol = document.createElement('canvas');
  const cedarBump = document.createElement('canvas');
  const cedarRough = document.createElement('canvas');
  cedarCol.width = cedarBump.width = cedarRough.width = 512;
  cedarCol.height = cedarBump.height = cedarRough.height = 512;
  const cc = cedarCol.getContext('2d')!;
  const cb = cedarBump.getContext('2d')!;
  const cr = cedarRough.getContext('2d')!;
  const boards = 16;
  const bw = 512 / boards;
  for (let i = 0; i < boards; i++) {
    const n = seededNoise(i, 4, 21);
    const r = Math.round(138 + (n - 0.5) * 34);
    const g = Math.round(86 + (n - 0.5) * 24);
    const b = Math.round(52 + (n - 0.5) * 16);
    cc.fillStyle = `rgb(${r},${g},${b})`;
    cc.fillRect(i * bw + 2, 0, bw - 4, 512);
    // Recessed board seam
    cc.fillStyle = '#2B1B11';
    cc.fillRect(i * bw, 0, 2.5, 512);

    cb.fillStyle = '#C8C8C8';
    cb.fillRect(i * bw + 2.5, 0, bw - 5, 512);
    cb.fillStyle = '#303030';
    cb.fillRect(i * bw, 0, 2.5, 512);

    const rv = Math.round(125 + n * 40);
    cr.fillStyle = `rgb(${rv},${rv},${rv})`;
    cr.fillRect(i * bw + 2, 0, bw - 4, 512);

    // Fine wood grain fibers
    for (let f = 0; f < 8; f++) {
      const fx = i * bw + 4 + (f * (bw - 8)) / 7;
      cc.strokeStyle = f % 2 === 0 ? 'rgba(62,34,18,0.22)' : 'rgba(182,126,84,0.16)';
      cc.lineWidth = 1.1;
      cc.beginPath();
      cc.moveTo(fx, 0);
      cc.bezierCurveTo(fx + 2, 170, fx - 2, 340, fx, 512);
      cc.stroke();
    }
  }

  // 4. Warm Cedar Tongue-and-Groove Soffit
  const soffitCol = document.createElement('canvas');
  const soffitBump = document.createElement('canvas');
  soffitCol.width = soffitBump.width = 256;
  soffitCol.height = soffitBump.height = 256;
  const sfc = soffitCol.getContext('2d')!;
  const sfb = soffitBump.getContext('2d')!;
  for (let i = 0; i < 12; i++) {
    const y = (i * 256) / 12;
    const h = 256 / 12;
    const n = seededNoise(i, 9, 31);
    const delta = Math.round((n - 0.5) * 24);
    sfc.fillStyle = `rgb(${172 + delta},${118 + Math.round(delta * 0.8)},${72 + Math.round(delta * 0.6)})`;
    sfc.fillRect(0, y + 1.5, 256, h - 3);
    sfc.fillStyle = '#4B2E1B';
    sfc.fillRect(0, y, 256, 1.5);
    sfb.fillStyle = '#C8C8C8';
    sfb.fillRect(0, y + 1.5, 256, h - 3);
    sfb.fillStyle = '#404040';
    sfb.fillRect(0, y, 256, 1.5);
  }

  // 5. Standing-Seam Charcoal-Zinc Metal Roof Panels
  const roofCol = document.createElement('canvas');
  const roofBump = document.createElement('canvas');
  const roofRough = document.createElement('canvas');
  roofCol.width = roofBump.width = roofRough.width = 256;
  roofCol.height = roofBump.height = roofRough.height = 256;
  const rfc = roofCol.getContext('2d')!;
  const rfb = roofBump.getContext('2d')!;
  const rfr = roofRough.getContext('2d')!;
  const pCount = 8;
  const pw = 256 / pCount;
  for (let i = 0; i < pCount; i++) {
    const g = rfc.createLinearGradient(i * pw, 0, (i + 1) * pw, 0);
    g.addColorStop(0, '#23282E');
    g.addColorStop(0.1, '#3D444C');
    g.addColorStop(0.5, '#31373E');
    g.addColorStop(0.9, '#3A4048');
    g.addColorStop(1, '#20242A');
    rfc.fillStyle = g;
    rfc.fillRect(i * pw, 0, pw, 256);

    rfb.fillStyle = '#7A7A7A';
    rfb.fillRect(i * pw, 0, pw, 256);
    rfb.fillStyle = '#F0F0F0';
    rfb.fillRect(i * pw, 0, 3, 256);

    rfr.fillStyle = '#787878';
    rfr.fillRect(i * pw, 0, pw, 256);
    rfr.fillStyle = '#555555';
    rfr.fillRect(i * pw, 0, 3, 256);
  }

  // 6. Natural Granite / Slate Exterior Pavers
  const paveCol = document.createElement('canvas');
  const paveBump = document.createElement('canvas');
  const paveRough = document.createElement('canvas');
  paveCol.width = paveBump.width = paveRough.width = 512;
  paveCol.height = paveBump.height = paveRough.height = 512;
  const pc = paveCol.getContext('2d')!;
  const pb = paveBump.getContext('2d')!;
  const pr = paveRough.getContext('2d')!;
  pc.fillStyle = '#8F8A82';
  pc.fillRect(0, 0, 512, 512);
  pb.fillStyle = '#404040';
  pb.fillRect(0, 0, 512, 512);
  pr.fillStyle = '#D8D8D8';
  pr.fillRect(0, 0, 512, 512);
  const pg = 4;
  const pCell = 512 / pg;
  for (let r = 0; r < pg; r++) {
    for (let c = 0; c < pg; c++) {
      const n = seededNoise(c, r, 45);
      const shade = Math.round((n - 0.5) * 20);
      pc.fillStyle = `rgb(${156 + shade},${151 + shade},${143 + shade})`;
      pc.fillRect(c * pCell + 3, r * pCell + 3, pCell - 6, pCell - 6);
      pb.fillStyle = '#CCCCCC';
      pb.fillRect(c * pCell + 3, r * pCell + 3, pCell - 6, pCell - 6);
      const rv = Math.round(170 + n * 40);
      pr.fillStyle = `rgb(${rv},${rv},${rv})`;
      pr.fillRect(c * pCell + 3, r * pCell + 3, pCell - 6, pCell - 6);
    }
  }
  // Fine stone mineral fleck
  for (let i = 0; i < 3200; i++) {
    const x = (i * 97) % 512;
    const y = (i * 193) % 512;
    pc.fillStyle = i % 2 === 0 ? 'rgba(220,216,208,0.22)' : 'rgba(90,86,80,0.18)';
    pc.fillRect(x, y, 2, 2);
  }

  // 7. Realistic Natural Lawn Turf
  const turfCol = document.createElement('canvas');
  const turfBump = document.createElement('canvas');
  turfCol.width = turfBump.width = 256;
  turfCol.height = turfBump.height = 256;
  const tfc = turfCol.getContext('2d')!;
  const tfb = turfBump.getContext('2d')!;
  tfc.fillStyle = '#587046';
  tfc.fillRect(0, 0, 256, 256);
  tfb.fillStyle = '#808080';
  tfb.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const n = seededNoise(x, y, 63);
      const r = Math.round(78 + n * 28);
      const g = Math.round(102 + n * 34);
      const b = Math.round(62 + n * 20);
      tfc.fillStyle = `rgb(${r},${g},${b})`;
      tfc.fillRect(x, y, 2, 2);
      const bv = Math.round(90 + n * 120);
      tfb.fillStyle = `rgb(${bv},${bv},${bv})`;
      tfb.fillRect(x, y, 2, 2);
    }
  }

  // 8. Natural Warm Limestone & River-Pebble Foundation Gravel
  const gravCol = document.createElement('canvas');
  const gravBump = document.createElement('canvas');
  gravCol.width = gravBump.width = 256;
  gravCol.height = gravBump.height = 256;
  const gvc = gravCol.getContext('2d')!;
  const gvb = gravBump.getContext('2d')!;
  gvc.fillStyle = '#B2A898';
  gvc.fillRect(0, 0, 256, 256);
  gvb.fillStyle = '#686868';
  gvb.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 950; i++) {
    const px = Math.floor(seededNoise(i, 1, 88) * 252);
    const py = Math.floor(seededNoise(i, 2, 89) * 252);
    const rad = 2 + (i % 3);
    const shade = 148 + (i % 46);
    gvc.fillStyle = `rgb(${shade + 8},${shade + 2},${shade - 10})`;
    gvc.beginPath();
    gvc.arc(px, py, rad, 0, Math.PI * 2);
    gvc.fill();
    const bv = 120 + (i % 110);
    gvb.fillStyle = `rgb(${bv},${bv},${bv})`;
    gvb.beginPath();
    gvb.arc(px, py, rad, 0, Math.PI * 2);
    gvb.fill();
  }

  // 9. Window Depth Sheer Curtain / Interior Depth Backing Texture
  const curtCanvas = document.createElement('canvas');
  curtCanvas.width = 256;
  curtCanvas.height = 256;
  const cCtx = curtCanvas.getContext('2d')!;
  const vGrad = cCtx.createLinearGradient(0, 0, 0, 256);
  vGrad.addColorStop(0, '#222A33');
  vGrad.addColorStop(0.45, '#333D47');
  vGrad.addColorStop(0.85, '#464C4F');
  vGrad.addColorStop(1, '#2B3036');
  cCtx.fillStyle = vGrad;
  cCtx.fillRect(0, 0, 256, 256);
  // Subtle pleated sheer drape folds for realistic window depth without interior modeling
  for (let x = 0; x < 256; x += 12) {
    const fold = cCtx.createLinearGradient(x, 0, x + 12, 0);
    fold.addColorStop(0, 'rgba(255,244,225,0.03)');
    fold.addColorStop(0.5, 'rgba(255,242,218,0.12)');
    fold.addColorStop(1, 'rgba(15,20,26,0.14)');
    cCtx.fillStyle = fold;
    cCtx.fillRect(x, 0, 12, 256);
  }
  const curtainTex = configureTexture(curtCanvas, 1, 1, maxAnisotropy, true);

  // 10. Soft Radial Contact Shadow Map
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 256;
  csCanvas.height = 256;
  const csCtx = csCanvas.getContext('2d')!;
  const radGrad = csCtx.createRadialGradient(128, 128, 30, 128, 128, 126);
  radGrad.addColorStop(0, 'rgba(22, 26, 22, 0.58)');
  radGrad.addColorStop(0.65, 'rgba(22, 26, 22, 0.28)');
  radGrad.addColorStop(1, 'rgba(22, 26, 22, 0.0)');
  csCtx.fillStyle = radGrad;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadowTex = new THREE.CanvasTexture(csCanvas);
  contactShadowTex.needsUpdate = true;

  return {
    stucco: {
      map: configureTexture(stuccoCol, 3, 2, maxAnisotropy, true),
      bumpMap: configureTexture(stuccoBump, 3, 2, maxAnisotropy, false),
    },
    travertine: {
      map: configureTexture(travCol, 2, 1.5, maxAnisotropy, true),
      bumpMap: configureTexture(travBump, 2, 1.5, maxAnisotropy, false),
      roughnessMap: configureTexture(travRough, 2, 1.5, maxAnisotropy, false),
    },
    cedarCladding: {
      map: configureTexture(cedarCol, 2, 1, maxAnisotropy, true),
      bumpMap: configureTexture(cedarBump, 2, 1, maxAnisotropy, false),
      roughnessMap: configureTexture(cedarRough, 2, 1, maxAnisotropy, false),
    },
    soffitWood: {
      map: configureTexture(soffitCol, 4, 2, maxAnisotropy, true),
      bumpMap: configureTexture(soffitBump, 4, 2, maxAnisotropy, false),
    },
    roofMetal: {
      map: configureTexture(roofCol, 5, 2, maxAnisotropy, true),
      bumpMap: configureTexture(roofBump, 5, 2, maxAnisotropy, false),
      roughnessMap: configureTexture(roofRough, 5, 2, maxAnisotropy, false),
    },
    pavingStone: {
      map: configureTexture(paveCol, 4, 3, maxAnisotropy, true),
      bumpMap: configureTexture(paveBump, 4, 3, maxAnisotropy, false),
      roughnessMap: configureTexture(paveRough, 4, 3, maxAnisotropy, false),
    },
    turf: {
      map: configureTexture(turfCol, 10, 7, maxAnisotropy, true),
      bumpMap: configureTexture(turfBump, 10, 7, maxAnisotropy, false),
    },
    gravel: {
      map: configureTexture(gravCol, 6, 6, maxAnisotropy, true),
      bumpMap: configureTexture(gravBump, 6, 6, maxAnisotropy, false),
    },
    curtainBacking: curtainTex,
    contactShadow: contactShadowTex,
  };
}

/** Generate photorealistic outdoor sky & horizon reflection environment texture */
export function createOutdoorSkyEnvironmentTexture(
  renderer: THREE.WebGLRenderer
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Sky-to-horizon-to-ground realistic atmospheric gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0.0, '#4E82BE'); // Crisp zenith blue
  skyGrad.addColorStop(0.24, '#7AA8D6');
  skyGrad.addColorStop(0.42, '#BED7EB');
  skyGrad.addColorStop(0.495, '#EFE9DF'); // Warm sunlit horizon haze
  skyGrad.addColorStop(0.505, '#B6B1A6'); // Horizon ground line
  skyGrad.addColorStop(0.66, '#7C796F');
  skyGrad.addColorStop(1.0, '#4A4B45');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft sunlit cloud wisps in upper hemisphere
  for (let i = 0; i < 18; i++) {
    const cx = (i * 137 + 40) % 1024;
    const cy = 95 + (i % 5) * 28;
    const rx = 70 + (i % 4) * 38;
    const ry = 14 + (i % 3) * 8;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cg.addColorStop(0, 'rgba(255, 252, 245, 0.36)');
    cg.addColorStop(0.6, 'rgba(255, 250, 242, 0.14)');
    cg.addColorStop(1, 'rgba(255, 250, 242, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Solar glow disc (aligned roughly with South-West key sun direction)
  const sunGrad = ctx.createRadialGradient(290, 155, 4, 290, 155, 110);
  sunGrad.addColorStop(0, 'rgba(255, 250, 232, 0.98)');
  sunGrad.addColorStop(0.18, 'rgba(255, 238, 200, 0.65)');
  sunGrad.addColorStop(0.55, 'rgba(255, 228, 185, 0.16)');
  sunGrad.addColorStop(1, 'rgba(255, 228, 185, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(160, 40, 260, 230);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.needsUpdate = true;
  return tex;
}

function createMaterials(tex: ExteriorTextureCollection) {
  return {
    stucco: new THREE.MeshStandardMaterial({
      map: tex.stucco.map,
      bumpMap: tex.stucco.bumpMap,
      bumpScale: 0.015,
      roughness: 0.88,
      metalness: 0.0,
    }),
    travertine: new THREE.MeshStandardMaterial({
      map: tex.travertine.map,
      bumpMap: tex.travertine.bumpMap,
      bumpScale: 0.032,
      roughnessMap: tex.travertine.roughnessMap,
      roughness: 0.85,
      metalness: 0.02,
    }),
    cedar: new THREE.MeshStandardMaterial({
      map: tex.cedarCladding.map,
      bumpMap: tex.cedarCladding.bumpMap,
      bumpScale: 0.028,
      roughnessMap: tex.cedarCladding.roughnessMap,
      roughness: 0.68,
      metalness: 0.03,
    }),
    soffitWood: new THREE.MeshStandardMaterial({
      map: tex.soffitWood.map,
      bumpMap: tex.soffitWood.bumpMap,
      bumpScale: 0.018,
      roughness: 0.56,
      metalness: 0.02,
    }),
    roofMetal: new THREE.MeshStandardMaterial({
      map: tex.roofMetal.map,
      bumpMap: tex.roofMetal.bumpMap,
      bumpScale: 0.03,
      roughnessMap: tex.roofMetal.roughnessMap,
      roughness: 0.42,
      metalness: 0.68,
    }),
    fasciaDark: new THREE.MeshStandardMaterial({
      color: 0x24282d,
      roughness: 0.34,
      metalness: 0.78,
    }),
    windowFrame: new THREE.MeshStandardMaterial({
      color: 0x1d2126,
      roughness: 0.28,
      metalness: 0.82,
    }),
    windowGlass: new THREE.MeshPhysicalMaterial({
      color: 0x9cb4c7,
      roughness: 0.03,
      metalness: 0.08,
      transparent: true,
      opacity: 0.36,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      ior: 1.52,
      envMapIntensity: 1.9,
    }),
    windowBacking: new THREE.MeshStandardMaterial({
      map: tex.curtainBacking,
      roughness: 0.92,
      metalness: 0.0,
    }),
    frostedGlass: new THREE.MeshPhysicalMaterial({
      color: 0xdce4ea,
      roughness: 0.3,
      metalness: 0.04,
      clearcoat: 0.5,
      envMapIntensity: 1.2,
    }),
    entryDoorWood: new THREE.MeshStandardMaterial({
      map: tex.cedarCladding.map,
      bumpMap: tex.cedarCladding.bumpMap,
      bumpScale: 0.018,
      color: 0x9c6e4e,
      roughness: 0.44,
      metalness: 0.05,
    }),
    brushedBrass: new THREE.MeshPhysicalMaterial({
      color: 0xc8a363,
      roughness: 0.22,
      metalness: 0.94,
      clearcoat: 0.3,
      envMapIntensity: 1.5,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xd8dde2,
      roughness: 0.16,
      metalness: 0.95,
      envMapIntensity: 1.5,
    }),
    pavingStone: new THREE.MeshStandardMaterial({
      map: tex.pavingStone.map,
      bumpMap: tex.pavingStone.bumpMap,
      bumpScale: 0.024,
      roughnessMap: tex.pavingStone.roughnessMap,
      roughness: 0.86,
      metalness: 0.02,
    }),
    plinthConcrete: new THREE.MeshStandardMaterial({
      color: 0xb6aea0,
      roughness: 0.86,
      metalness: 0.02,
    }),
    plinthDark: new THREE.MeshStandardMaterial({
      color: 0xa19788,
      roughness: 0.86,
      metalness: 0.02,
    }),
    turf: new THREE.MeshStandardMaterial({
      map: tex.turf.map,
      bumpMap: tex.turf.bumpMap,
      bumpScale: 0.022,
      roughness: 0.94,
      metalness: 0.0,
    }),
    gravel: new THREE.MeshStandardMaterial({
      map: tex.gravel.map,
      bumpMap: tex.gravel.bumpMap,
      bumpScale: 0.028,
      roughness: 0.92,
      metalness: 0.0,
    }),
    warmGlow: new THREE.MeshStandardMaterial({
      color: 0xfff0d1,
      emissive: 0xffc978,
      emissiveIntensity: 1.5,
      roughness: 0.3,
    }),
    balustradeGlass: new THREE.MeshPhysicalMaterial({
      color: 0xcadce8,
      roughness: 0.04,
      metalness: 0.06,
      transparent: true,
      opacity: 0.26,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 1.75,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    contactShadow: new THREE.MeshBasicMaterial({
      map: tex.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.0,
    }),
  };
}

type Mats = ReturnType<typeof createMaterials>;

function placeMesh(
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

/**
 * Deeply recessed exterior window bay (outer surround trim + sloped drip sill + mullions +
 * sheer-curtain depth plane + reflective Low-E glass). Faces +Z in local space.
 */
function buildRecessedWindow(
  mats: Mats,
  width: number,
  height: number,
  mullionCols: number,
  hasTransom = false
): THREE.Group {
  const g = new THREE.Group();
  const depth = 0.2;
  const frameT = 0.06;

  // Deep architectural window box surround
  placeMesh(g, new THREE.BoxGeometry(width, frameT, depth), mats.windowFrame, 0, height * 0.5 - frameT * 0.5, 0);
  placeMesh(g, new THREE.BoxGeometry(width, frameT, depth), mats.windowFrame, 0, -height * 0.5 + frameT * 0.5, 0);
  placeMesh(g, new THREE.BoxGeometry(frameT, height, depth), mats.windowFrame, -width * 0.5 + frameT * 0.5, 0, 0);
  placeMesh(g, new THREE.BoxGeometry(frameT, height, depth), mats.windowFrame, width * 0.5 - frameT * 0.5, 0, 0);

  // Projecting sloped metal sill + drip lip
  placeMesh(
    g,
    new THREE.BoxGeometry(width + 0.1, 0.045, depth + 0.12),
    mats.fasciaDark,
    0,
    -height * 0.5 - 0.015,
    0.045
  );

  // Slim inner mullions recessed slightly inside frame
  if (mullionCols > 1) {
    for (let i = 1; i < mullionCols; i++) {
      const mx = -width * 0.5 + (width / mullionCols) * i;
      placeMesh(g, new THREE.BoxGeometry(0.038, height - frameT * 2, depth * 0.65), mats.windowFrame, mx, 0, -0.015);
    }
  }
  if (hasTransom) {
    placeMesh(
      g,
      new THREE.BoxGeometry(width - frameT * 2, 0.042, depth * 0.65),
      mats.windowFrame,
      0,
      height * 0.23,
      -0.015
    );
  }

  // Interior depth backing (sheer pleated drapery shadow) + outer glossy Low-E glazing
  placeMesh(
    g,
    new THREE.BoxGeometry(width - frameT * 1.6, height - frameT * 1.6, 0.02),
    mats.windowBacking,
    0,
    0,
    -0.065,
    false,
    false
  );
  placeMesh(
    g,
    new THREE.BoxGeometry(width - frameT * 1.6, height - frameT * 1.6, 0.014),
    mats.windowGlass,
    0,
    0,
    -0.01,
    false,
    true
  );

  return g;
}

/** Recessed soffit downlight fixture */
function buildSoffitLight(mats: Mats): THREE.Group {
  const g = new THREE.Group();
  placeMesh(g, new THREE.CylinderGeometry(0.065, 0.065, 0.015, 16), mats.fasciaDark, 0, 0, 0, false, false);
  placeMesh(g, new THREE.CylinderGeometry(0.045, 0.045, 0.018, 16), mats.warmGlow, 0, -0.002, 0, false, false);
  return g;
}

/** Architectural exterior cedar brise-soleil louver screen */
function buildLouverScreen(
  mats: Mats,
  width: number,
  height: number,
  finCount: number
): THREE.Group {
  const g = new THREE.Group();
  placeMesh(g, new THREE.BoxGeometry(width, 0.045, 0.16), mats.fasciaDark, 0, height * 0.5, 0);
  placeMesh(g, new THREE.BoxGeometry(width, 0.045, 0.16), mats.fasciaDark, 0, -height * 0.5, 0);
  for (let i = 0; i < finCount; i++) {
    const fx = -width * 0.5 + 0.07 + (i * (width - 0.14)) / Math.max(1, finCount - 1);
    const fin = placeMesh(g, new THREE.BoxGeometry(0.036, height - 0.04, 0.13), mats.cedar, fx, 0, 0);
    fin.rotation.y = 0.24;
  }
  return g;
}

/** Sculpted hipped roof with 3D standing-seam ribs, hip ridge caps, cedar soffit, and rain gutters */
function buildRealisticHippedRoof(
  mats: Mats,
  spanX: number,
  spanZ: number,
  baseY: number,
  overhang: number,
  peakHeight: number
): THREE.Group {
  const g = new THREE.Group();
  g.position.y = baseY;

  const fullW = spanX + overhang * 2;
  const fullD = spanZ + overhang * 2;
  const hw = fullW * 0.5;
  const hd = fullD * 0.5;
  const ridgeHalf = Math.max(0.65, (fullW - fullD) * 0.5 + 0.55);
  const y0 = 0.18;
  const y1 = y0 + peakHeight;

  // Under-eave cedar soffit + recessed soffit downlights
  placeMesh(g, new THREE.BoxGeometry(fullW, 0.06, fullD), mats.soffitWood, 0, 0.03, 0);
  for (const lx of [-hw + 0.45, -hw * 0.35, hw * 0.35, hw - 0.45]) {
    const slF = buildSoffitLight(mats);
    slF.position.set(lx, 0, hd - overhang * 0.48);
    g.add(slF);
    const slB = buildSoffitLight(mats);
    slB.position.set(lx, 0, -hd + overhang * 0.48);
    g.add(slB);
  }

  // Dark zinc perimeter fascia + architectural box rain gutter
  const fH = 0.18;
  placeMesh(g, new THREE.BoxGeometry(fullW + 0.04, fH, 0.06), mats.fasciaDark, 0, 0.11, hd);
  placeMesh(g, new THREE.BoxGeometry(fullW + 0.04, fH, 0.06), mats.fasciaDark, 0, 0.11, -hd);
  placeMesh(g, new THREE.BoxGeometry(0.06, fH, fullD + 0.04), mats.fasciaDark, -hw, 0.11, 0);
  placeMesh(g, new THREE.BoxGeometry(0.06, fH, fullD + 0.04), mats.fasciaDark, hw, 0.11, 0);

  // Subtle exterior rain gutters along eaves
  placeMesh(g, new THREE.BoxGeometry(fullW + 0.14, 0.07, 0.09), mats.fasciaDark, 0, 0.08, hd + 0.065);
  placeMesh(g, new THREE.BoxGeometry(fullW + 0.14, 0.07, 0.09), mats.fasciaDark, 0, 0.08, -hd - 0.065);

  // Hipped roof geometry
  const positions = new Float32Array([
    -hw, y0, hd, hw, y0, hd, ridgeHalf, y1, 0,
    -hw, y0, hd, ridgeHalf, y1, 0, -ridgeHalf, y1, 0,
    hw, y0, -hd, -hw, y0, -hd, -ridgeHalf, y1, 0,
    hw, y0, -hd, -ridgeHalf, y1, 0, ridgeHalf, y1, 0,
    -hw, y0, -hd, -hw, y0, hd, -ridgeHalf, y1, 0,
    hw, y0, hd, hw, y0, -hd, ridgeHalf, y1, 0,
  ]);
  const uvs = new Float32Array([
    0, 0, 4, 0, 3.2, 2,
    0, 0, 3.2, 2, 0.8, 2,
    0, 0, 4, 0, 3.2, 2,
    0, 0, 3.2, 2, 0.8, 2,
    0, 0, 2, 0, 1, 2,
    0, 0, 2, 0, 1, 2,
  ]);
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  roofGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  roofGeo.computeVertexNormals();

  const roofMesh = new THREE.Mesh(roofGeo, mats.roofMetal);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  g.add(roofMesh);

  // 3D Standing-Seam Raised Ribs along South and North roof slopes
  const slopeAngle = Math.atan2(peakHeight, hd);
  const slopeLen = Math.hypot(hd, peakHeight);
  for (let rx = -ridgeHalf + 0.22; rx <= ridgeHalf - 0.22; rx += 0.44) {
    const ribS = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.032, slopeLen), mats.fasciaDark);
    ribS.position.set(rx, (y0 + y1) * 0.5 + 0.01, hd * 0.5);
    ribS.rotation.x = slopeAngle;
    ribS.castShadow = true;
    g.add(ribS);

    const ribN = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.032, slopeLen), mats.fasciaDark);
    ribN.position.set(rx, (y0 + y1) * 0.5 + 0.01, -hd * 0.5);
    ribN.rotation.x = -slopeAngle;
    ribN.castShadow = true;
    g.add(ribN);
  }

  // Top Ridge Cap & 4 Diagonal Hip Ridge Caps
  placeMesh(g, new THREE.BoxGeometry(ridgeHalf * 2 + 0.1, 0.075, 0.16), mats.fasciaDark, 0, y1 + 0.02, 0);

  const hipCorners: Array<[number, number]> = [
    [-hw, hd],
    [hw, hd],
    [-hw, -hd],
    [hw, -hd],
  ];
  for (const [cx, cz] of hipCorners) {
    const sx = cx < 0 ? -ridgeHalf : ridgeHalf;
    const pStart = new THREE.Vector3(sx, y1 + 0.02, 0);
    const pEnd = new THREE.Vector3(cx, y0 + 0.02, cz);
    const dir = new THREE.Vector3().subVectors(pEnd, pStart);
    const len = dir.length();
    const hipCap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, len), mats.fasciaDark);
    hipCap.position.copy(pStart).addScaledVector(dir, 0.5);
    hipCap.lookAt(pEnd);
    hipCap.castShadow = true;
    g.add(hipCap);
  }

  return g;
}

/** Flat cantilevered architectural wing roof with cedar soffit, parapet coping & downlights */
function buildFlatCantileverRoof(
  mats: Mats,
  spanX: number,
  spanZ: number,
  baseY: number,
  overhang: number,
  withDownlights = true
): THREE.Group {
  const g = new THREE.Group();
  g.position.y = baseY;
  const fullW = spanX + overhang * 2;
  const fullD = spanZ + overhang * 2;

  placeMesh(g, new THREE.BoxGeometry(fullW, 0.05, fullD), mats.soffitWood, 0, 0.025, 0);
  placeMesh(g, new THREE.BoxGeometry(fullW + 0.05, 0.22, fullD + 0.05), mats.fasciaDark, 0, 0.16, 0);
  // Recessed dark standing-seam / gravel roof membrane inside parapet
  placeMesh(g, new THREE.BoxGeometry(fullW - 0.22, 0.04, fullD - 0.22), mats.roofMetal, 0, 0.26, 0);

  if (withDownlights) {
    for (const lx of [-fullW * 0.3, 0, fullW * 0.3]) {
      const sl = buildSoffitLight(mats);
      sl.position.set(lx, 0, fullD * 0.5 - overhang * 0.52);
      g.add(sl);
    }
  }
  return g;
}

/** Up-down architectural brass/dark-bronze exterior wall sconce */
function buildWallSconce(mats: Mats): THREE.Group {
  const g = new THREE.Group();
  placeMesh(g, new THREE.BoxGeometry(0.085, 0.24, 0.1), mats.fasciaDark, 0, 0, 0);
  placeMesh(g, new THREE.BoxGeometry(0.065, 0.035, 0.07), mats.warmGlow, 0, 0.12, 0.01, false, false);
  placeMesh(g, new THREE.BoxGeometry(0.065, 0.035, 0.07), mats.warmGlow, 0, -0.12, 0.01, false, false);
  return g;
}

export function buildHouseExteriorScene(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): HouseExteriorHandle {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const textures = createPbrTextures(maxAniso);
  const mats = createMaterials(textures);

  const rootGroup = new THREE.Group();

  // 0. Sculpted Coastal Island Terrain, Ocean, Mountain Spring, Forest Lake & River
  const islandNature = buildIslandNatureScene(renderer, isSoftwareGl);
  rootGroup.add(islandNature.group);

  // 1. Flush Natural Limestone-Pebble Foundation Margin (zero dark/black border frame; meadow grass wraps right up to podium)
  placeMesh(rootGroup, new THREE.BoxGeometry(15.9, 0.045, 8.95), mats.gravel, 0, -0.022, -0.75, false, true);

  // Raised Architectural Concrete & Granite Foundation Platform (Y = 0 .. 0.30)
  const podiumGroup = new THREE.Group();
  placeMesh(podiumGroup, new THREE.BoxGeometry(15.6, 0.3, 8.6), mats.plinthConcrete, 0, 0.15, -0.8);
  // Front South Granite Terrace & Entry Plaza
  placeMesh(podiumGroup, new THREE.BoxGeometry(10.7, 0.28, 2.5), mats.pavingStone, -2.15, 0.14, 4.15);
  placeMesh(podiumGroup, new THREE.BoxGeometry(4.7, 0.28, 1.5), mats.pavingStone, 5.3, 0.14, 4.8);

  // Floating Architectural Entry Steps with Recessed Shadow-Gap Risers
  placeMesh(podiumGroup, new THREE.BoxGeometry(3.2, 0.08, 0.56), mats.plinthDark, 1.65, 0.04, 6.0);
  placeMesh(podiumGroup, new THREE.BoxGeometry(3.45, 0.045, 0.68), mats.pavingStone, 1.65, 0.095, 6.04);
  placeMesh(podiumGroup, new THREE.BoxGeometry(3.05, 0.12, 0.48), mats.plinthDark, 1.65, 0.11, 5.56);
  placeMesh(podiumGroup, new THREE.BoxGeometry(3.25, 0.05, 0.6), mats.pavingStone, 1.65, 0.185, 5.6);

  // Stone Entry Approach Path
  placeMesh(podiumGroup, new THREE.BoxGeometry(2.4, 0.025, 1.38), mats.pavingStone, 1.65, 0.012, 6.72, false, true);
  rootGroup.add(podiumGroup);

  const floorY = 0.3;

  // =========================================================================
  // 2. THREE INTERLOCKING SINGLE-STORY VOLUMES (Pure Exterior Architecture)
  // =========================================================================

  // --- VOLUME A: Central Living Pavilion ---
  const mainW = 6.6;
  const mainD = 7.2;
  const mainH = 4.0;
  const mainGroup = new THREE.Group();
  mainGroup.position.set(-0.1, floorY, -0.3);

  placeMesh(mainGroup, new THREE.BoxGeometry(mainW, mainH, mainD), mats.stucco, 0, mainH * 0.5, 0);
  // Recessed dark foundation drip-screed + travertine base plinth course
  placeMesh(mainGroup, new THREE.BoxGeometry(mainW + 0.04, 0.12, mainD + 0.04), mats.plinthDark, 0, 0.06, 0);
  placeMesh(mainGroup, new THREE.BoxGeometry(mainW + 0.08, 0.32, mainD + 0.08), mats.travertine, 0, 0.28, 0);

  // Travertine framing piers on South facade
  placeMesh(mainGroup, new THREE.BoxGeometry(0.68, mainH, 0.24), mats.travertine, -mainW * 0.5 + 0.32, mainH * 0.5, mainD * 0.5 + 0.06);
  placeMesh(mainGroup, new THREE.BoxGeometry(0.42, mainH, 0.24), mats.travertine, 0.45, mainH * 0.5, mainD * 0.5 + 0.06);
  placeMesh(mainGroup, new THREE.BoxGeometry(0.48, mainH, 0.24), mats.travertine, mainW * 0.5 - 0.22, mainH * 0.5, mainD * 0.5 + 0.06);

  // Expansive Recessed Living Glazing Bay
  const frontGlass = buildRecessedWindow(mats, 2.75, 2.95, 3, true);
  frontGlass.position.set(-1.18, 1.66, mainD * 0.5 + 0.03);
  mainGroup.add(frontGlass);

  // Rear North Gallery Windows
  const rearWinLeft = buildRecessedWindow(mats, 2.2, 2.45, 2, false);
  rearWinLeft.rotation.y = Math.PI;
  rearWinLeft.position.set(-1.55, 1.74, -mainD * 0.5 - 0.03);
  mainGroup.add(rearWinLeft);

  const rearWinRight = buildRecessedWindow(mats, 2.2, 2.45, 2, false);
  rearWinRight.rotation.y = Math.PI;
  rearWinRight.position.set(1.55, 1.74, -mainD * 0.5 - 0.03);
  mainGroup.add(rearWinRight);

  // Standing-Seam Hipped Roof with 3D Ribs & Cedar Soffits
  mainGroup.add(buildRealisticHippedRoof(mats, mainW, mainD, mainH, 0.9, 1.18));

  // Travertine Stone Chimney Stack with Crown Cap & Metal Flue Hood
  placeMesh(mainGroup, new THREE.BoxGeometry(0.94, 5.65, 0.84), mats.travertine, -2.35, 2.82, -2.15);
  placeMesh(mainGroup, new THREE.BoxGeometry(1.06, 0.1, 0.96), mats.plinthConcrete, -2.35, 5.68, -2.15);
  placeMesh(mainGroup, new THREE.BoxGeometry(0.54, 0.14, 0.46), mats.fasciaDark, -2.35, 5.78, -2.15);

  rootGroup.add(mainGroup);

  // --- VOLUME B: East Oiled-Cedar Wing ---
  const eastW = 4.6;
  const eastD = 8.3;
  const eastH = 3.4;
  const eastGroup = new THREE.Group();
  eastGroup.position.set(5.3, floorY, -0.05);

  placeMesh(eastGroup, new THREE.BoxGeometry(eastW, eastH, eastD), mats.cedar, 0, eastH * 0.5, 0);
  placeMesh(eastGroup, new THREE.BoxGeometry(eastW + 0.04, 0.12, eastD + 0.04), mats.plinthDark, 0, 0.06, 0);
  placeMesh(eastGroup, new THREE.BoxGeometry(eastW + 0.08, 0.3, eastD + 0.08), mats.travertine, 0, 0.27, 0);
  placeMesh(eastGroup, new THREE.BoxGeometry(0.48, eastH, 1.15), mats.travertine, eastW * 0.5 - 0.16, eastH * 0.5, eastD * 0.5 - 0.48);

  const eastFrontWin = buildRecessedWindow(mats, 3.15, 2.45, 3, false);
  eastFrontWin.position.set(-0.22, 1.58, eastD * 0.5 + 0.03);
  eastGroup.add(eastFrontWin);

  const eastSideWin1 = buildRecessedWindow(mats, 2.35, 2.25, 2, false);
  eastSideWin1.rotation.y = Math.PI * 0.5;
  eastSideWin1.position.set(eastW * 0.5 + 0.03, 1.58, 1.55);
  eastGroup.add(eastSideWin1);

  const eastSideWin2 = buildRecessedWindow(mats, 2.1, 1.25, 2, false);
  eastSideWin2.rotation.y = Math.PI * 0.5;
  eastSideWin2.position.set(eastW * 0.5 + 0.03, 2.08, -2.05);
  eastGroup.add(eastSideWin2);

  const eastLouver = buildLouverScreen(mats, 1.12, 2.5, 7);
  eastLouver.rotation.y = Math.PI * 0.5;
  eastLouver.position.set(eastW * 0.5 + 0.12, 1.58, -0.25);
  eastGroup.add(eastLouver);

  const eastRearWin = buildRecessedWindow(mats, 2.6, 2.2, 2, false);
  eastRearWin.rotation.y = Math.PI;
  eastRearWin.position.set(0, 1.58, -eastD * 0.5 - 0.03);
  eastGroup.add(eastRearWin);

  eastGroup.add(buildFlatCantileverRoof(mats, eastW, eastD, eastH, 0.58, true));
  rootGroup.add(eastGroup);

  // --- GRAND ENTRANCE PORTICO (X: +1.65, Z: +3.45) ---
  const portico = new THREE.Group();
  portico.position.set(1.65, floorY, 3.45);
  portico.add(buildFlatCantileverRoof(mats, 2.72, 1.92, 3.22, 0.24, true));

  // Slim charcoal steel columns with bolted base plates
  for (const cx of [-1.28, 1.24]) {
    placeMesh(portico, new THREE.BoxGeometry(0.13, 3.22, 0.13), mats.fasciaDark, cx, 1.61, 0.85);
    placeMesh(portico, new THREE.BoxGeometry(0.22, 0.035, 0.22), mats.fasciaDark, cx, 0.017, 0.85);
  }

  // Solid Cedar/Walnut Double Pivot Front Door + Brushed Brass Hardware + Sidelights
  placeMesh(portico, new THREE.BoxGeometry(2.04, 2.66, 0.16), mats.windowFrame, 0, 1.33, -0.14);
  placeMesh(portico, new THREE.BoxGeometry(0.66, 2.52, 0.09), mats.entryDoorWood, -0.34, 1.28, -0.1);
  placeMesh(portico, new THREE.BoxGeometry(0.66, 2.52, 0.09), mats.entryDoorWood, 0.34, 1.28, -0.1);
  // Subtle bronze door inlay trim + threshold plate
  placeMesh(portico, new THREE.BoxGeometry(1.98, 0.03, 0.18), mats.chrome, 0, 0.015, -0.1);
  placeMesh(portico, new THREE.CylinderGeometry(0.015, 0.015, 1.15, 12), mats.brushedBrass, -0.07, 1.22, -0.02);
  placeMesh(portico, new THREE.CylinderGeometry(0.015, 0.015, 1.15, 12), mats.brushedBrass, 0.07, 1.22, -0.02);
  // Frosted sidelights
  placeMesh(portico, new THREE.BoxGeometry(0.26, 2.5, 0.04), mats.frostedGlass, -0.84, 1.28, -0.1);
  placeMesh(portico, new THREE.BoxGeometry(0.26, 2.5, 0.04), mats.frostedGlass, 0.84, 1.28, -0.1);

  const sconceL = buildWallSconce(mats);
  sconceL.position.set(-1.14, 1.72, -0.05);
  portico.add(sconceL);
  const sconceR = buildWallSconce(mats);
  sconceR.position.set(1.14, 1.72, -0.05);
  portico.add(sconceR);

  rootGroup.add(portico);

  // --- VOLUME C: West Travertine & Stucco Wing ---
  const westW = 4.3;
  const westD = 6.7;
  const westH = 3.4;
  const westGroup = new THREE.Group();
  westGroup.position.set(-5.45, floorY, -0.45);

  placeMesh(westGroup, new THREE.BoxGeometry(westW, westH, westD), mats.stucco, 0, westH * 0.5, 0);
  placeMesh(westGroup, new THREE.BoxGeometry(westW + 0.04, 0.12, westD + 0.04), mats.plinthDark, 0, 0.06, 0);
  placeMesh(westGroup, new THREE.BoxGeometry(westW + 0.08, 0.36, westD + 0.08), mats.travertine, 0, 0.3, 0);
  placeMesh(westGroup, new THREE.BoxGeometry(1.75, westH, westD + 0.08), mats.travertine, -westW * 0.5 + 0.86, westH * 0.5, 0);

  const westFrontWin = buildRecessedWindow(mats, 2.3, 2.35, 2, false);
  westFrontWin.position.set(0.55, 1.56, westD * 0.5 + 0.03);
  westGroup.add(westFrontWin);

  const westFrontLouver = buildLouverScreen(mats, 1.05, 2.35, 6);
  westFrontLouver.position.set(-1.25, 1.56, westD * 0.5 + 0.09);
  westGroup.add(westFrontLouver);

  const westSideWin1 = buildRecessedWindow(mats, 2.2, 2.2, 2, false);
  westSideWin1.rotation.y = -Math.PI * 0.5;
  westSideWin1.position.set(-westW * 0.5 - 0.07, 1.58, 1.45);
  westGroup.add(westSideWin1);

  const westSideWin2 = buildRecessedWindow(mats, 1.9, 1.15, 2, false);
  westSideWin2.rotation.y = -Math.PI * 0.5;
  westSideWin2.position.set(-westW * 0.5 - 0.07, 2.04, -1.65);
  westGroup.add(westSideWin2);

  const westRearWin = buildRecessedWindow(mats, 2.4, 2.1, 2, false);
  westRearWin.rotation.y = Math.PI;
  westRearWin.position.set(0.25, 1.58, -westD * 0.5 - 0.03);
  westGroup.add(westRearWin);

  westGroup.add(buildFlatCantileverRoof(mats, westW, westD, westH, 0.58, true));
  rootGroup.add(westGroup);

  // =========================================================================
  // 3. SOUTH VERANDA PERGOLA, STAINLESS SPIGOT BALUSTRADE & DOWNSPOUTS
  // =========================================================================
  const veranda = new THREE.Group();
  veranda.position.set(-5.4, floorY, 3.88);

  placeMesh(veranda, new THREE.BoxGeometry(4.1, 0.13, 0.13), mats.fasciaDark, 0, 2.96, 0.96);
  for (const px of [-1.96, 1.96]) {
    placeMesh(veranda, new THREE.BoxGeometry(0.12, 2.98, 0.12), mats.fasciaDark, px, 1.49, 0.96);
    placeMesh(veranda, new THREE.BoxGeometry(0.2, 0.035, 0.2), mats.fasciaDark, px, 0.017, 0.96);
  }
  for (let i = 0; i < 9; i++) {
    const lx = -1.8 + i * 0.45;
    placeMesh(veranda, new THREE.BoxGeometry(0.055, 0.11, 1.94), mats.cedar, lx, 2.96, 0.02);
  }

  // Frameless glass terrace balustrade with stainless steel spigots
  placeMesh(veranda, new THREE.BoxGeometry(7.3, 0.92, 0.03), mats.balustradeGlass, 1.65, 0.46, 1.42, false, false);
  placeMesh(veranda, new THREE.BoxGeometry(7.35, 0.035, 0.055), mats.fasciaDark, 1.65, 0.93, 1.42);
  for (let sx = -1.8; sx <= 5.1; sx += 1.15) {
    placeMesh(veranda, new THREE.BoxGeometry(0.045, 0.16, 0.055), mats.chrome, sx, 0.08, 1.42);
  }

  // Architectural rainwater downspouts with wall brackets
  for (const [dx, dz] of [
    [-7.55, 2.78],
    [7.55, 4.0],
    [-3.38, -3.95],
  ] as const) {
    placeMesh(rootGroup, new THREE.CylinderGeometry(0.038, 0.038, 3.42, 12), mats.fasciaDark, dx, floorY + 1.71, dz);
    placeMesh(rootGroup, new THREE.BoxGeometry(0.11, 0.04, 0.11), mats.fasciaDark, dx, floorY + 1.1, dz);
    placeMesh(rootGroup, new THREE.BoxGeometry(0.11, 0.04, 0.11), mats.fasciaDark, dx, floorY + 2.6, dz);
  }

  rootGroup.add(veranda);

  // =========================================================================
  // 4. REALISTIC 4-GROUP FARMLAND (9 PLOTS PER GROUP) + BARN WAREHOUSE
  // =========================================================================
  const farmEstate = buildFarmEstateScene(renderer, isSoftwareGl);
  rootGroup.add(farmEstate.group);

  // =========================================================================
  // 5. NATURAL GOLDEN-HOUR ARCHITECTURAL DAYLIGHT RIG
  // =========================================================================
  const hemi = new THREE.HemisphereLight(0xcfe4fa, 0x8d8170, 0.9);
  hemi.position.set(8, 28, 0);
  rootGroup.add(hemi);

  const sun = new THREE.DirectionalLight(0xffedd4, 2.45);
  sun.position.set(-48, 78, 72);
  sun.target.position.set(-10, 0.5, -2);
  sun.castShadow = !isSoftwareGl;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 320;
  sun.shadow.camera.left = -145;
  sun.shadow.camera.right = 125;
  sun.shadow.camera.top = 105;
  sun.shadow.camera.bottom = -105;
  sun.shadow.radius = 2.4;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  rootGroup.add(sun);
  rootGroup.add(sun.target);

  const skyFill = new THREE.DirectionalLight(0xc8ddf6, 0.65);
  skyFill.position.set(24, 14, -15);
  rootGroup.add(skyFill);

  // Subtle warm soffit accent glow under front portico
  const entryGlow = new THREE.PointLight(0xffd28e, 2.0, 7.0, 1.7);
  entryGlow.position.set(1.65, floorY + 2.9, 4.0);
  rootGroup.add(entryGlow);

  const updateEnvironment = (atmo: AtmosphereSnapshot, elapsedTime: number, dt: number) => {
    sun.position.copy(atmo.sunDir).multiplyScalar(115).add(sun.target.position);
    sun.color.copy(atmo.sunColor);
    sun.intensity = atmo.sunIntensity;

    hemi.color.copy(atmo.hemiSkyColor);
    hemi.groundColor.copy(atmo.hemiGroundColor);
    hemi.intensity = atmo.hemiIntensity;

    skyFill.color.copy(atmo.fillColor);
    skyFill.intensity = atmo.fillIntensity;

    entryGlow.intensity = 0.35 + atmo.nightLampFactor * 3.8;
    mats.warmGlow.emissiveIntensity = 0.25 + atmo.nightLampFactor * 2.5;
    mats.windowBacking.emissive.setHex(0xffc97a);
    mats.windowBacking.emissiveIntensity = atmo.nightLampFactor * 0.65;

    // Subtle rain-wet architectural roof/stone sheen & seasonal villa lawn tint
    mats.roofMetal.roughness = THREE.MathUtils.lerp(0.42, 0.16, atmo.wetness);
    mats.pavingStone.roughness = THREE.MathUtils.lerp(0.86, 0.34, atmo.wetness);
    if (atmo.season === 'spring') {
      mats.turf.color.set('#FFFFFF');
    } else if (atmo.season === 'summer') {
      mats.turf.color.set('#EBF6E4');
    } else if (atmo.season === 'autumn') {
      mats.turf.color.set('#D8BD7C');
    } else {
      mats.turf.color.set('#C6D0D6');
    }

    islandNature.updateEnvironment(atmo, elapsedTime, dt);
    farmEstate.updateEnvironment(atmo.season, atmo.nightLampFactor, atmo.snowAccumulation);
  };

  const dispose = () => {
    farmEstate.dispose();
    islandNature.dispose();
    const geos = new Set<THREE.BufferGeometry>();
    const matSet = new Set<THREE.Material>();

    const allTex: Array<THREE.Texture | undefined> = [
      textures.stucco.map,
      textures.stucco.bumpMap,
      textures.travertine.map,
      textures.travertine.bumpMap,
      textures.travertine.roughnessMap,
      textures.cedarCladding.map,
      textures.cedarCladding.bumpMap,
      textures.cedarCladding.roughnessMap,
      textures.soffitWood.map,
      textures.soffitWood.bumpMap,
      textures.roofMetal.map,
      textures.roofMetal.bumpMap,
      textures.roofMetal.roughnessMap,
      textures.pavingStone.map,
      textures.pavingStone.bumpMap,
      textures.pavingStone.roughnessMap,
      textures.turf.map,
      textures.turf.bumpMap,
      textures.gravel.map,
      textures.gravel.bumpMap,
      textures.curtainBacking,
      textures.contactShadow,
    ];
    allTex.forEach((t) => t?.dispose());

    rootGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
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

  const groundHeightAt = (x: number, z: number): { y: number; walkable: boolean } => {
    if (x >= -7.75 && x <= 7.75 && z >= -4.6 && z <= 3.75) {
      return { y: floorY, walkable: false };
    }
    if (x >= -7.6 && x <= 7.7 && z > 3.75 && z <= 5.45) {
      return { y: 0.28, walkable: true };
    }
    if (x >= 0.0 && x <= 3.3 && z > 5.45 && z <= 6.38) {
      const stepT = THREE.MathUtils.clamp((6.38 - z) / (6.38 - 5.45), 0, 1);
      return { y: 0.08 + stepT * 0.18, walkable: true };
    }
    if (x >= 0.45 && x <= 2.85 && z > 6.38 && z <= 7.45) {
      return { y: 0.025, walkable: true };
    }
    return islandNature.sampleGroundAt(x, z);
  };

  return {
    rootGroup,
    houseHitTargets: [mainGroup, eastGroup, westGroup, portico, veranda],
    boatHitTargets: islandNature.boatHitTargets,
    museumHitTargets: islandNature.museumHitTargets,
    groundHitTargets: [islandNature.terrainMesh, podiumGroup],
    groundHeightAt,
    updateEnvironment,
    dispose,
  };
}
