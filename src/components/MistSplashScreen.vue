<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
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
const canvasRef = ref<HTMLCanvasElement | null>(null);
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

onMounted(() => {
  const root = rootRef.value;
  const screen = screenRef.value;
  const canvas = canvasRef.value;
  const photo = photoRef.value;
  const enter = enterRef.value;
  const access = accessRef.value;
  if (!root || !screen || !canvas || !photo || !enter) return;

  const isCustom = hasCustomWallpaper.value;
  const currentCustomUrl = customWallpaperUrl.value;
  const isRemoteHttp = isCustom && /^https?:\/\//i.test(currentCustomUrl);

  const viewport = screen.getBoundingClientRect();
  const vw = Math.max(1, viewport.width);
  const vh = Math.max(1, viewport.height);
  const W = 390;
  const H = Math.max(100, Math.round((W * vh) / vw));
  const S = Math.min(2, window.devicePixelRatio || 2);
  const NX = 130;
  const NY = Math.max(40, Math.round((NX * H) / W));
  const COUNT = NX * NY;
  const aspect = H / W;

  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const make = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  let backdrop: HTMLCanvasElement = make(1, 1);
  let photoSource: HTMLImageElement | ImageBitmap | null = null;
  let fallbackCanvas: HTMLCanvasElement | null = null;
  let useOverlayMode = false;

  function preparePhoto() {
    if (useOverlayMode) {
      backdrop = make(1, 1);
      return;
    }

    const src = photoSource || photo!;
    const pw = src instanceof HTMLImageElement ? src.naturalWidth || src.width : src.width;
    const ph = src instanceof HTMLImageElement ? src.naturalHeight || src.height : src.height;
    if (!pw || !ph) throw Error('photo not decoded');

    backdrop = make(W * S, H * S);
    const b = backdrop.getContext('2d')!;

    if (isCustom) {
      // Preserve aspect ratio cleanly via center-crop cover for user wallpapers
      const targetAspect = backdrop.width / backdrop.height;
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
      b.drawImage(src, sx, sy, sw, sh, 0, 0, backdrop.width, backdrop.height);
    } else {
      const ratio = W / H / (pw / ph);
      const warp = (p: number, scale: number) =>
        p + ((scale - 1) * Math.sin(p * Math.PI * 2)) / (Math.PI * 2);

      if (ratio < 1) {
        for (let x = 0; x < backdrop.width; x++) {
          const a = warp(x / backdrop.width, ratio);
          const z = warp((x + 1) / backdrop.width, ratio);
          b.drawImage(src, a * pw, 0, (z - a) * pw, ph, x, 0, 1, backdrop.height);
        }
      } else {
        for (let y = 0; y < backdrop.height; y++) {
          const a = warp(y / backdrop.height, 1 / ratio);
          const z = warp((y + 1) / backdrop.height, 1 / ratio);
          b.drawImage(src, 0, a * ph, pw, (z - a) * ph, 0, y, backdrop.width, 1);
        }
      }
    }

    if (b.getImageData(backdrop.width >> 1, backdrop.height >> 1, 1, 1).data[3] === 0) {
      throw Error('photo drew nothing');
    }

    const edge = b.createRadialGradient(
      backdrop.width * 0.52,
      backdrop.height * 0.45,
      backdrop.width * 0.12,
      backdrop.width * 0.5,
      backdrop.height * 0.5,
      backdrop.height * 0.63
    );
    edge.addColorStop(0, 'rgba(7,38,87,0)');
    edge.addColorStop(0.55, isCustom ? 'rgba(12,24,42,.02)' : 'rgba(7,38,87,.025)');
    edge.addColorStop(1, isCustom ? 'rgba(12,24,42,.16)' : 'rgba(7,38,87,.24)');
    b.fillStyle = edge;
    b.fillRect(0, 0, backdrop.width, backdrop.height);

    const sides = b.createLinearGradient(0, 0, backdrop.width, 0);
    sides.addColorStop(0, isCustom ? 'rgba(12,24,42,.12)' : 'rgba(5,33,83,.20)');
    sides.addColorStop(0.22, 'rgba(5,33,83,0)');
    sides.addColorStop(0.78, 'rgba(5,33,83,0)');
    sides.addColorStop(1, isCustom ? 'rgba(12,24,42,.14)' : 'rgba(5,33,83,.24)');
    b.fillStyle = sides;
    b.fillRect(0, 0, backdrop.width, backdrop.height);
  }

  function drawPhoto(ctx: CanvasRenderingContext2D) {
    ctx.drawImage(backdrop, 0, 0, W, H);
  }

  canvas.width = W * S;
  canvas.height = H * S;

  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const textCanvas = make(W * S, H * S);
  const tctx = textCanvas.getContext('2d')!;
  tctx.scale(S, S);
  let textDirty = true;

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
      textDirty = true;
      if (access) access.textContent = '';
      return;
    }
    tctx.fillStyle = '#fff';
    tctx.textBaseline = 'top';
    tctx.textAlign = 'left';
    tctx.font = '300 11px "Mist Serif",serif';
    tctx.shadowColor = isCustom ? 'rgba(15,24,38,.45)' : 'rgba(13,48,87,.25)';
    tctx.shadowBlur = isCustom ? 2.4 : 1.4;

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
    textDirty = true;
    if (access) {
      access.textContent =
        activeQuotes.length > 0
          ? activeQuotes.join('\n\n')
          : centerTitle || DEFAULT_MIST_SPLASH_SETTINGS.centerTitle;
    }
  }

  const mask = make(W, H);
  const mc = mask.getContext('2d')!;
  const mi = mc.createImageData(W, H);
  const amount = new Float32Array(W * H);
  const times = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) {
    mi.data[i * 4] = 255;
    mi.data[i * 4 + 1] = 255;
    mi.data[i * 4 + 2] = 255;
  }

  const water = make(NX, NY);
  const wc = water.getContext('2d')!;
  const wi = wc.createImageData(NX, NY);
  let height = new Float32Array(COUNT);
  let prior = new Float32Array(COUNT);
  let next = new Float32Array(COUNT);
  const gradientX = new Float32Array(COUNT);
  const gradientY = new Float32Array(COUNT);

  let active: number | null = null;
  let last: { x: number; y: number } | null = null;
  let prevPoint: { x: number; y: number } | null = null;
  let lastMove = 0;
  let radius = 15;
  let pathLength = 0;
  let previous = 0;
  let simAccum = 0;
  let render: (() => void) | null = null;
  let clock = 0;
  let waterHasEnergy = true;
  let maskHasClearing = false;
  let stopped = false;
  let raf = 0;
  let releaseRenderer: () => void = () => {};
  let revealed = false;

  const reveal = () => {
    if (revealed) return;
    revealed = true;
    isRevealed.value = true;
  };
  const revealGuardTimer = window.setTimeout(reveal, 3500);

  const openingRipple = reduce ? [] : [{ x: 0.5, y: 0.48, born: 0.04, power: 0.85 }];
  const rainUniform = new Float32Array(8);

  function remaining(i: number, now: number) {
    const p = clamp((now - times[i] - 360) / 1650, 0, 1);
    return amount[i] * (1 - p * p * (3 - 2 * p));
  }

  function dab(p: { x: number; y: number }, r: number, angle: number, now: number, power: number) {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const rr = r * (0.96 + 0.04 * Math.sin(p.x * 0.07 + p.y * 0.019));
    maskHasClearing = true;
    for (let y = Math.max(0, Math.floor(p.y - rr)); y < Math.min(H, p.y + rr); y++) {
      for (let x = Math.max(0, Math.floor(p.x - rr)); x < Math.min(W, p.x + rr); x++) {
        const dx = x - p.x;
        const dy = y - p.y;
        const cross = -dx * sa + dy * ca;
        const along = dx * ca + dy * sa;
        const d = Math.sqrt((along * along * 0.9 + cross * cross) / (rr * rr));
        if (d >= 1) continue;
        const feather = clamp((1 - d) / 0.24, 0, 1);
        const variation =
          0.74 + 0.14 * Math.sin(x * 0.073 + y * 0.031) + 0.09 * Math.sin(x * 0.041 - y * 0.063);
        const deposit = feather * variation * power;
        const i = y * W + x;
        const old = remaining(i, now);
        amount[i] = 1 - (1 - old) * (1 - deposit);
        times[i] = now;
      }
    }
  }

  function disturb(x: number, y: number, power = 1) {
    if (reduce) return;
    waterHasEnergy = true;
    const cx = (x / W) * NX;
    const cy = (y / H) * NY;
    const rr = 3.5;
    for (let j = Math.max(1, Math.floor(cy - rr * 2)); j < Math.min(NY - 1, cy + rr * 2); j++) {
      for (let i = Math.max(1, Math.floor(cx - rr * 2)); i < Math.min(NX - 1, cx + rr * 2); i++) {
        const dx = i - cx;
        const dy = j - cy;
        const d = (dx * dx + dy * dy) / (rr * rr);
        if (d > 4) continue;
        const impulse = Math.exp(-d * 1.65) * power;
        const k = j * NX + i;
        height[k] = clamp(height[k] + impulse, -3.5, 3.5);
        prior[k] = clamp(prior[k] + impulse * 0.62, -3.5, 3.5);
      }
    }
  }

  function drag(a: { x: number; y: number }, b: { x: number; y: number }, now: number) {
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    const dt = Math.max(8, now - lastMove);
    const speed = (distance / dt) * 1000;
    const target = clamp(34 - speed * 0.022, 14, 34);
    const oldRadius = radius;
    radius += (target - radius) * 0.35;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const n = Math.max(1, Math.ceil(distance / 3));

    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const r =
        (oldRadius + (radius - oldRadius) * t) * clamp((pathLength + distance * t) / 24, 0.38, 1);
      dab(p, r, angle, now, 0.11);
      if (i % 2 === 0 || i === n) disturb(p.x, p.y, 0.25 + clamp(speed / 1500, 0, 0.22));
    }
    pathLength += distance;
    lastMove = now;
  }

  const point = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * W) / Math.max(1, r.width),
      y: ((e.clientY - r.top) * H) / Math.max(1, r.height),
    };
  };

  const onPointerDown = (e: PointerEvent) => {
    if (active !== null || isLeaving.value) return;
    active = e.pointerId;
    last = point(e);
    prevPoint = last;
    lastMove = performance.now();
    pathLength = 0;
    radius = 16;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    dab(last, 10, 0, lastMove, 0.16);
    disturb(last.x, last.y, 0.58);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (isLeaving.value) return;
    const now = performance.now();
    const p = point(e);

    if (active === e.pointerId && last) {
      prevPoint = last;
      drag(last, p, now);
      last = p;
      return;
    }

    if (active === null && e.pointerType === 'mouse') {
      if (!last) {
        last = p;
        prevPoint = p;
        lastMove = now;
        pathLength = 0;
        radius = 16;
        dab(last, 10, 0, lastMove, 0.16);
        disturb(last.x, last.y, 0.52);
        return;
      }
      prevPoint = last;
      drag(last, p, now);
      last = p;
    }
  };

  const finishStroke = (pointerId: number | null) => {
    if (pointerId !== null && active !== pointerId) return;
    if (last && prevPoint) {
      const dx = last.x - prevPoint.x;
      const dy = last.y - prevPoint.y;
      const d = Math.hypot(dx, dy);
      if (d > 1) {
        const a = Math.atan2(dy, dx);
        const now = performance.now();
        for (let i = 1; i <= 4; i++) {
          dab(
            { x: last.x + (dx / d) * i, y: last.y + (dy / d) * i },
            radius * (1 - i / 6),
            a,
            now,
            0.075
          );
        }
      }
    }
    active = null;
    last = null;
    prevPoint = null;
  };

  const onPointerEnd = (e: PointerEvent) => finishStroke(e.pointerId);
  const onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && active === null) {
      finishStroke(null);
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerEnd);
  canvas.addEventListener('pointercancel', onPointerEnd);
  canvas.addEventListener('lostpointercapture', onPointerEnd);
  canvas.addEventListener('pointerleave', onPointerLeave);

  function updateWater() {
    if (reduce) {
      waterHasEnergy = false;
      return;
    }
    let maxEnergy = 0;
    if (waterHasEnergy) {
      for (let y = 1; y < NY - 1; y++) {
        for (let x = 1; x < NX - 1; x++) {
          const i = y * NX + x;
          const h = height[i];
          const lap = height[i - 1] + height[i + 1] + height[i - NX] + height[i + NX] - 4 * h;
          const val = clamp((2 * h - prior[i] + 0.21 * lap) * 0.968, -3.5, 3.5);
          next[i] = val;
          const absVal = val < 0 ? -val : val;
          if (absVal > maxEnergy) maxEnergy = absVal;
        }
      }
      const tmp = prior;
      prior = height;
      height = next;
      next = tmp;

      if (maxEnergy < 0.0004) {
        height.fill(0);
        prior.fill(0);
        next.fill(0);
        waterHasEnergy = false;
      }
    }

    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const i = y * NX + x;
        const gx =
          (height[y * NX + Math.min(NX - 1, x + 1)] - height[y * NX + Math.max(0, x - 1)]) * 0.7;
        const gy =
          (height[Math.min(NY - 1, y + 1) * NX + x] - height[Math.max(0, y - 1) * NX + x]) * 0.7;
        gradientX[i] = gx;
        gradientY[i] = gy;
        wi.data[i * 4] = clamp(128 + gx * 100, 0, 255);
        wi.data[i * 4 + 1] = clamp(128 + gy * 100, 0, 255);
        wi.data[i * 4 + 2] = 128;
        wi.data[i * 4 + 3] = 255;
      }
    }
    wc.putImageData(wi, 0, 0);
  }

  function updateOpeningRipple(now: number) {
    rainUniform.fill(0);
    const q = openingRipple[0];
    if (q && now - q.born < 3.6 && now >= q.born) {
      rainUniform.set([q.x, q.y, now - q.born, q.power], 0);
    }
  }

  const vertex =
    'attribute vec2 a;varying vec2 uv;void main(){uv=vec2((a.x+1.)*.5,(1.-a.y)*.5);gl_Position=vec4(a,0.,1.);}';
  const fragment = `precision highp float;varying vec2 uv;uniform sampler2D photograph;uniform sampler2D lettering;uniform sampler2D cleared;uniform sampler2D water;uniform vec4 rain[2];uniform float time;uniform float motion;uniform float aspect;uniform float customBg;uniform float overlayMode;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}vec3 photoAt(vec2 p){return texture2D(photograph,clamp(p,.002,.998)).rgb;}
    void main(){vec2 p=uv;vec2 slope=(texture2D(water,p).rg-vec2(128./255.))*2.55;vec2 dis=slope*vec2(.035,.035/aspect)*motion;float light=dot(slope,vec2(-.42,-.78))*.30*motion;
      for(int i=0;i<2;i++){vec4 q=rain[i];if(q.w>0.){vec2 delta=(p-q.xy)*vec2(1.,aspect);float dist=length(delta),ang=atan(delta.y,delta.x),phase=dist-q.z*.08+.003*sin(ang*3.);float env=exp(-pow(phase/.046,2.))*exp(-q.z*.75)*smoothstep(0.,.20,q.z)*(1.-smoothstep(2.6,3.6,q.z));float wave=sin(phase*185.)*env*q.w;vec2 normal=delta/max(dist,.003);dis+=normal*vec2(.017,.017/aspect)*wave*motion;light+=dot(normal,vec2(-.447,-.894))*wave*.14*motion;}}
      vec2 p2=clamp(p+dis,.002,.998);float a=texture2D(cleared,p2).a;float gx=texture2D(cleared,p2+vec2(.003,0.)).a-texture2D(cleared,p2-vec2(.003,0.)).a;float gy=texture2D(cleared,p2+vec2(0.,.002)).a-texture2D(cleared,p2-vec2(0.,.002)).a;
      float n=noise(p*vec2(5.,7.)+vec2(time*.006*motion,0.))*.6+noise(p*vec2(12.,17.))*.4;vec4 text=texture2D(lettering,p2);
      if(overlayMode>.5){float mistAlpha=(1.-a)*(.22+n*.10);vec3 mistRgb=vec3(.86,.91,.97);vec3 rippleRgb=clamp(mistRgb+light+(gx+gy)*.04,0.,1.);float rippleAlpha=clamp(mistAlpha+abs(light)*1.45,0.,.88);vec3 finalRgb=mix(rippleRgb,text.rgb,text.a*a);float finalAlpha=clamp(max(rippleAlpha,text.a*a),0.,1.);gl_FragColor=vec4(finalRgb*finalAlpha,finalAlpha);return;}
      vec2 q=p2+vec2(gx,gy)*.003;vec3 original=photoAt(q),blur=(photoAt(q+vec2(.015,0.))+photoAt(q-vec2(.015,0.))+photoAt(q+vec2(0.,.012))+photoAt(q-vec2(0.,.012))+original*2.)/6.;
      vec3 defaultFog=mix(mix(original,blur,.18),vec3(.72,.84,.96),.03+n*.06);vec3 customFog=mix(mix(original,blur,.35),vec3(.86,.91,.97),.22+n*.07);vec3 fog=mix(defaultFog,customFog,customBg);
      float ink=mix(.32+.36*a,.08+.12*a,customBg);vec3 tintColor=mix(vec3(.035,.130,.380),vec3(.08,.12,.22),customBg);vec3 cleanBase=mix(blur,original,customBg);vec3 clean=mix(cleanBase,tintColor,ink);
      clean=mix(clean,text.rgb,text.a);vec3 color=mix(fog,clean,a)+light+(gx+gy)*.026;gl_FragColor=vec4(color,1.);
    }`;

  function setup() {
    preparePhoto();
    let gl = canvas!.getContext('webgl', {
      alpha: useOverlayMode,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: 'low-power',
    });

    if (gl) {
      try {
        const shader = (kind: number, code: string) => {
          const s = gl!.createShader(kind)!;
          gl!.shaderSource(s, code);
          gl!.compileShader(s);
          if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) {
            throw Error(gl!.getShaderInfoLog(s) || 'shader compile error');
          }
          return s;
        };
        const program = gl.createProgram()!;
        gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
        gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          throw Error(gl.getProgramInfoLog(program) || 'program link error');
        }
        gl.useProgram(program);

        const buffer = gl.createBuffer()!;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );
        const attr = gl.getAttribLocation(program, 'a');
        gl.enableVertexAttribArray(attr);
        gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);

        const textures: WebGLTexture[] = [];
        const sources: TexImageSource[] = [backdrop, textCanvas, mask, water];
        const names = ['photograph', 'lettering', 'cleared', 'water'];
        sources.forEach((src, i) => {
          const t = gl!.createTexture()!;
          textures.push(t);
          gl!.activeTexture(gl!.TEXTURE0 + i);
          gl!.bindTexture(gl!.TEXTURE_2D, t);
          gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
          gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
          gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
          gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
          gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, src);
          gl!.uniform1i(gl!.getUniformLocation(program, names[i]), i);
        });

        const timeLoc = gl.getUniformLocation(program, 'time');
        const rainLoc = gl.getUniformLocation(program, 'rain[0]');
        gl.uniform1f(gl.getUniformLocation(program, 'motion'), reduce ? 0 : 1);
        gl.uniform1f(gl.getUniformLocation(program, 'aspect'), aspect);
        gl.uniform1f(gl.getUniformLocation(program, 'customBg'), isCustom ? 1 : 0);
        gl.uniform1f(gl.getUniformLocation(program, 'overlayMode'), useOverlayMode ? 1 : 0);
        gl.viewport(0, 0, canvas!.width, canvas!.height);

        releaseRenderer = () => {
          textures.forEach((t) => gl?.deleteTexture(t));
          gl?.deleteBuffer(buffer);
          gl?.deleteProgram(program);
        };

        render = () => {
          for (let i = textDirty ? 1 : 2; i <= 3; i++) {
            gl!.activeTexture(gl!.TEXTURE0 + i);
            gl!.bindTexture(gl!.TEXTURE_2D, textures[i]);
            gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, sources[i]);
          }
          textDirty = false;
          gl!.uniform1f(timeLoc, clock);
          gl!.uniform4fv(rainLoc, rainUniform);
          gl!.drawArrays(gl!.TRIANGLES, 0, 6);
        };
      } catch {
        gl = null;
      }
    }

    if (!gl) {
      fallbackCanvas = make(W, H);
      fallbackCanvas.style.cssText =
        'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;object-fit:fill;display:block';
      fallbackCanvas.className = 'alw-canvas';
      canvas!.after(fallbackCanvas);
      const ctx = fallbackCanvas.getContext('2d')!;
      const under = make(W, H);
      const u = under.getContext('2d')!;
      const comp = make(W, H);
      const cc = comp.getContext('2d')!;

      const paintUnder = () => {
        if (useOverlayMode) {
          u.clearRect(0, 0, W, H);
          u.drawImage(textCanvas, 0, 0, W, H);
        } else {
          u.filter = isCustom ? 'none' : 'blur(4px)';
          drawPhoto(u);
          u.filter = 'none';
          u.fillStyle = isCustom ? 'rgba(18,26,42,.18)' : 'rgba(9,33,97,.36)';
          u.fillRect(0, 0, W, H);
          u.drawImage(textCanvas, 0, 0, W, H);
        }
        textDirty = false;
      };
      paintUnder();

      render = () => {
        if (textDirty) paintUnder();
        if (useOverlayMode) {
          ctx.clearRect(0, 0, W, H);
          ctx.fillStyle = 'rgba(220,234,248,0.26)';
          ctx.fillRect(0, 0, W, H);
          ctx.globalCompositeOperation = 'destination-out';
          ctx.drawImage(mask, 0, 0);
          ctx.globalCompositeOperation = 'source-over';
          cc.globalCompositeOperation = 'source-over';
          cc.clearRect(0, 0, W, H);
          cc.drawImage(under, 0, 0);
          cc.globalCompositeOperation = 'destination-in';
          cc.drawImage(mask, 0, 0);
          ctx.drawImage(comp, 0, 0);
          return;
        }
        drawPhoto(ctx);
        ctx.fillStyle = isCustom ? 'rgba(220,234,248,.16)' : 'rgba(184,215,244,.05)';
        ctx.fillRect(0, 0, W, H);
        cc.globalCompositeOperation = 'source-over';
        cc.clearRect(0, 0, W, H);
        cc.drawImage(under, 0, 0);
        cc.globalCompositeOperation = 'destination-in';
        cc.drawImage(mask, 0, 0);
        ctx.drawImage(comp, 0, 0);
        if (reduce || (!waterHasEnergy && clock > 3.7)) return;

        const raw = ctx.getImageData(0, 0, W, H);
        const src = raw.data.slice();
        const dst = raw.data;

        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const k =
              Math.min(NY - 1, Math.floor((y / H) * NY)) * NX +
              Math.min(NX - 1, Math.floor((x / W) * NX));
            const gx = gradientX[k];
            const gy = gradientY[k];
            if (Math.abs(gx) + Math.abs(gy) < 0.003) continue;
            const sx = clamp(Math.round(x + gx * 14), 0, W - 1);
            const sy = clamp(Math.round(y + gy * 14), 0, H - 1);
            const si = (sy * W + sx) * 4;
            const di = (y * W + x) * 4;
            const light = (-gx * 0.42 - gy * 0.78) * 77;
            for (let ch = 0; ch < 3; ch++) dst[di + ch] = clamp(src[si + ch] + light, 0, 255);
          }
        }
        ctx.putImageData(raw, 0, 0);
      };
    }

    raf = requestAnimationFrame(frame);
  }

  function frame(now: number) {
    if (stopped || !root?.isConnected) return;
    if (isLeaving.value || document.hidden) {
      previous = now;
      raf = requestAnimationFrame(frame);
      return;
    }

    const dt = previous ? Math.min(0.05, (now - previous) / 1000) : 1 / 60;
    previous = now;
    clock += dt;
    simAccum = Math.min(0.06, simAccum + dt);

    updateOpeningRipple(clock);

    while (simAccum >= 1 / 60) {
      updateWater();
      simAccum -= 1 / 60;
    }

    if (maskHasClearing) {
      let anyVisible = false;
      for (let i = 0; i < amount.length; i++) {
        if (amount[i] === 0) continue;
        const a = remaining(i, now);
        mi.data[i * 4 + 3] = Math.round(a * 255);
        if (a < 0.0005) {
          amount[i] = 0;
          mi.data[i * 4 + 3] = 0;
        } else {
          anyVisible = true;
        }
      }
      maskHasClearing = anyVisible;
      mc.putImageData(mi, 0, 0);
    }

    if (render) render();
    reveal();
    raf = requestAnimationFrame(frame);
  }

  let attempts = 0;
  let retryTimer: number | null = null;
  let corsRetriedNoCrossOrigin = false;

  const tryStart = () => {
    if (stopped) return;
    attempts++;
    const run = () => {
      if (stopped) return;
      try {
        paintText();
        updateWater();
        setup();
      } catch {
        if (!useOverlayMode && isRemoteHttp) {
          // Tainted/CORS-restricted remote image: fallback to transparent water-ripple overlay over <img>
          useOverlayMode = true;
          photoSource = null;
          try {
            paintText();
            updateWater();
            setup();
            return;
          } catch {
            // continue to retry/reveal
          }
        }
        if (attempts < 3) {
          photoSource = null;
          retryTimer = window.setTimeout(tryStart, 300);
        } else {
          reveal();
        }
      }
    };

    if (useOverlayMode) {
      run();
      return;
    }

    if (photoSource) {
      run();
      return;
    }
    const useImg = () => {
      photoSource = photo;
      run();
    };
    if (window.createImageBitmap) {
      window.createImageBitmap(photo).then((bm) => {
        photoSource = bm;
        run();
      }, useImg);
    } else if (photo.decode) {
      photo.decode().then(useImg, useImg);
    } else {
      useImg();
    }
  };

  const ready = () => {
    if (document.fonts) {
      Promise.all([
        document.fonts.load('300 11px "Mist Serif"'),
        document.fonts.load('400 35px "Mist Script"'),
      ])
        .then(tryStart)
        .catch(tryStart);
    } else {
      tryStart();
    }
  };

  const handlePhotoError = () => {
    if (stopped) return;
    if (isRemoteHttp && !corsRetriedNoCrossOrigin) {
      corsRetriedNoCrossOrigin = true;
      useOverlayMode = true;
      photo.removeAttribute('crossorigin');
      photo.src = currentCustomUrl;
      return;
    }
    if (activePhotoSrc.value !== mistPhotoUrl) {
      useOverlayMode = false;
      photo.removeAttribute('crossorigin');
      activePhotoSrc.value = mistPhotoUrl;
      return;
    }
    reveal();
  };

  const onImgLoad = () => {
    ready();
  };

  photo.addEventListener('load', onImgLoad, { once: true });
  photo.addEventListener('error', handlePhotoError);

  if (isRemoteHttp) {
    photo.crossOrigin = 'anonymous';
    photo.src = currentCustomUrl;
  } else if (photo.complete && photo.naturalWidth) {
    ready();
  }

  cleanupRuntime = () => {
    stopped = true;
    clearTimeout(revealGuardTimer);
    if (retryTimer !== null) clearTimeout(retryTimer);
    cancelAnimationFrame(raf);
    releaseRenderer();
    if (fallbackCanvas && fallbackCanvas.parentNode) {
      fallbackCanvas.parentNode.removeChild(fallbackCanvas);
    }
    photo.removeEventListener('load', onImgLoad);
    photo.removeEventListener('error', handlePhotoError);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerEnd);
    canvas.removeEventListener('pointercancel', onPointerEnd);
    canvas.removeEventListener('lostpointercapture', onPointerEnd);
    canvas.removeEventListener('pointerleave', onPointerLeave);
  };
});

onBeforeUnmount(() => {
  if (leaveTimer !== null) clearTimeout(leaveTimer);
  if (cleanupRuntime) cleanupRuntime();
});
</script>

<template>
  <div
    id="mist-living-water"
    ref="rootRef"
    :class="{
      'alw-revealed': isRevealed,
      'alw-leaving': isLeaving,
      'is-custom-bg': hasCustomWallpaper,
    }"
  >
    <div ref="screenRef" class="alw-screen">
      <img
        ref="photoRef"
        class="alw-photo"
        :class="{ 'is-custom': hasCustomWallpaper }"
        :src="activePhotoSrc"
        alt="开屏雾面壁纸"
      />
      <canvas
        ref="canvasRef"
        class="alw-canvas"
        aria-label="在雾玻璃上滑动，擦开短句并拨动水面"
      />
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
      <span ref="accessRef" class="alw-access" aria-live="polite" />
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

#mist-living-water {
  position: absolute;
  inset: 0;
  z-index: 50;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #719AE0;
  opacity: 1;
  transition: opacity 0.42s ease-out;
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
}

#mist-living-water.is-custom-bg {
  background: var(--theme-bg, #F9F7F2);
}

#mist-living-water.alw-leaving {
  opacity: 0;
  pointer-events: none;
}

#mist-living-water .alw-screen {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: transparent;
  isolation: isolate;
  opacity: 0;
  transition: opacity 0.42s ease-out;
}

#mist-living-water.alw-revealed .alw-screen {
  opacity: 1;
}

#mist-living-water .alw-photo,
#mist-living-water .alw-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  display: block;
}

#mist-living-water .alw-photo.is-custom {
  object-fit: cover;
}

#mist-living-water .alw-canvas {
  touch-action: none;
  cursor: crosshair;
  z-index: 1;
}

#mist-living-water .alw-intro {
  position: absolute;
  left: max(8.2%, 20px);
  top: 28px;
  color: #fff;
  z-index: 3;
  pointer-events: none;
  text-shadow: 0 1px 7px rgba(15, 36, 68, 0.55);
}

#mist-living-water .alw-en {
  font: 300 10px/1.8 'Mist Serif', serif;
  letter-spacing: 2.1px;
}

#mist-living-water .alw-cn {
  margin-top: 9px;
  font: 300 11px/1.8 'Mist Serif', serif;
  letter-spacing: 0.7px;
}

#mist-living-water .alw-enter {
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

#mist-living-water .alw-access {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
</style>
