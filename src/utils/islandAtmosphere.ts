import * as THREE from 'three';

export type IslandSeason = 'spring' | 'summer' | 'autumn' | 'winter';
export type IslandTimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';
export type IslandWeather = 'clear' | 'cloudy' | 'rain' | 'snow';

export interface AtmosphereSnapshot {
  timeProgress: number; // 0..1 (0=midnight, 0.25=dawn, 0.5=noon, 0.75=dusk)
  season: IslandSeason;
  weather: IslandWeather;
  seasonWeights: THREE.Vector4; // x=spring, y=summer, z=autumn, w=winter
  skyZenith: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  groundBounce: THREE.Color;
  fogColor: THREE.Color;
  fogNear: number;
  fogFar: number;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  fillColor: THREE.Color;
  fillIntensity: number;
  deepWaterColor: THREE.Color;
  nightLampFactor: number;
  exposure: number;
  starIntensity: number;
  cloudCover: number;
  windStrength: number;
  rainIntensity: number;
  snowIntensity: number;
  snowAccumulation: number;
  wetness: number;
}

export function getDefaultSeasonFromDate(date = new Date()): IslandSeason {
  const m = date.getMonth() + 1;
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}

export function getDefaultTimeOfDayFromDate(date = new Date()): IslandTimeOfDay {
  const h = date.getHours();
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 17) return 'day';
  if (h >= 17 && h < 20) return 'dusk';
  return 'night';
}

export function getTimeProgressForPhase(phase: IslandTimeOfDay): number {
  switch (phase) {
    case 'dawn':
      return 0.27;
    case 'day':
      return 0.52;
    case 'dusk':
      return 0.74;
    case 'night':
      return 0.94;
  }
}

export function getPhaseFromProgress(progress: number): IslandTimeOfDay {
  const p = ((progress % 1) + 1) % 1;
  if (p >= 0.20 && p < 0.34) return 'dawn';
  if (p >= 0.34 && p < 0.68) return 'day';
  if (p >= 0.68 && p < 0.82) return 'dusk';
  return 'night';
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

interface TimeStop {
  p: number;
  zenith: THREE.Color;
  mid: THREE.Color;
  horizon: THREE.Color;
  ground: THREE.Color;
  sun: THREE.Color;
  sunInt: number;
  hemiSky: THREE.Color;
  hemiGnd: THREE.Color;
  hemiInt: number;
  fill: THREE.Color;
  fillInt: number;
  water: THREE.Color;
  exposure: number;
  star: number;
  lamp: number;
}

const TIME_STOPS: TimeStop[] = [
  {
    p: 0.0, // Midnight
    zenith: new THREE.Color('#091326'),
    mid: new THREE.Color('#132440'),
    horizon: new THREE.Color('#233858'),
    ground: new THREE.Color('#121821'),
    sun: new THREE.Color('#9BB8EA'),
    sunInt: 0.68,
    hemiSky: new THREE.Color('#395682'),
    hemiGnd: new THREE.Color('#1B222C'),
    hemiInt: 0.48,
    fill: new THREE.Color('#476796'),
    fillInt: 0.26,
    water: new THREE.Color('#0F283B'),
    exposure: 0.78,
    star: 1.0,
    lamp: 1.0,
  },
  {
    p: 0.21, // Pre-dawn blue hour
    zenith: new THREE.Color('#1F335E'),
    mid: new THREE.Color('#495E8B'),
    horizon: new THREE.Color('#B5797E'),
    ground: new THREE.Color('#2E303B'),
    sun: new THREE.Color('#FFB182'),
    sunInt: 0.85,
    hemiSky: new THREE.Color('#6C7FA8'),
    hemiGnd: new THREE.Color('#3F3D42'),
    hemiInt: 0.56,
    fill: new THREE.Color('#758CB8'),
    fillInt: 0.34,
    water: new THREE.Color('#1B3F52'),
    exposure: 0.88,
    star: 0.45,
    lamp: 0.82,
  },
  {
    p: 0.27, // Dawn sunrise
    zenith: new THREE.Color('#4A79B0'),
    mid: new THREE.Color('#8BAED4'),
    horizon: new THREE.Color('#F6BD94'),
    ground: new THREE.Color('#6F665B'),
    sun: new THREE.Color('#FFBE8A'),
    sunInt: 1.85,
    hemiSky: new THREE.Color('#BBD3EE'),
    hemiGnd: new THREE.Color('#7B6D5D'),
    hemiInt: 0.78,
    fill: new THREE.Color('#A7C3E4'),
    fillInt: 0.48,
    water: new THREE.Color('#24626D'),
    exposure: 1.02,
    star: 0.0,
    lamp: 0.25,
  },
  {
    p: 0.38, // Morning
    zenith: new THREE.Color('#4B81BE'),
    mid: new THREE.Color('#7BAAD8'),
    horizon: new THREE.Color('#DCE7EE'),
    ground: new THREE.Color('#868173'),
    sun: new THREE.Color('#FFF0D8'),
    sunInt: 2.38,
    hemiSky: new THREE.Color('#CFE4FA'),
    hemiGnd: new THREE.Color('#8B806E'),
    hemiInt: 0.88,
    fill: new THREE.Color('#C4DCF5'),
    fillInt: 0.62,
    water: new THREE.Color('#25727D'),
    exposure: 1.08,
    star: 0.0,
    lamp: 0.0,
  },
  {
    p: 0.52, // Crisp Bright Day
    zenith: new THREE.Color('#487EC0'),
    mid: new THREE.Color('#7AA8D8'),
    horizon: new THREE.Color('#E8EAE5'),
    ground: new THREE.Color('#8D8779'),
    sun: new THREE.Color('#FFF2DA'),
    sunInt: 2.52,
    hemiSky: new THREE.Color('#D4E8FC'),
    hemiGnd: new THREE.Color('#8F8371'),
    hemiInt: 0.92,
    fill: new THREE.Color('#C8DDF6'),
    fillInt: 0.65,
    water: new THREE.Color('#26767F'),
    exposure: 1.08,
    star: 0.0,
    lamp: 0.0,
  },
  {
    p: 0.67, // Late golden afternoon
    zenith: new THREE.Color('#456FA8'),
    mid: new THREE.Color('#7D9DC4'),
    horizon: new THREE.Color('#F2D0A4'),
    ground: new THREE.Color('#7D715E'),
    sun: new THREE.Color('#FFD9A0'),
    sunInt: 2.18,
    hemiSky: new THREE.Color('#C8D9EF'),
    hemiGnd: new THREE.Color('#86745D'),
    hemiInt: 0.82,
    fill: new THREE.Color('#9EBBE0'),
    fillInt: 0.52,
    water: new THREE.Color('#22636D'),
    exposure: 1.04,
    star: 0.0,
    lamp: 0.15,
  },
  {
    p: 0.74, // Dusk sunset
    zenith: new THREE.Color('#2D3C6B'),
    mid: new THREE.Color('#7C587A'),
    horizon: new THREE.Color('#F58F56'),
    ground: new THREE.Color('#534443'),
    sun: new THREE.Color('#FF8E4B'),
    sunInt: 1.72,
    hemiSky: new THREE.Color('#BA8BA0'),
    hemiGnd: new THREE.Color('#5B4A42'),
    hemiInt: 0.68,
    fill: new THREE.Color('#877CB0'),
    fillInt: 0.42,
    water: new THREE.Color('#1E4658'),
    exposure: 0.96,
    star: 0.25,
    lamp: 0.85,
  },
  {
    p: 0.82, // Twilight
    zenith: new THREE.Color('#131E3E'),
    mid: new THREE.Color('#2B3A63'),
    horizon: new THREE.Color('#68526B'),
    ground: new THREE.Color('#21242E'),
    sun: new THREE.Color('#9AB2E2'),
    sunInt: 0.78,
    hemiSky: new THREE.Color('#495E8A'),
    hemiGnd: new THREE.Color('#262834'),
    hemiInt: 0.52,
    fill: new THREE.Color('#546B9A'),
    fillInt: 0.30,
    water: new THREE.Color('#132D42'),
    exposure: 0.82,
    star: 0.85,
    lamp: 1.0,
  },
  {
    p: 1.0, // Midnight wrap
    zenith: new THREE.Color('#091326'),
    mid: new THREE.Color('#132440'),
    horizon: new THREE.Color('#233858'),
    ground: new THREE.Color('#121821'),
    sun: new THREE.Color('#9BB8EA'),
    sunInt: 0.68,
    hemiSky: new THREE.Color('#395682'),
    hemiGnd: new THREE.Color('#1B222C'),
    hemiInt: 0.48,
    fill: new THREE.Color('#476796'),
    fillInt: 0.26,
    water: new THREE.Color('#0F283B'),
    exposure: 0.78,
    star: 1.0,
    lamp: 1.0,
  },
];

const _tmpColor = new THREE.Color();

export function createAtmosphereSnapshot(): AtmosphereSnapshot {
  return {
    timeProgress: 0.52,
    season: 'spring',
    weather: 'clear',
    seasonWeights: new THREE.Vector4(1, 0, 0, 0),
    skyZenith: new THREE.Color(),
    skyMid: new THREE.Color(),
    skyHorizon: new THREE.Color(),
    groundBounce: new THREE.Color(),
    fogColor: new THREE.Color(),
    fogNear: 290,
    fogFar: 620,
    sunDir: new THREE.Vector3(-0.4, 0.7, 0.6).normalize(),
    sunColor: new THREE.Color(),
    sunIntensity: 2.4,
    hemiSkyColor: new THREE.Color(),
    hemiGroundColor: new THREE.Color(),
    hemiIntensity: 0.9,
    fillColor: new THREE.Color(),
    fillIntensity: 0.65,
    deepWaterColor: new THREE.Color('#26767F'),
    nightLampFactor: 0,
    exposure: 1.08,
    starIntensity: 0,
    cloudCover: 0.25,
    windStrength: 0.35,
    rainIntensity: 0,
    snowIntensity: 0,
    snowAccumulation: 0,
    wetness: 0,
  };
}

export function computeAtmosphereSnapshot(
  out: AtmosphereSnapshot,
  timeProgress: number,
  season: IslandSeason,
  weather: IslandWeather
): AtmosphereSnapshot {
  const p = ((timeProgress % 1) + 1) % 1;
  out.timeProgress = p;
  out.season = season;
  out.weather = weather;

  out.seasonWeights.set(
    season === 'spring' ? 1 : 0,
    season === 'summer' ? 1 : 0,
    season === 'autumn' ? 1 : 0,
    season === 'winter' ? 1 : 0
  );

  // Locate surrounding stops
  let s0 = TIME_STOPS[0];
  let s1 = TIME_STOPS[TIME_STOPS.length - 1];
  for (let i = 0; i < TIME_STOPS.length - 1; i++) {
    if (p >= TIME_STOPS[i].p && p <= TIME_STOPS[i + 1].p) {
      s0 = TIME_STOPS[i];
      s1 = TIME_STOPS[i + 1];
      break;
    }
  }
  const span = Math.max(1e-4, s1.p - s0.p);
  const t = smoothstep(0, 1, (p - s0.p) / span);

  out.skyZenith.copy(s0.zenith).lerp(s1.zenith, t);
  out.skyMid.copy(s0.mid).lerp(s1.mid, t);
  out.skyHorizon.copy(s0.horizon).lerp(s1.horizon, t);
  out.groundBounce.copy(s0.ground).lerp(s1.ground, t);
  out.sunColor.copy(s0.sun).lerp(s1.sun, t);
  out.sunIntensity = THREE.MathUtils.lerp(s0.sunInt, s1.sunInt, t);
  out.hemiSkyColor.copy(s0.hemiSky).lerp(s1.hemiSky, t);
  out.hemiGroundColor.copy(s0.hemiGnd).lerp(s1.hemiGnd, t);
  out.hemiIntensity = THREE.MathUtils.lerp(s0.hemiInt, s1.hemiInt, t);
  out.fillColor.copy(s0.fill).lerp(s1.fill, t);
  out.fillIntensity = THREE.MathUtils.lerp(s0.fillInt, s1.fillInt, t);
  out.deepWaterColor.copy(s0.water).lerp(s1.water, t);
  out.exposure = THREE.MathUtils.lerp(s0.exposure, s1.exposure, t);
  out.starIntensity = THREE.MathUtils.lerp(s0.star, s1.star, t);
  out.nightLampFactor = THREE.MathUtils.lerp(s0.lamp, s1.lamp, t);

  // Solar / Lunar arc across East -> South-High -> West
  const isDaySun = p >= 0.22 && p <= 0.78;
  let arcX: number;
  let arcY: number;
  let arcZ: number;
  if (isDaySun) {
    const u = (p - 0.22) / (0.78 - 0.22); // 0=east sunrise, 0.5=midday, 1=west sunset
    const azim = THREE.MathUtils.lerp(-Math.PI * 0.46, Math.PI * 0.46, u);
    const elev = Math.sin(u * Math.PI) * 0.85 + 0.14;
    arcX = Math.sin(azim) * Math.cos(elev);
    arcY = Math.sin(elev);
    arcZ = Math.cos(azim) * Math.cos(elev) * 0.82 + 0.24;
  } else {
    // Lunar arc overhead during night
    const nightU = p > 0.78 ? (p - 0.78) / 0.44 : (p + 0.22) / 0.44;
    const azim = THREE.MathUtils.lerp(-0.85, 0.85, nightU);
    const elev = 0.52 + Math.sin(nightU * Math.PI) * 0.28;
    arcX = -Math.sin(azim) * Math.cos(elev);
    arcY = Math.sin(elev);
    arcZ = Math.cos(azim) * Math.cos(elev) * 0.65 + 0.3;
  }
  out.sunDir.set(arcX, arcY, arcZ).normalize();

  // Subtle seasonal atmospheric shift
  if (season === 'spring') {
    out.windStrength = 0.42;
    out.snowAccumulation = 0;
  } else if (season === 'summer') {
    out.windStrength = 0.34;
    out.sunIntensity *= 1.06;
    out.snowAccumulation = 0;
  } else if (season === 'autumn') {
    out.windStrength = 0.56;
    _tmpColor.set('#FFE0B8');
    out.skyHorizon.lerp(_tmpColor, 0.12);
    out.snowAccumulation = 0;
  } else {
    // Winter: cooler air & crisp snow accumulation
    out.windStrength = 0.52;
    _tmpColor.set('#CFE0EE');
    out.skyHorizon.lerp(_tmpColor, 0.22);
    out.hemiSkyColor.lerp(_tmpColor, 0.2);
    out.snowAccumulation = weather === 'snow' ? 1.0 : 0.72;
  }

  // Weather atmospheric override
  out.rainIntensity = weather === 'rain' ? 1.0 : 0.0;
  out.snowIntensity = weather === 'snow' ? 1.0 : 0.0;
  out.wetness = weather === 'rain' ? 1.0 : 0.0;

  if (weather === 'clear') {
    out.cloudCover = 0.24;
    out.fogNear = 285;
    out.fogFar = 610;
  } else if (weather === 'cloudy') {
    out.cloudCover = 0.76;
    _tmpColor.set('#96A3B0');
    out.skyZenith.lerp(_tmpColor, 0.42);
    out.skyMid.lerp(_tmpColor, 0.44);
    out.skyHorizon.lerp(_tmpColor, 0.46);
    out.sunIntensity *= 0.56;
    out.hemiIntensity *= 0.92;
    out.starIntensity *= 0.25;
    out.fogNear = 210;
    out.fogFar = 480;
  } else if (weather === 'rain') {
    out.cloudCover = 0.94;
    out.windStrength += 0.42;
    _tmpColor.set(out.nightLampFactor > 0.5 ? '#263242' : '#637485');
    out.skyZenith.lerp(_tmpColor, 0.65);
    out.skyMid.lerp(_tmpColor, 0.64);
    _tmpColor.set(out.nightLampFactor > 0.5 ? '#354558' : '#8595A4');
    out.skyHorizon.lerp(_tmpColor, 0.65);
    out.sunIntensity *= 0.34;
    out.hemiIntensity *= 0.85;
    out.starIntensity = 0;
    out.fogNear = 155;
    out.fogFar = 385;
  } else {
    // Snow
    out.cloudCover = 0.88;
    out.snowAccumulation = Math.max(out.snowAccumulation, 0.92);
    _tmpColor.set(out.nightLampFactor > 0.5 ? '#334057' : '#B9C4CF');
    out.skyZenith.lerp(_tmpColor, 0.6);
    out.skyMid.lerp(_tmpColor, 0.58);
    _tmpColor.set(out.nightLampFactor > 0.5 ? '#46566E' : '#DCE3EA');
    out.skyHorizon.lerp(_tmpColor, 0.62);
    out.sunIntensity *= 0.52;
    out.hemiIntensity *= 1.05;
    out.starIntensity = 0;
    out.fogNear = 165;
    out.fogFar = 405;
  }

  out.fogColor.copy(out.skyHorizon).lerp(out.skyMid, 0.22);
  return out;
}

export class DynamicSkyController {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  public texture: THREE.CanvasTexture;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private lastKey = '';

  constructor(renderer: THREE.WebGLRenderer) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d')!;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.mapping = THREE.EquirectangularReflectionMapping;
    this.texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
  }

  public update(atmo: AtmosphereSnapshot, scene: THREE.Scene, force = false): boolean {
    const quantizedP = Math.round(atmo.timeProgress * 48);
    const key = `${quantizedP}|${atmo.season}|${atmo.weather}`;
    if (!force && key === this.lastKey) return false;
    this.lastKey = key;

    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, `#${atmo.skyZenith.getHexString()}`);
    grad.addColorStop(0.28, `#${atmo.skyMid.getHexString()}`);
    grad.addColorStop(0.495, `#${atmo.skyHorizon.getHexString()}`);
    grad.addColorStop(0.515, `#${atmo.groundBounce.getHexString()}`);
    grad.addColorStop(1.0, `#${atmo.groundBounce.clone().multiplyScalar(0.55).getHexString()}`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Stars at night / twilight
    if (atmo.starIntensity > 0.04) {
      ctx.fillStyle = `rgba(235, 244, 255, ${(atmo.starIntensity * 0.85).toFixed(2)})`;
      for (let i = 0; i < 95; i++) {
        const sx = ((i * 73 + 19) % 509) + 1;
        const sy = ((i * 37 + 7) % 108) + 4;
        const sr = i % 5 === 0 ? 1.3 : 0.75;
        ctx.fillRect(sx, sy, sr, sr);
      }
    }

    // Soft clouds scaled by weather cloud cover
    const cloudCount = Math.round(8 + atmo.cloudCover * 20);
    const cloudAlpha = 0.14 + atmo.cloudCover * 0.24;
    const cloudCol = atmo.skyHorizon.clone().lerp(new THREE.Color('#FFFFFF'), atmo.nightLampFactor > 0.5 ? 0.15 : 0.65);
    for (let i = 0; i < cloudCount; i++) {
      const cx = (i * 97 + 25) % w;
      const cy = 44 + (i % 6) * 14;
      const rx = 46 + (i % 4) * 26;
      const ry = 8 + (i % 3) * 5;
      const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
      cg.addColorStop(0, `rgba(${Math.round(cloudCol.r * 255)}, ${Math.round(cloudCol.g * 255)}, ${Math.round(cloudCol.b * 255)}, ${cloudAlpha.toFixed(2)})`);
      cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Sun / Moon glow aligned roughly with sunDir
    const phi = Math.atan2(atmo.sunDir.x, atmo.sunDir.z);
    const u = ((phi / (Math.PI * 2)) + 0.75) % 1;
    const v = 0.5 - Math.asin(Math.max(-0.98, Math.min(0.98, atmo.sunDir.y))) / Math.PI;
    const dx = u * w;
    const dy = v * h;
    const discAlpha = (1 - atmo.cloudCover * 0.72) * 0.92;
    if (discAlpha > 0.08) {
      const rGlow = atmo.nightLampFactor > 0.6 ? 34 : 62;
      const sunGrad = ctx.createRadialGradient(dx, dy, 2, dx, dy, rGlow);
      const sc = atmo.sunColor;
      sunGrad.addColorStop(0, `rgba(${Math.round(sc.r * 255)}, ${Math.round(sc.g * 255)}, ${Math.round(sc.b * 255)}, ${discAlpha.toFixed(2)})`);
      sunGrad.addColorStop(0.25, `rgba(${Math.round(sc.r * 255)}, ${Math.round(sc.g * 255)}, ${Math.round(sc.b * 255)}, ${(discAlpha * 0.45).toFixed(2)})`);
      sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(dx - rGlow, dy - rGlow, rGlow * 2, rGlow * 2);
    }

    this.texture.needsUpdate = true;

    const nextRT = this.pmrem.fromEquirectangular(this.texture);
    const prevRT = this.envRT;
    this.envRT = nextRT;
    scene.environment = nextRT.texture;
    scene.background = this.texture;
    if (prevRT) prevRT.dispose();

    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(atmo.fogColor);
      scene.fog.near = atmo.fogNear;
      scene.fog.far = atmo.fogFar;
    }

    return true;
  }

  public dispose() {
    this.envRT?.dispose();
    this.envRT = null;
    this.pmrem.dispose();
    this.texture.dispose();
  }
}
