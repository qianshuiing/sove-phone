<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  EyeOff,
  ImagePlus,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-vue-next';
import { useXuBuXueStore } from '../composables/useXuBuXueStore';
import type { BaizeExpressionKey, StudyWordEntry } from '../types/models';
import {
  BAIZE_EXPRESSION_LABELS,
  extractDefaultBaizeSprites,
  processCustomTransparentImageFile,
} from '../utils/baizeSpriteEngine';

const emit = defineEmits<{
  (e: 'ask-baize-word', entry: StudyWordEntry): void;
}>();

const study = useXuBuXueStore();

const SPRITE_SIZE = 74;
const SAFE_MARGIN_X = 8;
const SAFE_TOP = 52;
const SAFE_BOTTOM = 64;
const POPOVER_WIDTH = 248;

const containerRef = ref<HTMLElement | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);
const uploadTarget = ref<'universal' | BaizeExpressionKey>('universal');

const defaultSprites = ref<Record<BaizeExpressionKey, string> | null>(null);
const isMenuOpen = ref(false);
const showCustomizePanel = ref(false);
const showBubble = ref(true);
const uploadError = ref('');
const isDragging = ref(false);

const pos = ref<{ x: number; y: number }>({ x: 290, y: 420 });
const bounds = ref<{ width: number; height: number }>({ width: 390, height: 740 });

let resizeObserver: ResizeObserver | null = null;
let bubbleHideTimer: number | null = null;
let dragSession: {
  pointerId: number;
  startX: number;
  startY: number;
  origX: number;
  origY: number;
  moved: boolean;
} | null = null;

const EXPR_KEYS: BaizeExpressionKey[] = ['idle', 'happy', 'encourage', 'proud'];

function getBounds(): { width: number; height: number } {
  const parent = containerRef.value?.parentElement;
  if (!parent) return bounds.value;
  return {
    width: parent.clientWidth || 390,
    height: parent.clientHeight || 740,
  };
}

function clampPos(next: { x: number; y: number }): { x: number; y: number } {
  const b = getBounds();
  bounds.value = b;
  const maxX = Math.max(SAFE_MARGIN_X, b.width - SPRITE_SIZE - SAFE_MARGIN_X);
  const maxY = Math.max(SAFE_TOP, b.height - SPRITE_SIZE - SAFE_BOTTOM);
  return {
    x: Math.round(Math.max(SAFE_MARGIN_X, Math.min(maxX, next.x))),
    y: Math.round(Math.max(SAFE_TOP, Math.min(maxY, next.y))),
  };
}

function initPos() {
  const b = getBounds();
  bounds.value = b;
  const saved = study.baizePrefs.value.pos;
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
    pos.value = clampPos(saved);
  } else {
    pos.value = clampPos({
      x: b.width - SPRITE_SIZE - 10,
      y: Math.round(b.height * 0.64),
    });
  }
}

onMounted(() => {
  void extractDefaultBaizeSprites().then((sprites) => {
    defaultSprites.value = sprites;
  });
  void nextTick().then(initPos);

  const parent = containerRef.value?.parentElement;
  if (parent && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      pos.value = clampPos(pos.value);
    });
    resizeObserver.observe(parent);
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  if (bubbleHideTimer !== null) window.clearTimeout(bubbleHideTimer);
});

watch(
  () => [study.baizeSpeech.value, study.baizeExpression.value],
  () => {
    showBubble.value = true;
    if (bubbleHideTimer !== null) window.clearTimeout(bubbleHideTimer);
    bubbleHideTimer = window.setTimeout(() => {
      showBubble.value = false;
    }, 4500);
  },
  { immediate: true }
);

function resolveSpriteForExpression(expr: BaizeExpressionKey): string {
  const byExpr = study.baizePrefs.value.customByExpr[expr];
  if (byExpr) return byExpr;
  if (study.baizePrefs.value.universalCustomUrl) {
    return study.baizePrefs.value.universalCustomUrl;
  }
  return defaultSprites.value?.[expr] ?? '';
}

const activeSpriteSrc = computed(() =>
  resolveSpriteForExpression(study.baizeExpression.value)
);

const hasAnyCustomImage = computed(
  () =>
    Boolean(study.baizePrefs.value.universalCustomUrl) ||
    EXPR_KEYS.some((k) => Boolean(study.baizePrefs.value.customByExpr[k]))
);

const popoverStyle = computed<Record<string, string>>(() => {
  const { width, height } = bounds.value;
  const openLeft = pos.value.x + SPRITE_SIZE / 2 > width / 2;
  const openAbove = pos.value.y + SPRITE_SIZE / 2 > height * 0.52;

  let absLeft = openLeft
    ? pos.value.x + SPRITE_SIZE - POPOVER_WIDTH
    : pos.value.x;
  absLeft = Math.max(SAFE_MARGIN_X, Math.min(width - POPOVER_WIDTH - SAFE_MARGIN_X, absLeft));

  const relLeft = absLeft - pos.value.x;
  if (openAbove) {
    return {
      left: `${relLeft}px`,
      bottom: `${SPRITE_SIZE + 8}px`,
      width: `${POPOVER_WIDTH}px`,
    };
  }
  return {
    left: `${relLeft}px`,
    top: `${SPRITE_SIZE + 8}px`,
    width: `${POPOVER_WIDTH}px`,
  };
});

const bubbleStyle = computed<Record<string, string>>(() => {
  const openLeft = pos.value.x + SPRITE_SIZE / 2 > bounds.value.width / 2;
  if (openLeft) {
    return {
      right: `${SPRITE_SIZE + 6}px`,
      top: '6px',
    };
  }
  return {
    left: `${SPRITE_SIZE + 6}px`,
    top: '6px',
  };
});

function handlePointerDown(event: PointerEvent) {
  if (event.button !== 0 && event.pointerType === 'mouse') return;
  const target = event.currentTarget as HTMLElement | null;
  target?.setPointerCapture?.(event.pointerId);
  dragSession = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    origX: pos.value.x,
    origY: pos.value.y,
    moved: false,
  };
  isDragging.value = false;
}

function handlePointerMove(event: PointerEvent) {
  if (!dragSession || dragSession.pointerId !== event.pointerId) return;
  const dx = event.clientX - dragSession.startX;
  const dy = event.clientY - dragSession.startY;
  if (!dragSession.moved && Math.hypot(dx, dy) > 5) {
    dragSession.moved = true;
    isDragging.value = true;
    isMenuOpen.value = false;
  }
  if (dragSession.moved) {
    pos.value = clampPos({
      x: dragSession.origX + dx,
      y: dragSession.origY + dy,
    });
  }
}

function handlePointerUp(event: PointerEvent) {
  if (!dragSession || dragSession.pointerId !== event.pointerId) return;
  const target = event.currentTarget as HTMLElement | null;
  if (target?.hasPointerCapture?.(event.pointerId)) {
    target.releasePointerCapture(event.pointerId);
  }
  const moved = dragSession.moved;
  dragSession = null;
  isDragging.value = false;

  if (moved) {
    study.baizePrefs.value.pos = { x: pos.value.x, y: pos.value.y };
  } else {
    isMenuOpen.value = !isMenuOpen.value;
    showBubble.value = false;
  }
}

function triggerUpload(target: 'universal' | BaizeExpressionKey) {
  uploadTarget.value = target;
  uploadError.value = '';
  fileInputRef.value?.click();
}

async function handleImagePicked(event: Event) {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0];
  if (!file) return;

  try {
    const res = await processCustomTransparentImageFile(file);
    if (!res.ok) {
      uploadError.value = res.error;
      return;
    }
    if (uploadTarget.value === 'universal') {
      study.setBaizeUniversalImage(res.dataUrl);
      study.setBaizeReaction('happy', '换上新的通用透明形象啦，好看吗？');
    } else {
      study.setBaizeExpressionImage(uploadTarget.value, res.dataUrl);
      study.setBaizeReaction(
        uploadTarget.value,
        `「${BAIZE_EXPRESSION_LABELS[uploadTarget.value]}」表情换好啦~`
      );
    }
  } finally {
    if (input) input.value = '';
  }
}

function clearSingleExpressionOverride(expr: BaizeExpressionKey) {
  const next = { ...study.baizePrefs.value.customByExpr };
  delete next[expr];
  study.baizePrefs.value.customByExpr = next;
}

function handleAskCurrentWord() {
  const word = study.currentFocusWord.value;
  if (!word) return;
  isMenuOpen.value = false;
  emit('ask-baize-word', word);
}
</script>

<template>
  <div
    ref="containerRef"
    v-show="study.baizePrefs.value.visible"
    class="pointer-events-none absolute inset-0 z-30"
  >
    <input
      ref="fileInputRef"
      type="file"
      accept="image/png,image/webp,image/gif,image/*"
      class="hidden"
      @change="handleImagePicked"
    />

    <!-- Click-away backdrop when panel is open -->
    <div
      v-if="isMenuOpen"
      aria-hidden="true"
      class="pointer-events-auto absolute inset-0 z-0"
      @click="isMenuOpen = false"
    />

    <div
      class="pointer-events-none absolute z-10"
      :style="{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }"
    >
      <!-- Transient Reaction Bubble -->
      <div
        v-if="showBubble && !isMenuOpen && study.baizeSpeech.value"
        class="pointer-events-none absolute max-w-[175px] rounded-2xl border border-[#F0CCD7] bg-[#FFF8FB]/95 px-2.5 py-1.5 text-[11px] leading-snug text-[#6F4352] shadow-sm backdrop-blur-sm"
        :style="bubbleStyle"
      >
        {{ study.baizeSpeech.value }}
      </div>

      <!-- Interactive Panel when Clicking Baize -->
      <div
        v-if="isMenuOpen"
        class="pointer-events-auto absolute rounded-2xl border border-[#F0CCD7] bg-[#FFF9FB]/95 p-3 text-theme-ink shadow-[0_12px_28px_rgba(92,45,62,0.16)] backdrop-blur-md"
        :style="popoverStyle"
        @click.stop
      >
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="text-xs font-semibold text-[#8E4960]">
              白泽 · {{ BAIZE_EXPRESSION_LABELS[study.baizeExpression.value] }}
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭白泽面板"
            class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-[#FCECF1]"
            @click="isMenuOpen = false"
          >
            <X :size="14" />
          </button>
        </div>

        <p class="mt-1.5 rounded-xl bg-[#FDF1F5] px-2.5 py-2 text-[11px] leading-relaxed text-[#6F4352]">
          {{ study.baizeSpeech.value }}
        </p>

        <div class="mt-2.5 space-y-1.5">
          <button
            v-if="study.currentFocusWord.value"
            type="button"
            class="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#E488A5] px-3 text-xs font-medium text-white transition-colors hover:bg-[#D17291]"
            @click="handleAskCurrentWord"
          >
            <Sparkles :size="13" />
            <span class="truncate">
              帮我记「{{ study.currentFocusWord.value.word }}」
            </span>
          </button>

          <div class="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              class="flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-[#EBCAD5] bg-white px-2 text-[11px] font-medium text-[#8E4960] hover:bg-[#FDF1F5]"
              @click="showCustomizePanel = !showCustomizePanel"
            >
              <ImagePlus :size="13" />
              <span>{{ showCustomizePanel ? '收起换图' : '换透明形象' }}</span>
            </button>

            <button
              type="button"
              class="flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-theme-border bg-white px-2 text-[11px] font-medium text-theme-ink-muted hover:text-theme-ink"
              @click="
                study.baizePrefs.value.visible = false;
                isMenuOpen = false;
              "
            >
              <EyeOff :size="13" />
              <span>暂时隐藏</span>
            </button>
          </div>
        </div>

        <!-- Custom Transparent PNG Uploader -->
        <div
          v-if="showCustomizePanel"
          class="mt-2.5 space-y-2 border-t border-[#F0CCD7] pt-2.5"
        >
          <p v-if="uploadError" class="text-[11px] text-[#B44A4A]">
            {{ uploadError }}
          </p>

          <button
            type="button"
            class="flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#DF9EB3] bg-[#FFF5F8] px-2.5 text-[11px] font-medium text-[#8E4960] hover:bg-[#FCEBF0]"
            @click="triggerUpload('universal')"
          >
            <Upload :size="12" />
            <span>
              {{ study.baizePrefs.value.universalCustomUrl ? '更换通用透明图' : '导入 1 张通用透明图' }}
            </span>
          </button>

          <div class="grid grid-cols-2 gap-1.5">
            <div
              v-for="exprKey in EXPR_KEYS"
              :key="exprKey"
              class="flex items-center justify-between gap-1 rounded-xl border border-[#F0CCD7] bg-white px-2 py-1"
            >
              <button
                type="button"
                class="min-w-0 flex-1 truncate text-left text-[11px] font-medium text-[#6F4352] hover:text-[#B34F70]"
                @click="triggerUpload(exprKey)"
              >
                {{ BAIZE_EXPRESSION_LABELS[exprKey] }}
              </button>
              <button
                v-if="study.baizePrefs.value.customByExpr[exprKey]"
                type="button"
                title="清除此表情替换"
                class="shrink-0 text-[10px] text-[#B4534B]"
                @click="clearSingleExpressionOverride(exprKey)"
              >
                <X :size="11" />
              </button>
              <Upload
                v-else
                :size="11"
                class="shrink-0 text-[#B88596] pointer-events-none"
              />
            </div>
          </div>

          <button
            v-if="hasAnyCustomImage"
            type="button"
            class="flex min-h-[30px] w-full items-center justify-center gap-1 rounded-xl bg-theme-surface-muted text-[11px] text-theme-ink-muted hover:text-theme-ink"
            @click="study.resetBaizeCustomImages()"
          >
            <RotateCcw :size="11" />
            <span>恢复默认粉白白泽</span>
          </button>
        </div>
      </div>

      <!-- Transparent Floating Chibi Sprite -->
      <button
        type="button"
        aria-label="学习精灵白泽，可拖动位置，点击展开互动或更换形象"
        class="pointer-events-auto relative flex h-[74px] w-[74px] touch-none select-none items-center justify-center bg-transparent p-0 transition-transform focus-visible:outline-none"
        :class="isDragging ? 'scale-105 cursor-grabbing' : 'cursor-grab hover:scale-105'"
        @pointerdown="handlePointerDown"
        @pointermove="handlePointerMove"
        @pointerup="handlePointerUp"
        @pointercancel="handlePointerUp"
      >
        <img
          v-if="activeSpriteSrc"
          :src="activeSpriteSrc"
          alt="白泽学习精灵"
          draggable="false"
          class="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(128,74,94,0.24)]"
        />
        <span
          v-else
          class="flex h-12 w-12 items-center justify-center rounded-full border border-[#F0CCD7] bg-[#FFF5F8] text-xs font-semibold text-[#9E4F6A] shadow-sm"
        >
          白泽
        </span>
      </button>
    </div>
  </div>
</template>
