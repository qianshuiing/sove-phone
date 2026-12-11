import baizeSheetImg from '../assets/images/baize_expressions_sheet_1797005121862.jpg';
import shopTier1Img from '../assets/images/shop_tier1_stall_1797005123012.jpg';
import shopTier2Img from '../assets/images/shop_tier2_bistro_1797005122690.jpg';
import shopTier3Img from '../assets/images/shop_tier3_workshop_1797005123297.jpg';
import type { BaizeExpressionKey } from '../types/models';

export const SHOP_TIER_IMAGE_MAP: Record<1 | 2 | 3, string> = {
  1: shopTier1Img,
  2: shopTier2Img,
  3: shopTier3Img,
};

export const BAIZE_EXPRESSION_LABELS: Record<BaizeExpressionKey, string> = {
  idle: '待机思考',
  happy: '答对开心',
  encourage: '答错鼓劲',
  proud: '连击得意',
};

let cachedDefaultSprites: Record<BaizeExpressionKey, string> | null = null;
let pendingExtractionPromise: Promise<Record<BaizeExpressionKey, string>> | null = null;

function isNearWhite(r: number, g: number, b: number, threshold = 240): boolean {
  return r >= threshold && g >= threshold && b >= threshold;
}

function findCleanSplitIndex(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  axis: 'x' | 'y'
): number {
  const total = axis === 'x' ? width : height;
  const other = axis === 'x' ? height : width;
  const start = Math.floor(total * 0.44);
  const end = Math.floor(total * 0.56);

  let bestPos = Math.floor(total / 2);
  let bestScore = -1;

  for (let p = start; p <= end; p += 1) {
    let whiteCount = 0;
    for (let q = 0; q < other; q += 2) {
      const x = axis === 'x' ? p : q;
      const y = axis === 'x' ? q : p;
      const idx = (y * width + x) * 4;
      if (isNearWhite(data[idx], data[idx + 1], data[idx + 2], 242)) {
        whiteCount += 1;
      }
    }
    const distPenalty = Math.abs(p - total / 2) * 0.08;
    const score = whiteCount - distPenalty;
    if (score > bestScore) {
      bestScore = score;
      bestPos = p;
    }
  }

  return bestPos;
}

function extractQuadrantTransparentPng(
  srcCanvas: HTMLCanvasElement,
  qx: number,
  qy: number,
  qw: number,
  qh: number
): string {
  const work = document.createElement('canvas');
  work.width = qw;
  work.height = qh;
  const ctx = work.getContext('2d');
  if (!ctx) return baizeSheetImg;

  ctx.drawImage(srcCanvas, qx, qy, qw, qh, 0, 0, qw, qh);
  const imgData = ctx.getImageData(0, 0, qw, qh);
  const data = imgData.data;
  const totalPixels = qw * qh;
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const tryEnqueue = (x: number, y: number) => {
    if (x < 0 || x >= qw || y < 0 || y >= qh) return;
    const pos = y * qw + x;
    if (visited[pos]) return;
    const idx = pos * 4;
    if (isNearWhite(data[idx], data[idx + 1], data[idx + 2], 234)) {
      visited[pos] = 1;
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < qw; x += 1) {
    tryEnqueue(x, 0);
    tryEnqueue(x, qh - 1);
  }
  for (let y = 0; y < qh; y += 1) {
    tryEnqueue(0, y);
    tryEnqueue(qw - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const idx = pos * 4;
    data[idx + 3] = 0;

    const x = pos % qw;
    const y = (pos - x) / qw;
    tryEnqueue(x - 1, y);
    tryEnqueue(x + 1, y);
    tryEnqueue(x, y - 1);
    tryEnqueue(x, y + 1);
  }

  // Soften 1px fringe around removed background
  for (let y = 1; y < qh - 1; y += 1) {
    for (let x = 1; x < qw - 1; x += 1) {
      const pos = y * qw + x;
      if (visited[pos]) continue;
      const idx = pos * 4;
      const nearBg =
        visited[pos - 1] || visited[pos + 1] || visited[pos - qw] || visited[pos + qw];
      if (nearBg && isNearWhite(data[idx], data[idx + 1], data[idx + 2], 210)) {
        data[idx + 3] = Math.min(data[idx + 3], 128);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Tightly crop non-transparent pixels and center in a square canvas
  let minX = qw;
  let minY = qh;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < qh; y += 1) {
    for (let x = 0; x < qw; x += 1) {
      const alpha = data[(y * qw + x) * 4 + 3];
      if (alpha > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return work.toDataURL('image/png');
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const outSize = 256;
  const pad = 12;
  const drawScale = Math.min((outSize - pad * 2) / cropW, (outSize - pad * 2) / cropH);
  const targetW = Math.max(1, Math.round(cropW * drawScale));
  const targetH = Math.max(1, Math.round(cropH * drawScale));
  const offsetX = Math.round((outSize - targetW) / 2);
  const offsetY = Math.round((outSize - targetH) / 2);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outSize;
  outCanvas.height = outSize;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return work.toDataURL('image/png');

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(work, minX, minY, cropW, cropH, offsetX, offsetY, targetW, targetH);

  return outCanvas.toDataURL('image/png');
}

export function extractDefaultBaizeSprites(): Promise<Record<BaizeExpressionKey, string>> {
  if (cachedDefaultSprites) {
    return Promise.resolve(cachedDefaultSprites);
  }
  if (pendingExtractionPromise) {
    return pendingExtractionPromise;
  }

  pendingExtractionPromise = new Promise((resolve) => {
    const fallback: Record<BaizeExpressionKey, string> = {
      idle: baizeSheetImg,
      happy: baizeSheetImg,
      encourage: baizeSheetImg,
      proud: baizeSheetImg,
    };

    if (typeof document === 'undefined') {
      resolve(fallback);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || 1024;
        const h = img.naturalHeight || 1024;
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = w;
        srcCanvas.height = h;
        const srcCtx = srcCanvas.getContext('2d');
        if (!srcCtx) {
          resolve(fallback);
          return;
        }
        srcCtx.drawImage(img, 0, 0, w, h);
        const fullData = srcCtx.getImageData(0, 0, w, h).data;
        const splitX = findCleanSplitIndex(fullData, w, h, 'x');
        const splitY = findCleanSplitIndex(fullData, w, h, 'y');

        const result: Record<BaizeExpressionKey, string> = {
          idle: extractQuadrantTransparentPng(srcCanvas, 0, 0, splitX, splitY),
          happy: extractQuadrantTransparentPng(srcCanvas, splitX, 0, w - splitX, splitY),
          encourage: extractQuadrantTransparentPng(srcCanvas, 0, splitY, splitX, h - splitY),
          proud: extractQuadrantTransparentPng(
            srcCanvas,
            splitX,
            splitY,
            w - splitX,
            h - splitY
          ),
        };
        cachedDefaultSprites = result;
        resolve(result);
      } catch {
        resolve(fallback);
      }
    };
    img.onerror = () => resolve(fallback);
    img.src = baizeSheetImg;
  });

  return pendingExtractionPromise;
}

export async function processCustomTransparentImageFile(
  file: File
): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  if (!file.type.startsWith('image/')) {
    return { ok: false, error: '请选择 PNG / WebP 等透明底图片文件' };
  }
  if (file.size > 12 * 1024 * 1024) {
    return { ok: false, error: '图片体积过大，请选择 12MB 以内的图片' };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve({ ok: false, error: '读取图片失败' });
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        resolve({ ok: false, error: '读取图片内容为空' });
        return;
      }

      const img = new Image();
      img.onerror = () => resolve({ ok: false, error: '无法解析该图片文件' });
      img.onload = () => {
        const maxSide = 320;
        const iw = img.naturalWidth || maxSide;
        const ih = img.naturalHeight || maxSide;
        if (iw <= maxSide && ih <= maxSide && file.size <= 350 * 1024) {
          resolve({ ok: true, dataUrl: rawUrl });
          return;
        }
        const scale = Math.min(maxSide / iw, maxSide / ih, 1);
        const tw = Math.max(1, Math.round(iw * scale));
        const th = Math.max(1, Math.round(ih * scale));
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ ok: true, dataUrl: rawUrl });
          return;
        }
        ctx.clearRect(0, 0, tw, th);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, tw, th);
        resolve({ ok: true, dataUrl: canvas.toDataURL('image/png') });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}
