<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  Disc3,
  Maximize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  X,
} from 'lucide-vue-next';
import { useMusicPlayer } from '../composables/useMusicPlayer';

const emit = defineEmits<{
  (e: 'open-player'): void;
}>();

const BALL_SIZE = 46;
const SAFE_MARGIN_X = 10;
const SAFE_TOP = 38;
const SAFE_BOTTOM = 62;
const POPOVER_WIDTH = 226;

const player = useMusicPlayer();

const containerRef = ref<HTMLElement | null>(null);
const isExpanded = ref(false);
const isDragging = ref(false);
const pos = ref<{ x: number; y: number }>({ x: 320, y: 420 });
const parentSize = ref<{ width: number; height: number }>({ width: 390, height: 760 });

let resizeObserver: ResizeObserver | null = null;
let dragSession: {
  pointerId: number;
  startX: number;
  startY: number;
  origX: number;
  origY: number;
  moved: boolean;
} | null = null;

const isVisible = computed(
  () =>
    player.hasActiveSession.value &&
    !player.isPlayerViewVisible.value &&
    Boolean(player.currentTrack.value)
);

function getParentBounds(): { width: number; height: number } {
  const parent = containerRef.value?.parentElement;
  if (!parent) return parentSize.value;
  return {
    width: parent.clientWidth || 390,
    height: parent.clientHeight || 760,
  };
}

function clampPosition(next: { x: number; y: number }): { x: number; y: number } {
  const bounds = getParentBounds();
  parentSize.value = bounds;
  const maxX = Math.max(SAFE_MARGIN_X, bounds.width - BALL_SIZE - SAFE_MARGIN_X);
  const maxY = Math.max(SAFE_TOP, bounds.height - BALL_SIZE - SAFE_BOTTOM);
  return {
    x: Math.round(Math.max(SAFE_MARGIN_X, Math.min(maxX, next.x))),
    y: Math.round(Math.max(SAFE_TOP, Math.min(maxY, next.y))),
  };
}

function syncInitialPosition() {
  const bounds = getParentBounds();
  parentSize.value = bounds;
  const saved = player.ballPosition.value;
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
    pos.value = clampPosition(saved);
  } else {
    pos.value = clampPosition({
      x: bounds.width - BALL_SIZE - SAFE_MARGIN_X,
      y: Math.round(bounds.height * 0.62),
    });
  }
}

watch(
  isVisible,
  async (visible) => {
    if (!visible) {
      isExpanded.value = false;
      return;
    }
    await nextTick();
    syncInitialPosition();
  },
  { immediate: true }
);

onMounted(() => {
  syncInitialPosition();
  const parent = containerRef.value?.parentElement;
  if (parent && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      pos.value = clampPosition(pos.value);
    });
    resizeObserver.observe(parent);
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
});

const popoverStyle = computed<Record<string, string>>(() => {
  const { width, height } = parentSize.value;
  const openOnLeft = pos.value.x + BALL_SIZE / 2 > width / 2;
  const openAbove = pos.value.y + BALL_SIZE / 2 > height * 0.56;

  let left = openOnLeft ? pos.value.x + BALL_SIZE - POPOVER_WIDTH : pos.value.x;
  left = Math.max(SAFE_MARGIN_X, Math.min(width - POPOVER_WIDTH - SAFE_MARGIN_X, left));

  const relativeLeft = left - pos.value.x;
  if (openAbove) {
    return {
      left: `${relativeLeft}px`,
      bottom: `${BALL_SIZE + 8}px`,
      width: `${POPOVER_WIDTH}px`,
    };
  }
  return {
    left: `${relativeLeft}px`,
    top: `${BALL_SIZE + 8}px`,
    width: `${POPOVER_WIDTH}px`,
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
    isExpanded.value = false;
  }
  if (dragSession.moved) {
    pos.value = clampPosition({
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
  const wasMoved = dragSession.moved;
  dragSession = null;
  isDragging.value = false;

  if (wasMoved) {
    player.setBallPosition(pos.value);
  } else {
    isExpanded.value = !isExpanded.value;
  }
}

function handleOpenPlayer() {
  isExpanded.value = false;
  emit('open-player');
}

function handleStopAndClose() {
  isExpanded.value = false;
  player.stopAndDismissSession();
}
</script>

<template>
  <div
    ref="containerRef"
    v-show="isVisible"
    class="pointer-events-none absolute inset-0 z-40"
  >
    <!-- Click-away backdrop inside phone shell when mini controller is expanded -->
    <div
      v-if="isExpanded"
      aria-hidden="true"
      class="pointer-events-auto absolute inset-0 z-0"
      @click="isExpanded = false"
    />

    <!-- Draggable Floating Ball + Mini Control Popover -->
    <div
      class="pointer-events-none absolute z-10"
      :style="{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
      }"
    >
      <!-- Expanded Mini Control Card -->
      <div
        v-if="isExpanded && player.currentTrack.value"
        class="pointer-events-auto absolute rounded-2xl border border-theme-border bg-theme-bg/95 p-3 shadow-[0_12px_28px_rgba(46,58,70,0.16)] backdrop-blur-md"
        :style="popoverStyle"
        @click.stop
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0 flex-1">
            <p class="truncate text-xs font-semibold text-theme-ink">
              {{ player.currentTrack.value.title }}
            </p>
            <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted">
              {{ player.isPlaying.value ? '正在播放' : '已暂停' }}
              <template v-if="player.currentTrack.value.artist">
                <span aria-hidden="true"> · </span>
                <span>{{ player.currentTrack.value.artist }}</span>
              </template>
            </p>
          </div>
          <button
            type="button"
            aria-label="收起悬浮面板"
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-surface hover:text-theme-ink"
            @click="isExpanded = false"
          >
            <X :size="14" />
          </button>
        </div>

        <div class="mt-2.5 flex items-center justify-center gap-2">
          <button
            type="button"
            aria-label="上一首"
            class="flex h-9 w-9 items-center justify-center rounded-xl border border-theme-border bg-theme-surface text-theme-ink hover:bg-theme-tint-hover active:scale-95"
            @click="player.prevTrack()"
          >
            <SkipBack :size="15" />
          </button>

          <button
            type="button"
            :aria-label="player.isPlaying.value ? '暂停' : '播放'"
            class="flex h-10 w-10 items-center justify-center rounded-xl bg-theme-accent text-theme-on-accent hover:bg-theme-accent-deep active:scale-95"
            @click="player.togglePlayPause()"
          >
            <Pause v-if="player.isPlaying.value" :size="17" />
            <Play v-else :size="17" class="translate-x-0.5" />
          </button>

          <button
            type="button"
            aria-label="下一首"
            class="flex h-9 w-9 items-center justify-center rounded-xl border border-theme-border bg-theme-surface text-theme-ink hover:bg-theme-tint-hover active:scale-95"
            @click="player.nextTrack(false)"
          >
            <SkipForward :size="15" />
          </button>
        </div>

        <div class="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-theme-border/70 pt-2">
          <button
            type="button"
            class="flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-theme-border bg-theme-surface text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
            @click="handleOpenPlayer"
          >
            <Maximize2 :size="12" />
            <span class="whitespace-nowrap">打开播放器</span>
          </button>

          <button
            type="button"
            class="flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-theme-border bg-theme-surface text-[11px] font-medium text-[#B4534B] hover:bg-[#F7ECEA]"
            @click="handleStopAndClose"
          >
            <Square :size="11" />
            <span class="whitespace-nowrap">停止并关闭</span>
          </button>
        </div>
      </div>

      <!-- Circular Draggable Orb -->
      <button
        type="button"
        :aria-label="player.isPlaying.value ? '音乐播放中，点击展开控制或拖动移动' : '音乐已暂停，点击展开控制或拖动移动'"
        :title="player.currentTrack.value?.title || '音乐播放器'"
        class="pointer-events-auto flex h-[46px] w-[46px] touch-none select-none items-center justify-center rounded-full border border-theme-accent/55 bg-theme-bg/95 text-theme-accent-deep shadow-[0_8px_22px_rgba(46,58,70,0.18)] backdrop-blur-md transition-shadow hover:border-theme-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
        :class="isDragging ? 'scale-105 cursor-grabbing shadow-[0_12px_28px_rgba(46,58,70,0.24)]' : 'cursor-grab'"
        @pointerdown="handlePointerDown"
        @pointermove="handlePointerMove"
        @pointerup="handlePointerUp"
        @pointercancel="handlePointerUp"
      >
        <Disc3
          :size="22"
          :stroke-width="2"
          :class="player.isPlaying.value ? 'animate-spin [animation-duration:5s]' : ''"
        />
      </button>
    </div>
  </div>
</template>
