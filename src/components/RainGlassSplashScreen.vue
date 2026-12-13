<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import * as THREE from 'three';
import mistPhotoUrl from '../assets/mist/mist.webp';
import { DEFAULT_MIST_SPLASH_SETTINGS, useAppStore } from '../composables/useAppStore';

const emit = defineEmits<{
  (e: 'complete'): void;
}>();

const store = useAppStore();
const splash = computed(() => store.mistSplashSettings.value);

function isSafeImageSrc(raw: string): boolean {
  const url = raw.trim();
  if (!url) return false;
  return (
    /^https?:\/\//i.test(url) ||
    /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[a-z0-9+/=\s]+$/i.test(url) ||
    /^blob:/i.test(url)
  );
}

const customWallpaperUrl = computed(() => {
  const raw = splash.value.wallpaperUrl.trim();
  return isSafeImageSrc(raw) ? raw : '';
});

const hasCustomWallpaper = computed(() => Boolean(customWallpaperUrl.value));
const showSplashText = computed(() => splash.value.showText);
const introEnText = computed(() => splash.value.introEn);
const introCnText = computed(() => splash.value.introCn);
const enterButtonText = computed(() => splash.value.enterText.trim() || 'ENTER');

const rootRef = ref<HTMLElement | null>(null);
const screenRef = ref<HTMLElement | null>(null);
const mountRef = ref<HTMLDivElement | null>(null);
const photoRef = ref<HTMLImageElement | null>(null);
const enterRef = ref<HTMLButtonElement | null>(null);
const accessRef = ref<HTMLSpanElement | null>(null);

const isRevealed = ref(false);
const isLeaving = ref(false);
const activePhotoSrc = ref<string>(customWallpaperUrl.value || mistPhotoUrl);

let cleanupRuntime: (() => void) | null = null;
let leaveTimer: number | null = null;

function handleEnter() {
  if (isLeaving.value) return;
  isLeaving.value = true;
  window.dispatchEvent(new CustomEvent('mist:enter'));
  leaveTimer = window.setTimeout(() => {
    emit('complete');
  }, 420);
}

function detectSoftwareRenderer(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  if (!gl) return true;
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
}

function afterDraw(gl: WebGL2RenderingContext | null, cb: () => void) {
  if (!gl) {
    setTimeout(cb, 80);
    return;
  }
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) {
    setTimeout(cb, 80);
    return;
  }
  gl.flush();
  const poll = () => {
    const status = gl.clientWaitSync(sync, 0, 0);
    if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
      gl.deleteSync(sync);
      setTimeout(cb, 80);
    } else if (status === gl.WAIT_FAILED) {
      gl.deleteSync(sync);
      setTimeout(cb, 80);
    } else {
      setTimeout(poll, 16);
    }
  };
  setTimeout(poll, 16);
}

interface CutPlane {
  nx: number;
  ny: number;
  limit: number;
}

/**
 * Organic, irregular cut raindrop height+alpha sprite.
 * RGB = smooth dome thickness (0..255), A = irregular faceted silhouette alpha.
 */
function createCutDropSprite(variant: number, size = 76): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size * 0.5;
  const maxR = half - 4;

  // Deterministic per-variant irregularity so every droplet feels distinct and un-regimented
  const seed = (variant + 1) * 1.917;
  const p1 = Math.sin(seed * 2.3) * 3.14;
  const p2 = Math.cos(seed * 3.7) * 3.14;
  const p3 = Math.sin(seed * 5.1) * 3.14;
  const shiftX = Math.sin(seed * 1.7) * 0.11;
  const shiftY = Math.cos(seed * 2.9) * 0.11;

  // Irregular asymmetric chord cuts at varied angles & offsets
  const cutCount = 2 + (variant % 3);
  const cuts: CutPlane[] = [];
  for (let k = 0; k < cutCount; k++) {
    const a = seed * 1.37 + k * (2.15 + (variant % 4) * 0.35);
    cuts.push({
      nx: Math.cos(a),
      ny: Math.sin(a),
      limit: 0.6 + ((variant * 7 + k * 13) % 10) * 0.025,
    });
  }

  for (let py = 0; py < size; py++) {
    const uy = (py + 0.5 - half) / maxR - shiftY;
    for (let px = 0; px < size; px++) {
      const ux = (px + 0.5 - half) / maxR - shiftX;
      const idx = (py * size + px) * 4;

      // Asymmetric organic deformation + non-uniform lobe pinch
      const angle = Math.atan2(uy, ux);
      const lobeWarp =
        1.0 +
        0.13 * Math.sin(angle * 2.0 + p1) +
        0.095 * Math.cos(angle * 3.0 - p2) +
        0.055 * Math.sin(angle * 5.0 + p3);
      const sx = ux * (1.0 - Math.max(0, -uy) * 0.14);
      let d = Math.hypot(sx, uy) / lobeWarp;

      for (let k = 0; k < cuts.length; k++) {
        const p = cuts[k];
        const proj = (sx * p.nx + uy * p.ny) / p.limit;
        if (proj > d) {
          d = proj;
        }
      }

      if (d >= 1.0) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
        continue;
      }

      const alpha = Math.max(0, Math.min(1, (1.0 - d) / 0.06));
      const z = Math.pow(Math.max(0.001, 1.0 - d * d), 0.58);
      const hByte = Math.round(z * 255);

      data[idx] = hByte;
      data[idx + 1] = hByte;
      data[idx + 2] = hByte;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return c;
}

interface ActiveDrop {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  r: number;
  vx: number;
  vy: number;
  momentum: number;
  angle: number;
  scaleX: number;
  stretchY: number;
  flipX: number;
  variant: number;
  trailDist: number;
  nextTrailGap: number;
  stickiness: number;
  pauseTimer: number;
  life: number;
  alive: boolean;
}

interface TrailDrop {
  x: number;
  y: number;
  r: number;
  angle: number;
  scaleX: number;
  stretchY: number;
  flipX: number;
  variant: number;
  life: number;
  maxLife: number;
}

interface RippleSlot {
  x: number;
  y: number;
  age: number;
  power: number;
  active: boolean;
}

onMounted(() => {
  const root = rootRef.value;
  const screen = screenRef.value;
  const mount = mountRef.value;
  const photo = photoRef.value;
  const enter = enterRef.value;
  const access = accessRef.value;
  if (!root || !screen || !mount || !photo || !enter) return;

  const isCustom = hasCustomWallpaper.value;
  const currentCustomUrl = customWallpaperUrl.value;
  const isRemoteHttp = isCustom && /^https?:\/\//i.test(currentCustomUrl);

  const viewport = screen.getBoundingClientRect();
  const vw = Math.max(1, viewport.width);
  const vh = Math.max(1, viewport.height);
  const W = 390;
  const H = Math.max(120, Math.round((W * vh) / vw));

  const isSoftwareGl = detectSoftwareRenderer();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const S = isSoftwareGl ? 1 : Math.min(2, window.devicePixelRatio || 2);

  const makeCanvas = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  // --- 1. Backdrop canvas (wallpaper or default mist photo) ---
  const bgCanvas = makeCanvas(W * S, H * S);
  const bgCtx = bgCanvas.getContext('2d')!;
  let useOverlayMode = false;

  const drawFallbackAtmosphere = () => {
    const g = bgCtx.createLinearGradient(0, 0, W * S * 0.6, H * S);
    g.addColorStop(0, '#7893B0');
    g.addColorStop(0.55, '#5A7696');
    g.addColorStop(1, '#364F6C');
    bgCtx.fillStyle = g;
    bgCtx.fillRect(0, 0, bgCanvas.width, bgCanvas.height);
  };

  function prepareBackdrop(src: HTMLImageElement | ImageBitmap | null) {
    if (useOverlayMode) {
      bgCanvas.width = 2;
      bgCanvas.height = 2;
      return;
    }
    if (!src) {
      drawFallbackAtmosphere();
      return;
    }
    const pw = src instanceof HTMLImageElement ? src.naturalWidth || src.width : src.width;
    const ph = src instanceof HTMLImageElement ? src.naturalHeight || src.height : src.height;
    if (!pw || !ph) {
      drawFallbackAtmosphere();
      return;
    }

    const targetAspect = bgCanvas.width / bgCanvas.height;
    const srcAspect = pw / ph;
    let sx = 0;
    let sy = 0;
    let sw = pw;
    let sh = ph;
    if (srcAspect > targetAspect) {
      sw = ph * targetAspect;
      sx = (pw - sw) * 0.5;
    } else {
      sh = pw / targetAspect;
      sy = (ph - sh) * 0.5;
    }
    bgCtx.drawImage(src, sx, sy, sw, sh, 0, 0, bgCanvas.width, bgCanvas.height);

    const edge = bgCtx.createRadialGradient(
      bgCanvas.width * 0.5,
      bgCanvas.height * 0.45,
      bgCanvas.width * 0.14,
      bgCanvas.width * 0.5,
      bgCanvas.height * 0.5,
      bgCanvas.height * 0.66
    );
    edge.addColorStop(0, 'rgba(8,22,42,0)');
    edge.addColorStop(1, isCustom ? 'rgba(10,20,34,0.16)' : 'rgba(8,28,62,0.22)');
    bgCtx.fillStyle = edge;
    bgCtx.fillRect(0, 0, bgCanvas.width, bgCanvas.height);
  }

  // --- 2. Text overlay canvas ---
  const textCanvas = makeCanvas(W * S, H * S);
  const tctx = textCanvas.getContext('2d')!;
  tctx.scale(S, S);

  function wrapText(text: string, width: number): string[] {
    const result: string[] = [];
    for (const paragraph of text.split('\n')) {
      const paragraphStart = result.length;
      let line = '';
      const tokens =
        paragraph.match(/[A-Za-z0-9][A-Za-z0-9'’.,!?;:-]*\s*|\s+|[\s\S]/g) || [];
      for (const token of tokens) {
        if (line && tctx.measureText(line + token).width > width) {
          result.push(line.trimEnd());
          line = '';
        }
        line += token;
      }
      if (line) result.push(line.trimEnd());
      if (!/[A-Za-z]/.test(paragraph) && result.length - paragraphStart > 1) {
        const lastIdx = result.length - 1;
        if (result[lastIdx].length < 4) {
          const joined = result[lastIdx - 1] + result[lastIdx];
          const cut = Math.ceil(joined.length / 2);
          result[lastIdx - 1] = joined.slice(0, cut);
          result[lastIdx] = joined.slice(cut);
        }
      }
    }
    return result;
  }

  function paintText() {
    if (!screen || !root || !enter) return;
    tctx.clearRect(0, 0, W, H);
    if (!splash.value.showText) {
      if (access) access.textContent = '';
      return;
    }
    tctx.fillStyle = '#ffffff';
    tctx.textBaseline = 'top';
    tctx.textAlign = 'left';
    tctx.font = '300 11px "Mist Serif",serif';
    tctx.shadowColor = isCustom ? 'rgba(15,24,38,0.48)' : 'rgba(13,48,87,0.32)';
    tctx.shadowBlur = isCustom ? 2.6 : 1.6;

    const stage = screen.getBoundingClientRect();
    const intro = root.querySelector('.alw-intro')?.getBoundingClientRect();
    const entry = enter.getBoundingClientRect();
    const ratio = W / Math.max(1, stage.width);
    const top = intro ? (intro.bottom - stage.top) * ratio + 30 : 96;
    const bottom = entry ? (entry.top - stage.top) * ratio - 20 : H - 80;

    const rawQuotes = splash.value.quotes;
    const activeQuotes = rawQuotes.map((q) => q.trim()).filter(Boolean);
    const centerTitle = splash.value.centerTitle.trim();

    const settings = [
      { x: 36, w: 238 },
      { x: 146, w: 212 },
      { x: 42, w: 265 },
      { x: 147, w: 210 },
      { x: 47, w: 286 },
      { x: 203, w: 152 },
      { x: 43, w: 264 },
    ];
    const blocks = activeQuotes.map((q, i) => {
      const slot = settings[i % settings.length];
      return { ...slot, lines: wrapText(q, slot.w) };
    });

    const lineHeight = 17.5;
    const logoHeight = centerTitle ? 39 : 0;
    const total = blocks.reduce((n, b) => n + b.lines.length * lineHeight, 0) + logoHeight;
    const gap = Math.max(3, (bottom - top - total) / Math.max(1, blocks.length));
    let y = top;
    const compact = blocks.length > 0 && bottom - top < total + 21;
    const titleInsertIndex = Math.min(2, Math.max(0, blocks.length - 1));

    const drawCenterTitle = (titleY: number) => {
      if (!centerTitle) return;
      tctx.textAlign = 'center';
      tctx.font = '400 35px "Mist Script","Mist Serif",cursive';
      tctx.fillText(centerTitle, W * 0.51, titleY);
      tctx.textAlign = 'left';
      tctx.font = '300 11px "Mist Serif",serif';
    };

    if (blocks.length === 0) {
      drawCenterTitle((top + bottom) * 0.45);
    } else if (compact) {
      const split = Math.max(1, (W - 62) / 2);
      const columns = [top, top];
      blocks.forEach((_b, i) => {
        const col = i % 2;
        const x = 24 + col * (split + 14);
        const ls = wrapText(activeQuotes[i], split - 5);
        ls.forEach((line, j) => tctx.fillText(line, x, columns[col] + j * 15));
        columns[col] += ls.length * 15 + 7;
      });
      if (centerTitle) {
        drawCenterTitle(Math.min(bottom - 36, Math.max(columns[0], columns[1]) + 4));
      }
    } else {
      blocks.forEach((b, i) => {
        b.lines.forEach((line, j) => tctx.fillText(line, b.x, y + j * lineHeight));
        y += b.lines.length * lineHeight + gap;
        if (centerTitle && i === titleInsertIndex) {
          drawCenterTitle(y);
          y += logoHeight + gap;
        }
      });
    }

    tctx.shadowBlur = 0;
    if (access) {
      access.textContent =
        activeQuotes.length > 0
          ? activeQuotes.join('\n\n')
          : centerTitle || DEFAULT_MIST_SPLASH_SETTINGS.centerTitle;
    }
  }

  // --- 3. Codrops RainEffect Physics + Irregular Cut Drop Sprites ---
  const dropSprites = Array.from({ length: 12 }, (_v, idx) => createCutDropSprite(idx, 76));

  const fineCanvas = makeCanvas(W, H);
  const fineCtx = fineCanvas.getContext('2d')!;

  const wipeCanvas = makeCanvas(W, H);
  const wipeCtx = wipeCanvas.getContext('2d')!;
  wipeCtx.fillStyle = '#000000';
  wipeCtx.fillRect(0, 0, W, H);

  const rainCanvas = makeCanvas(W, H);
  const rainCtx = rainCanvas.getContext('2d')!;

  function drawCutDrop(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    angle: number,
    scaleX: number,
    stretchY: number,
    flipX: number,
    variant: number
  ) {
    const sprite = dropSprites[variant % dropSprites.length];
    const w = r * 2.25 * scaleX;
    const h = r * 2.25 * stretchY;
    ctx.save();
    ctx.translate(x, y);
    if (angle !== 0) ctx.rotate(angle);
    if (flipX < 0) ctx.scale(-1, 1);
    ctx.drawImage(sprite, -w * 0.5, -h * 0.5, w, h);
    ctx.restore();
  }

  function seedCondensation(count: number) {
    for (let i = 0; i < count; i++) {
      const x = Math.random() * W;
      const y = Math.random() * H;
      const r = 0.85 + Math.pow(Math.random(), 1.9) * 2.2;
      const variant = (Math.random() * dropSprites.length) | 0;
      const angle = (Math.random() - 0.5) * Math.PI * 2;
      const scaleX = 0.78 + Math.random() * 0.44;
      const stretchY = 0.82 + Math.random() * 0.46;
      const flipX = Math.random() < 0.5 ? -1 : 1;
      drawCutDrop(fineCtx, x, y, r, angle, scaleX, stretchY, flipX, variant);
    }
  }

  seedCondensation(reduce ? 360 : 680);

  const activeDrops: ActiveDrop[] = [];
  const trailDrops: TrailDrop[] = [];
  const MAX_ACTIVE_DROPS = 68;
  const MAX_TRAIL_DROPS = 150;

  function spawnActiveDrop(initialBurst = false) {
    if (activeDrops.length >= MAX_ACTIVE_DROPS) return;
    const tier = Math.random();
    let r = 3.2;
    if (tier < 0.52) {
      r = 2.4 + Math.random() * 2.1;
    } else if (tier < 0.86) {
      r = 4.6 + Math.random() * 2.2;
    } else {
      r = 7.0 + Math.random() * 2.4;
    }

    const x = 12 + Math.random() * (W - 24);
    const y = initialBurst
      ? Math.random() * H * 0.9
      : Math.random() < 0.35
        ? Math.random() * H * 0.14
        : Math.random() * H * 0.78;

    const stickiness = 5.4 + Math.random() * 2.0;
    const isMoving = r > stickiness + 0.6;
    activeDrops.push({
      x,
      y,
      prevX: x,
      prevY: y,
      r,
      vx: (Math.random() - 0.5) * 0.08,
      vy: isMoving ? 0.18 + Math.random() * 0.25 : 0,
      momentum: r > stickiness ? 0.25 + Math.random() * 0.3 : 0,
      angle: isMoving ? (Math.random() - 0.5) * 0.4 : (Math.random() - 0.5) * Math.PI * 1.8,
      scaleX: 0.78 + Math.random() * 0.42,
      stretchY: 0.86 + Math.random() * 0.42,
      flipX: Math.random() < 0.5 ? -1 : 1,
      variant: (Math.random() * dropSprites.length) | 0,
      trailDist: 0,
      nextTrailGap: r * (2.4 + Math.random() * 2.8),
      stickiness,
      pauseTimer: initialBurst ? Math.random() * 1.4 : 0.2 + Math.random() * 0.9,
      life: 0,
      alive: true,
    });
  }

  for (let i = 0; i < (reduce ? 24 : 42); i++) {
    spawnActiveDrop(true);
  }

  // --- 4. Water Ripples Pool (pre-allocated Uniform Vector4[10]) ---
  const MAX_RIPPLES = 10;
  const ripples: RippleSlot[] = Array.from({ length: MAX_RIPPLES }, () => ({
    x: 0.5,
    y: 0.5,
    age: 10,
    power: 0,
    active: false,
  }));
  const rippleVecs = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0.5, 0.5, 10, 0));
  let nextRippleSlot = 0;

  function spawnRipple(nx: number, ny: number, power: number) {
    if (reduce) return;
    const slot = ripples[nextRippleSlot];
    nextRippleSlot = (nextRippleSlot + 1) % MAX_RIPPLES;
    slot.x = nx;
    slot.y = ny;
    slot.age = 0;
    slot.power = Math.min(1.25, Math.max(0.14, power));
    slot.active = true;
  }

  if (!reduce) {
    spawnRipple(0.5, 0.48, 0.72);
  }

  function wipeStreak(ax: number, ay: number, bx: number, by: number, radius: number, frostAlpha = 0.45) {
    // 1) Cleanly erase fine condensation droplets along sliding drop path
    fineCtx.save();
    fineCtx.globalCompositeOperation = 'destination-out';
    fineCtx.lineCap = 'round';
    fineCtx.lineJoin = 'round';
    fineCtx.strokeStyle = 'rgba(0,0,0,1)';
    fineCtx.lineWidth = Math.max(2.2, radius * 2.15);
    fineCtx.beginPath();
    fineCtx.moveTo(ax, ay);
    fineCtx.lineTo(bx, by);
    fineCtx.stroke();
    fineCtx.restore();

    // 2) Softly clear frosted blur along the swept path (non-harsh, lets cleared track feel misty at edges)
    wipeCtx.save();
    wipeCtx.globalCompositeOperation = 'lighter';
    wipeCtx.lineCap = 'round';
    wipeCtx.lineJoin = 'round';
    wipeCtx.strokeStyle = `rgba(255,255,255,${frostAlpha})`;
    wipeCtx.lineWidth = Math.max(2.4, radius * 1.75);
    wipeCtx.beginPath();
    wipeCtx.moveTo(ax, ay);
    wipeCtx.lineTo(bx, by);
    wipeCtx.stroke();
    wipeCtx.restore();
  }

  let spawnAccum = 0;
  let condensationAccum = 0;
  let frostFadeAccum = 0;
  let ambientRippleAccum = 0;

  function stepRainSimulation(dt: number, simTime: number) {
    if (reduce) {
      rainCtx.clearRect(0, 0, W, H);
      rainCtx.drawImage(fineCanvas, 0, 0);
      for (let i = 0; i < activeDrops.length; i++) {
        const d = activeDrops[i];
        drawCutDrop(rainCtx, d.x, d.y, d.r, d.angle, d.scaleX, d.stretchY, d.flipX, d.variant);
      }
      return;
    }

    // Slow, calm mist re-condensation over old paths
    frostFadeAccum += dt;
    if (frostFadeAccum >= 0.08) {
      frostFadeAccum = 0;
      wipeCtx.save();
      wipeCtx.globalCompositeOperation = 'source-over';
      wipeCtx.fillStyle = 'rgba(0,0,0,0.008)';
      wipeCtx.fillRect(0, 0, W, H);
      wipeCtx.restore();
    }

    condensationAccum += dt;
    if (condensationAccum >= 0.045) {
      condensationAccum = 0;
      seedCondensation(1);
    }

    spawnAccum += dt;
    if (spawnAccum >= 0.36 && activeDrops.length < 52) {
      spawnAccum = 0;
      if (Math.random() < 0.72) {
        spawnActiveDrop(false);
      }
    }

    // Subtle periodic ambient raindrop impact water ripple
    ambientRippleAccum += dt;
    if (ambientRippleAccum >= 1.55) {
      ambientRippleAccum = 0;
      spawnRipple(0.15 + Math.random() * 0.7, 0.18 + Math.random() * 0.65, 0.32 + Math.random() * 0.22);
    }

    const frameScale = dt * 60;

    // Update active drops with realistic stick-slip motion & calm downward speed
    for (let i = 0; i < activeDrops.length; i++) {
      const d = activeDrops[i];
      if (!d.alive) continue;
      d.life += dt;
      d.prevX = d.x;
      d.prevY = d.y;

      if (d.pauseTimer > 0) {
        d.pauseTimer -= dt;
        d.vy *= 0.85;
      } else if (d.r >= d.stickiness) {
        const excess = d.r - d.stickiness;
        // Reasonable, measured slide speed (~0.45..1.95 px per 60fps frame)
        const targetMaxVy = Math.min(2.05, 0.42 + excess * 0.26 + d.momentum * 0.55);
        d.vy += (0.014 + excess * 0.009) * frameScale;
        if (d.vy > targetMaxVy) {
          d.vy += (targetMaxVy - d.vy) * 0.12;
        }
        d.momentum = Math.max(0, d.momentum - dt * 0.45);

        // Occasional natural hesitation / surface-tension pause while sliding
        if (d.vy < 1.15 && Math.random() < 0.008 * frameScale) {
          d.pauseTimer = 0.25 + Math.random() * 0.75;
        }

        // Organic meander across glass micro-texture
        d.vx += Math.sin(simTime * 3.1 + d.y * 0.055 + i * 1.7) * 0.022 * frameScale;
        d.vx *= 0.9;
        const targetAngle = Math.max(-0.36, Math.min(0.36, -d.vx * 0.26));
        const targetStretch = 1.04 + Math.min(0.24, d.vy * 0.085);
        d.angle += (targetAngle - d.angle) * 0.12;
        d.stretchY += (targetStretch - d.stretchY) * 0.12;
      } else {
        // Clinging smaller droplets gradually accumulate mist until ready to move or merge
        d.vy *= 0.8;
        if (Math.random() < 0.006 * frameScale) {
          d.r += 0.18;
        }
      }

      d.x = Math.max(d.r, Math.min(W - d.r, d.x + d.vx * frameScale));
      d.y += d.vy * frameScale;

      const stepDist = Math.hypot(d.x - d.prevX, d.y - d.prevY);
      if (stepDist > 0.18) {
        // Wipe fine droplets + softly clear frost along trajectory
        wipeStreak(d.prevX, d.prevY, d.x, d.y, d.r * 0.95, 0.36);

        // Non-continuous trail: shed detached, spaced-out cut droplets rather than solid stream
        d.trailDist += stepDist;
        if (d.trailDist >= d.nextTrailGap) {
          d.trailDist = 0;
          d.nextTrailGap = d.r * (2.3 + Math.random() * 2.9);
          if (trailDrops.length < MAX_TRAIL_DROPS && d.r > 4.4) {
            trailDrops.push({
              x: d.prevX + (Math.random() - 0.5) * d.r * 0.52,
              y: d.prevY - d.r * 0.25,
              r: Math.max(1.25, d.r * (0.2 + Math.random() * 0.17)),
              angle: (Math.random() - 0.5) * Math.PI * 1.6,
              scaleX: 0.78 + Math.random() * 0.44,
              stretchY: 0.84 + Math.random() * 0.42,
              flipX: Math.random() < 0.5 ? -1 : 1,
              variant: (Math.random() * dropSprites.length) | 0,
              life: 0,
              maxLife: 2.2 + Math.random() * 2.2,
            });
          }
        }
      }

      if (d.y - d.r > H + 14) {
        d.alive = false;
      }
    }

    // Collision & Drop Merging (两颗雨珠接触后会合并)
    for (let i = 0; i < activeDrops.length; i++) {
      const a = activeDrops[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < activeDrops.length; j++) {
        const b = activeDrops[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const hitDist = (a.r + b.r) * 0.95;
        if (dx * dx + dy * dy < hitDist * hitDist) {
          const big = a.r >= b.r ? a : b;
          const small = a.r >= b.r ? b : a;
          const totalArea = big.r * big.r + small.r * small.r * 0.88;
          const nextR = Math.min(13.8, Math.sqrt(totalArea));
          const weight = (small.r * small.r) / Math.max(1, totalArea);

          big.x += (small.x - big.x) * weight;
          big.y += (small.y - big.y) * weight;
          big.vx += (small.x - big.x) * 0.04;
          big.r = nextR;
          big.pauseTimer = 0;
          big.vy = Math.min(2.15, Math.max(big.vy, small.vy) + 0.18 + small.r * 0.035);
          big.momentum = Math.min(1.2, big.momentum + 0.42);
          big.stickiness = Math.min(big.stickiness, 4.8);
          small.alive = false;

          wipeStreak(big.x, big.y - 1, big.x, big.y + 1, big.r * 1.02, 0.52);
          spawnRipple(big.x / W, 1.0 - big.y / H, Math.min(0.62, 0.16 + nextR * 0.028));
        }
      }
    }

    // Compact dead activeDrops
    let writeIdx = 0;
    for (let i = 0; i < activeDrops.length; i++) {
      if (activeDrops[i].alive) {
        activeDrops[writeIdx++] = activeDrops[i];
      }
    }
    activeDrops.length = writeIdx;

    // Update & gradually shrink detached non-continuous trail beads
    let trailWrite = 0;
    for (let i = 0; i < trailDrops.length; i++) {
      const td = trailDrops[i];
      td.life += dt;
      if (td.life < td.maxLife) {
        trailDrops[trailWrite++] = td;
      }
    }
    trailDrops.length = trailWrite;

    // Update water ripples (smooth 2.8s lifespan)
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const rp = ripples[i];
      if (rp.active) {
        rp.age += dt;
        if (rp.age > 2.8) {
          rp.active = false;
        }
      }
      rippleVecs[i].set(rp.x, rp.y, rp.age, rp.active ? rp.power : 0);
    }

    // Composite fine droplets + non-continuous trail beads + active cut drops
    rainCtx.clearRect(0, 0, W, H);
    rainCtx.drawImage(fineCanvas, 0, 0);

    for (let i = 0; i < trailDrops.length; i++) {
      const td = trailDrops[i];
      const shrink = 1.0 - (td.life / td.maxLife) * 0.72;
      drawCutDrop(
        rainCtx,
        td.x,
        td.y,
        td.r * shrink,
        td.angle,
        td.scaleX,
        td.stretchY,
        td.flipX,
        td.variant
      );
    }

    for (let i = 0; i < activeDrops.length; i++) {
      const d = activeDrops[i];
      drawCutDrop(rainCtx, d.x, d.y, d.r, d.angle, d.scaleX, d.stretchY, d.flipX, d.variant);
    }
  }

  // --- 5. Three.js Renderer, Camera, ShaderMaterial ---
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(vw, vh, false);
  renderer.domElement.className = 'rg-webgl-canvas';
  renderer.domElement.setAttribute('aria-label', '雨打毛玻璃与水波纹交互开屏');
  mount.appendChild(renderer.domElement);

  const gl2 = renderer.getContext() as WebGL2RenderingContext | null;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const bgTexture = new THREE.CanvasTexture(bgCanvas);
  bgTexture.colorSpace = THREE.SRGBColorSpace;
  bgTexture.minFilter = THREE.LinearFilter;
  bgTexture.magFilter = THREE.LinearFilter;
  bgTexture.anisotropy = maxAniso;

  const textTexture = new THREE.CanvasTexture(textCanvas);
  textTexture.colorSpace = THREE.SRGBColorSpace;
  textTexture.minFilter = THREE.LinearFilter;
  textTexture.magFilter = THREE.LinearFilter;

  const rainTexture = new THREE.CanvasTexture(rainCanvas);
  rainTexture.colorSpace = THREE.NoColorSpace;
  rainTexture.minFilter = THREE.LinearFilter;
  rainTexture.magFilter = THREE.LinearFilter;

  const wipeTexture = new THREE.CanvasTexture(wipeCanvas);
  wipeTexture.colorSpace = THREE.NoColorSpace;
  wipeTexture.minFilter = THREE.LinearFilter;
  wipeTexture.magFilter = THREE.LinearFilter;

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const scene = new THREE.Scene();
  const geometry = new THREE.PlaneGeometry(2, 2);

  const vertexShader = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  const fragmentShader = /* glsl */ `
    precision highp float;

    varying vec2 vUv;

    uniform sampler2D uBgMap;
    uniform sampler2D uRainMap;
    uniform sampler2D uWipeMap;
    uniform sampler2D uTextMap;

    uniform float uTime;
    uniform float uAspect;
    uniform vec2 uRainTexel;
    uniform float uHasText;
    uniform float uOverlayMode;
    uniform vec4 uRipples[10];

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float sampleDropHeight(vec2 uv) {
      vec4 s = texture2D(uRainMap, clamp(uv, 0.001, 0.999));
      return s.r * s.a;
    }

    // Smooth 12-tap frosted glass blur with subtle crystal micro-jitter
    vec3 sampleFrosted(sampler2D tex, vec2 uv, float blurRadius) {
      float angle = hash12(uv * 240.0) * 6.2831853;
      mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
      vec2 scale = vec2(blurRadius, blurRadius * uAspect);

      vec3 sum = texture2D(tex, clamp(uv, 0.002, 0.998)).rgb * 0.14;
      vec2 o1 = rot * vec2(0.38, 0.0) * scale;
      vec2 o2 = rot * vec2(-0.19, 0.33) * scale;
      vec2 o3 = rot * vec2(-0.19, -0.33) * scale;
      vec2 o4 = rot * vec2(0.82, 0.22) * scale;
      vec2 o5 = rot * vec2(-0.62, 0.65) * scale;
      vec2 o6 = rot * vec2(-0.20, -0.86) * scale;

      sum += texture2D(tex, clamp(uv + o1, 0.002, 0.998)).rgb * 0.09;
      sum += texture2D(tex, clamp(uv - o1, 0.002, 0.998)).rgb * 0.09;
      sum += texture2D(tex, clamp(uv + o2, 0.002, 0.998)).rgb * 0.09;
      sum += texture2D(tex, clamp(uv - o2, 0.002, 0.998)).rgb * 0.09;
      sum += texture2D(tex, clamp(uv + o3, 0.002, 0.998)).rgb * 0.09;
      sum += texture2D(tex, clamp(uv - o3, 0.002, 0.998)).rgb * 0.09;
      sum += texture2D(tex, clamp(uv + o4, 0.002, 0.998)).rgb * 0.06;
      sum += texture2D(tex, clamp(uv - o4, 0.002, 0.998)).rgb * 0.06;
      sum += texture2D(tex, clamp(uv + o5, 0.002, 0.998)).rgb * 0.06;
      sum += texture2D(tex, clamp(uv - o5, 0.002, 0.998)).rgb * 0.06;
      sum += texture2D(tex, clamp(uv + o6, 0.002, 0.998)).rgb * 0.04;
      sum += texture2D(tex, clamp(uv - o6, 0.002, 0.998)).rgb * 0.04;
      return sum;
    }

    void main() {
      // 1. Calm, well-paced concentric water ripples
      vec2 rippleSlope = vec2(0.0);
      float rippleLight = 0.0;

      for (int i = 0; i < 10; i++) {
        vec4 rp = uRipples[i];
        if (rp.w > 0.001 && rp.z < 2.8) {
          vec2 delta = vUv - rp.xy;
          delta.y /= max(0.2, uAspect);
          float dist = length(delta);
          float front = rp.z * 0.21;
          float band = abs(dist - front);
          float ringEnv = exp(-band * band * 170.0) * exp(-rp.z * 1.15) * rp.w;
          float wave = sin((dist - front) * 62.0);
          vec2 dir = delta / max(dist, 0.0001);
          rippleSlope += dir * wave * ringEnv * 0.024;
          rippleLight += max(0.0, wave) * ringEnv * 0.38;
        }
      }

      // 2. Raindrop height field & screen-space normal (accurate for any irregular/rotated/merged shape)
      vec2 rainUv = clamp(vUv + rippleSlope * 0.48, 0.001, 0.999);
      vec4 rainSample = texture2D(uRainMap, rainUv);
      float dropAlpha = smoothstep(0.10, 0.42, rainSample.a);
      float dropHeight = rainSample.r * rainSample.a;

      vec2 e1 = uRainTexel * 1.15;
      vec2 e2 = uRainTexel * 2.25;
      float gx =
        (sampleDropHeight(rainUv - vec2(e1.x, 0.0)) - sampleDropHeight(rainUv + vec2(e1.x, 0.0))) * 0.65 +
        (sampleDropHeight(rainUv - vec2(e2.x, 0.0)) - sampleDropHeight(rainUv + vec2(e2.x, 0.0))) * 0.35;
      float gy =
        (sampleDropHeight(rainUv - vec2(0.0, e1.y)) - sampleDropHeight(rainUv + vec2(0.0, e1.y))) * 0.65 +
        (sampleDropHeight(rainUv - vec2(0.0, e2.y)) - sampleDropHeight(rainUv + vec2(0.0, e2.y))) * 0.35;

      vec3 N = normalize(vec3(gx * 3.8, gy * 3.8, max(0.14, dropHeight * 0.65 + 0.12)));
      vec2 dropN = N.xy;

      // Cast soft shadow directly below each raindrop onto the frosted glass
      float hAbove1 = sampleDropHeight(rainUv + vec2(0.0, uRainTexel.y * 2.4));
      float hAbove2 = sampleDropHeight(rainUv + vec2(0.0, uRainTexel.y * 5.0));
      float hAbove3 = sampleDropHeight(rainUv + vec2(0.0, uRainTexel.y * 7.8));
      float castShadow = clamp(
        (hAbove1 * 0.56 + hAbove2 * 0.30 + hAbove3 * 0.14) * (1.0 - dropAlpha),
        0.0,
        1.0
      );

      // 3. Wiped frost mask
      float wipeClear = smoothstep(0.06, 0.75, texture2D(uWipeMap, vUv).r);
      float frostAmount = clamp(1.0 - wipeClear * 0.88, 0.12, 1.0);

      // 4. Frosted rainy glass background
      vec2 glassUv = clamp(vUv + rippleSlope, 0.002, 0.998);
      vec3 frostedBg = sampleFrosted(uBgMap, glassUv, 0.017 * frostAmount);
      vec3 crispBg = texture2D(uBgMap, glassUv).rgb;
      vec3 frostTint = frostedBg * vec3(0.94, 0.97, 1.02) + vec3(0.065, 0.085, 0.115) * frostAmount;
      vec3 glassColor = mix(crispBg, frostTint, frostAmount);

      glassColor *= (1.0 - castShadow * 0.38);
      glassColor += vec3(0.84, 0.92, 1.0) * rippleLight * (1.0 - dropAlpha * 0.45);

      // 5. Ultra-clear transparent water inside droplets
      vec2 refractOffset = vec2(-dropN.x * 0.044, -dropN.y * 0.052) * (0.35 + dropHeight * 0.85);
      vec2 dropBgUv = clamp(vUv + refractOffset + rippleSlope * 0.55, 0.002, 0.998);
      vec3 refracted = texture2D(uBgMap, dropBgUv).rgb * vec3(1.01, 1.02, 1.03);

      // Razor-thin glass rim so the entire drop interior stays pure, crystal-clear water
      float rimBand = pow(clamp(1.0 - dropHeight, 0.0, 1.0), 2.8);

      // 上面折射: crisp bright refractive highlight along upper rim + pinpoint water glint
      float upperArc = pow(clamp(dropN.y, 0.0, 1.0), 1.35);
      float upperRimGlow = rimBand * upperArc * 0.76 + upperArc * smoothstep(0.32, 0.85, length(dropN)) * 0.16;
      float topSpec = pow(clamp(dot(N, normalize(vec3(-0.16, 0.86, 0.48))), 0.0, 1.0), 22.0);

      // 下面是暗影: focused dark lower meniscus edge, leaving dome center completely transparent
      float lowerArc = pow(clamp(-dropN.y, 0.0, 1.0), 1.18);
      float lowerRimShadow = rimBand * lowerArc * 0.58 + pow(clamp(-dropN.y, 0.0, 1.0), 3.0) * 0.14;

      vec3 dropColor = refracted;
      dropColor += vec3(0.90, 0.96, 1.0) * (upperRimGlow + topSpec * 0.85);
      dropColor *= (1.0 - clamp(lowerRimShadow, 0.0, 0.7));

      vec3 finalColor = mix(glassColor, dropColor, dropAlpha);
      finalColor += vec3(0.82, 0.9, 1.0) * rippleLight * 0.42;

      float vig = distance(vUv, vec2(0.5));
      finalColor *= 1.0 - smoothstep(0.38, 0.94, vig) * 0.14;

      if (uOverlayMode > 0.5) {
        float rimLightAmt = upperRimGlow + topSpec * 0.88 + rippleLight * 0.55;
        float shadowAmt = clamp(lowerRimShadow * dropAlpha * 0.88 + castShadow * 0.45, 0.0, 0.85);
        float glassMistAlpha = frostAmount * 0.34 * (1.0 - dropAlpha);
        float dropBodyAlpha = dropAlpha * (0.02 + rimLightAmt * 0.78 + lowerRimShadow * 0.55);
        float outAlpha = clamp(max(glassMistAlpha, max(dropBodyAlpha, shadowAmt)), 0.0, 0.92);

        vec3 outRgb = mix(vec3(0.78, 0.86, 0.95) * frostAmount, vec3(0.03, 0.06, 0.11), shadowAmt);
        outRgb += vec3(0.92, 0.97, 1.0) * rimLightAmt;

        vec4 txt = uHasText > 0.5 ? texture2D(uTextMap, vUv) : vec4(0.0);
        outAlpha = max(outAlpha, txt.a);
        outRgb = mix(outRgb, txt.rgb, txt.a);
        gl_FragColor = vec4(clamp(outRgb, 0.0, 1.0), outAlpha);
        return;
      }

      if (uHasText > 0.5) {
        vec4 txt = texture2D(uTextMap, vUv);
        vec4 txtRefracted = texture2D(
          uTextMap,
          clamp(vUv + vec2(-dropN.x * 0.012, -dropN.y * 0.014) * dropAlpha + rippleSlope * 0.35, 0.001, 0.999)
        );
        vec4 finalTxt = mix(txt, txtRefracted, dropAlpha * 0.84);
        finalColor = mix(finalColor, finalTxt.rgb, finalTxt.a * (1.0 - lowerRimShadow * 0.22 * dropAlpha));
      }

      gl_FragColor = vec4(clamp(finalColor, 0.0, 1.0), 1.0);
    }
  `;

  const uniforms = {
    uBgMap: { value: bgTexture },
    uRainMap: { value: rainTexture },
    uWipeMap: { value: wipeTexture },
    uTextMap: { value: textTexture },
    uTime: { value: 0 },
    uAspect: { value: W / H },
    uRainTexel: { value: new THREE.Vector2(1 / W, 1 / H) },
    uHasText: { value: splash.value.showText ? 1 : 0 },
    uOverlayMode: { value: 0 },
    uRipples: { value: rippleVecs },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);

  // --- 6. Pointer & Touch Interaction ---
  let pointerActive = false;
  let lastPointer: { x: number; y: number } | null = null;
  let lastHoverRippleAt = 0;

  function toLocalCoords(e: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    const lx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * W;
    const ly = ((e.clientY - rect.top) / Math.max(1, rect.height)) * H;
    return {
      x: Math.max(0, Math.min(W, lx)),
      y: Math.max(0, Math.min(H, ly)),
      nx: Math.max(0, Math.min(1, lx / W)),
      ny: 1.0 - Math.max(0, Math.min(1, ly / H)),
    };
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerActive = true;
    const p = toLocalCoords(e);
    lastPointer = { x: p.x, y: p.y };
    wipeStreak(p.x, p.y, p.x + 0.5, p.y + 0.5, 16, 0.65);
    spawnRipple(p.nx, p.ny, 0.88);
    try {
      renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }
  }

  function onPointerMove(e: PointerEvent) {
    const p = toLocalCoords(e);
    const now = performance.now();
    if (pointerActive && lastPointer) {
      wipeStreak(lastPointer.x, lastPointer.y, p.x, p.y, 17, 0.62);
      if (now - lastHoverRippleAt > 95) {
        lastHoverRippleAt = now;
        spawnRipple(p.nx, p.ny, 0.52);
      }
      lastPointer.x = p.x;
      lastPointer.y = p.y;
    } else if (e.pointerType === 'mouse' && now - lastHoverRippleAt > 140) {
      lastHoverRippleAt = now;
      spawnRipple(p.nx, p.ny, 0.26);
    }
  }

  function onPointerEnd(e: PointerEvent) {
    pointerActive = false;
    lastPointer = null;
    try {
      if (renderer.domElement.hasPointerCapture(e.pointerId)) {
        renderer.domElement.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  }

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerup', onPointerEnd);
  renderer.domElement.addEventListener('pointercancel', onPointerEnd);
  renderer.domElement.addEventListener('lostpointercapture', onPointerEnd);

  // --- 7. Main Render Loop ---
  let stopped = false;
  let rafId = 0;
  let simTime = 0;
  let prevFrameMs = performance.now();
  let revealed = false;

  const reveal = () => {
    if (revealed) return;
    revealed = true;
    isRevealed.value = true;
  };
  const revealGuardTimer = window.setTimeout(reveal, 3500);

  function tick() {
    if (stopped) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.008, (now - prevFrameMs) / 1000));
    prevFrameMs = now;
    simTime += dt;

    stepRainSimulation(dt, simTime);
    rainTexture.needsUpdate = true;
    wipeTexture.needsUpdate = true;
    uniforms.uTime.value = simTime;
    uniforms.uHasText.value = splash.value.showText ? 1 : 0;

    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(gl2, tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  async function init() {
    let loadedSource: HTMLImageElement | ImageBitmap | null = null;

    if (isRemoteHttp) {
      try {
        const res = await fetch(currentCustomUrl, { mode: 'cors' });
        if (res.ok) {
          const blob = await res.blob();
          loadedSource = await createImageBitmap(blob);
        } else {
          useOverlayMode = true;
        }
      } catch {
        useOverlayMode = true;
      }
    }

    if (!useOverlayMode && !loadedSource) {
      if (!photo.complete || photo.naturalWidth === 0) {
        await new Promise<void>((resolve) => {
          photo.addEventListener('load', () => resolve(), { once: true });
          photo.addEventListener('error', () => resolve(), { once: true });
        });
      }
      if (photo.naturalWidth > 0) {
        loadedSource = photo;
      }
    }

    if (stopped) return;

    prepareBackdrop(loadedSource);
    uniforms.uOverlayMode.value = useOverlayMode ? 1 : 0;
    bgTexture.needsUpdate = true;

    paintText();
    textTexture.needsUpdate = true;

    if (document.fonts) {
      void document.fonts.ready.then(() => {
        if (stopped) return;
        paintText();
        textTexture.needsUpdate = true;
      });
    }

    stepRainSimulation(0.016, 0.016);
    rainTexture.needsUpdate = true;
    wipeTexture.needsUpdate = true;
    renderer.render(scene, camera);

    reveal();
    clearTimeout(revealGuardTimer);
    prevFrameMs = performance.now();

    if (isSoftwareGl) {
      afterDraw(gl2, tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  void init();

  const onResize = () => {
    if (!screen) return;
    const rect = screen.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      renderer.setSize(rect.width, rect.height, false);
    }
  };
  window.addEventListener('resize', onResize);

  cleanupRuntime = () => {
    stopped = true;
    clearTimeout(revealGuardTimer);
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', onResize);
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    renderer.domElement.removeEventListener('pointermove', onPointerMove);
    renderer.domElement.removeEventListener('pointerup', onPointerEnd);
    renderer.domElement.removeEventListener('pointercancel', onPointerEnd);
    renderer.domElement.removeEventListener('lostpointercapture', onPointerEnd);

    bgTexture.dispose();
    textTexture.dispose();
    rainTexture.dispose();
    wipeTexture.dispose();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
});

onBeforeUnmount(() => {
  if (leaveTimer !== null) clearTimeout(leaveTimer);
  if (cleanupRuntime) cleanupRuntime();
});
</script>

<template>
  <div
    id="rain-glass-splash"
    ref="rootRef"
    :class="{
      'rg-revealed': isRevealed,
      'rg-leaving': isLeaving,
      'is-custom-bg': hasCustomWallpaper,
    }"
  >
    <div ref="screenRef" class="rg-screen">
      <img
        ref="photoRef"
        class="rg-photo"
        :class="{ 'is-custom': hasCustomWallpaper }"
        :src="activePhotoSrc"
        alt="开屏雨打毛玻璃壁纸"
      />
      <div ref="mountRef" class="rg-mount" />
      <div v-if="showSplashText && (introEnText.trim() || introCnText.trim())" class="alw-intro">
        <div v-if="introEnText.trim()" class="alw-en">{{ introEnText }}</div>
        <div v-if="introCnText.trim()" class="alw-cn">{{ introCnText }}</div>
      </div>
      <button
        ref="enterRef"
        class="alw-enter"
        type="button"
        aria-label="进入应用"
        @click="handleEnter"
      >
        {{ enterButtonText }}
      </button>
      <span ref="accessRef" class="rg-access" aria-live="polite" />
    </div>
  </div>
</template>

<style>
@font-face {
  font-family: 'Mist Serif';
  font-style: normal;
  font-weight: 300;
  src: url('../assets/mist/serif.woff2') format('woff2');
  font-display: block;
}

@font-face {
  font-family: 'Mist Script';
  font-style: normal;
  font-weight: 400;
  src: url('../assets/mist/script.woff2') format('woff2');
  font-display: block;
}

#rain-glass-splash {
  position: absolute;
  inset: 0;
  z-index: 50;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #4d647d;
  opacity: 1;
  transition: opacity 0.42s ease-out;
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
}

#rain-glass-splash.is-custom-bg {
  background: var(--theme-bg, #f9f7f2);
}

#rain-glass-splash.rg-leaving {
  opacity: 0;
  pointer-events: none;
}

#rain-glass-splash .rg-screen {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: transparent;
  isolation: isolate;
  opacity: 0;
  transition: opacity 0.42s ease-out;
}

#rain-glass-splash.rg-revealed .rg-screen {
  opacity: 1;
}

#rain-glass-splash .rg-photo,
#rain-glass-splash .rg-mount,
#rain-glass-splash .rg-webgl-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}

#rain-glass-splash .rg-photo {
  object-fit: cover;
  z-index: 0;
}

#rain-glass-splash .rg-mount {
  z-index: 1;
}

#rain-glass-splash .rg-webgl-canvas {
  touch-action: none;
  cursor: crosshair;
}

#rain-glass-splash .alw-intro {
  position: absolute;
  left: max(8.2%, 20px);
  top: 28px;
  color: #fff;
  z-index: 3;
  pointer-events: none;
  text-shadow: 0 1px 7px rgba(15, 36, 68, 0.55);
}

#rain-glass-splash .alw-en {
  font: 300 10px/1.8 'Mist Serif', serif;
  letter-spacing: 2.1px;
}

#rain-glass-splash .alw-cn {
  margin-top: 9px;
  font: 300 11px/1.8 'Mist Serif', serif;
  letter-spacing: 0.7px;
}

#rain-glass-splash .alw-enter {
  position: absolute;
  right: 6.5%;
  bottom: 20px;
  min-width: 62px;
  min-height: 48px;
  padding: 4px 8px;
  border: 0;
  background: transparent;
  color: #fff;
  font: 300 10px/1.8 'Mist Serif', serif;
  letter-spacing: 2.1px;
  text-shadow: 0 1px 9px rgba(15, 36, 68, 0.55);
  cursor: pointer;
  z-index: 4;
  -webkit-tap-highlight-color: transparent;
}

#rain-glass-splash .rg-access {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
</style>
