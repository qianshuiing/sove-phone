<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ArrowLeft, MapPin, X } from 'lucide-vue-next';

import streetImg from '../assets/images/town_street_view_1796061225715.jpg';
import restaurantImg from '../assets/images/town_restaurant_view_1796061226112.jpg';
import storeImg from '../assets/images/town_general_store_view_1796061227698.jpg';
import libraryPostImg from '../assets/images/town_library_post_view_1796061227577.jpg';
import hospitalImg from '../assets/images/town_hospital_view_1796061229237.jpg';
import policeImg from '../assets/images/town_police_view_1796061229379.jpg';

const emit = defineEmits<{
  (e: 'exit'): void;
}>();

type TownSpotId = 'street' | 'restaurant' | 'store' | 'libraryPost' | 'hospital' | 'police';

interface TownSpotSpec {
  id: TownSpotId;
  label: string;
  leftZone: string;
  centerZone: string;
  rightZone: string;
  image: string;
  defaultPan: number;
}

const TOWN_SPOTS: TownSpotSpec[] = [
  {
    id: 'street',
    label: '海港小镇',
    leftZone: '街角商铺与长椅',
    centerZone: '石板镇街与海港广场',
    rightZone: '临海街屋与露天餐座',
    image: streetImg,
    defaultPan: 0.5,
  },
  {
    id: 'restaurant',
    label: '餐厅',
    leftZone: '吧台与咖啡区',
    centerZone: '木桌用餐区',
    rightZone: '临街景窗座',
    image: restaurantImg,
    defaultPan: 0.5,
  },
  {
    id: 'store',
    label: '杂货铺',
    leftZone: '货架干货区',
    centerZone: '收银台与新鲜蔬果',
    rightZone: '采光窗与农具陈列',
    image: storeImg,
    defaultPan: 0.5,
  },
  {
    id: 'libraryPost',
    label: '图书馆与邮局',
    leftZone: '图书书架与阅读区',
    centerZone: '阅览大厅',
    rightZone: '邮政柜台与信件格',
    image: libraryPostImg,
    defaultPan: 0.5,
  },
  {
    id: 'hospital',
    label: '医院',
    leftZone: '挂号与药柜台',
    centerZone: '候诊休息区',
    rightZone: '诊室走廊与海松窗景',
    image: hospitalImg,
    defaultPan: 0.5,
  },
  {
    id: 'police',
    label: '警局',
    leftZone: '值班接待台与海图',
    centerZone: '石拱走廊长椅',
    rightZone: '临街执勤窗边',
    image: policeImg,
    defaultPan: 0.5,
  },
];

const activeSpotId = ref<TownSpotId>('street');
const activeSpot = computed(
  () => TOWN_SPOTS.find((s) => s.id === activeSpotId.value) ?? TOWN_SPOTS[0]
);

const currentPan = ref(activeSpot.value.defaultPan);
const targetPan = ref(activeSpot.value.defaultPan);
const isDragging = ref(false);
const imageLoadFailed = ref(false);
const isLocationMenuOpen = ref(false);

const viewportRef = ref<HTMLDivElement | null>(null);
const viewportSize = ref({ w: 380, h: 680 });

const IMAGE_ASPECT = 16 / 9;

const panGeometry = computed(() => {
  const { w, h } = viewportSize.value;
  const safeH = Math.max(h, 1);
  const safeW = Math.max(w, 1);

  const imgW = Math.round(Math.max(safeH * IMAGE_ASPECT, safeW * 1.55));
  const travel = Math.max(0, imgW - safeW);

  return {
    width: imgW,
    height: Math.round(safeH),
    travel,
  };
});

const panTranslateX = computed(() => -(currentPan.value * panGeometry.value.travel));

const currentFacingLabel = computed(() => {
  const p = currentPan.value;
  const s = activeSpot.value;
  if (p < 0.36) return s.leftZone;
  if (p > 0.64) return s.rightZone;
  return s.centerZone;
});

let dragStartX = 0;
let dragStartPan = 0.5;
let animRafId = 0;
let resizeObserver: ResizeObserver | null = null;

function clampPan(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function stepPanAnimation() {
  const diff = targetPan.value - currentPan.value;
  if (Math.abs(diff) < 0.0008) {
    currentPan.value = targetPan.value;
    animRafId = 0;
    return;
  }
  currentPan.value += diff * 0.18;
  animRafId = window.requestAnimationFrame(stepPanAnimation);
}

function schedulePanAnimation() {
  if (!animRafId) {
    animRafId = window.requestAnimationFrame(stepPanAnimation);
  }
}

function handlePointerDown(e: PointerEvent) {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  isDragging.value = true;
  dragStartX = e.clientX;
  dragStartPan = targetPan.value;
  (e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId);
}

function handlePointerMove(e: PointerEvent) {
  if (!isDragging.value) return;
  const travel = Math.max(panGeometry.value.travel, 180);
  const dx = e.clientX - dragStartX;
  targetPan.value = clampPan(dragStartPan - dx / travel);
  schedulePanAnimation();
}

function handlePointerUp(e: PointerEvent) {
  if (!isDragging.value) return;
  isDragging.value = false;
  (e.currentTarget as HTMLElement)?.releasePointerCapture?.(e.pointerId);
}

function handleWheel(e: WheelEvent) {
  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (Math.abs(delta) < 0.5) return;
  e.preventDefault();
  targetPan.value = clampPan(targetPan.value + delta / 850);
  schedulePanAnimation();
}

function selectSpot(id: TownSpotId, closeMenu = false) {
  if (closeMenu) {
    isLocationMenuOpen.value = false;
  }
  const next = TOWN_SPOTS.find((s) => s.id === id);
  if (!next || activeSpotId.value === id) return;
  imageLoadFailed.value = false;
  activeSpotId.value = id;
  currentPan.value = next.defaultPan;
  targetPan.value = next.defaultPan;
}

function handleTopLeftBack() {
  if (activeSpotId.value !== 'street') {
    selectSpot('street');
  } else {
    emit('exit');
  }
}

onMounted(() => {
  const vp = viewportRef.value;
  if (vp) {
    viewportSize.value = { w: vp.clientWidth, h: vp.clientHeight };
    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        viewportSize.value = {
          w: Math.max(entry.contentRect.width, 1),
          h: Math.max(entry.contentRect.height, 1),
        };
      }
    });
    resizeObserver.observe(vp);
  }
});

onBeforeUnmount(() => {
  if (animRafId) window.cancelAnimationFrame(animRafId);
  resizeObserver?.disconnect();
});
</script>

<template>
  <div class="relative h-full w-full overflow-hidden bg-[#1E2226]">
    <!-- Full-Screen First-Person Draggable Left/Right Town View -->
    <div
      ref="viewportRef"
      class="relative h-full w-full cursor-grab select-none overflow-hidden active:cursor-grabbing"
      style="touch-action: pan-y"
      @pointerdown="handlePointerDown"
      @pointermove="handlePointerMove"
      @pointerup="handlePointerUp"
      @pointercancel="handlePointerUp"
      @wheel="handleWheel"
    >
      <Transition
        mode="out-in"
        enter-active-class="transition-opacity duration-200 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition-opacity duration-150 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div
          v-if="imageLoadFailed"
          :key="`fallback-${activeSpot.id}`"
          class="flex h-full w-full flex-col items-center justify-center bg-[#25292E] px-6 text-center text-white/85"
        >
          <span class="text-sm font-semibold">{{ activeSpot.label }}</span>
          <span class="mt-1 text-xs text-white/60">{{ currentFacingLabel }}</span>
        </div>
        <img
          v-else
          :key="activeSpot.id"
          :src="activeSpot.image"
          :alt="activeSpot.label"
          referrerpolicy="no-referrer"
          draggable="false"
          class="pointer-events-none block max-w-none select-none object-cover object-center will-change-transform"
          :style="{
            width: `${panGeometry.width}px`,
            height: `${panGeometry.height}px`,
            transform: `translate3d(${panTranslateX}px, 0, 0)`,
          }"
          @error="imageLoadFailed = true"
        />
      </Transition>

      <!-- Subtle top contrast scrim -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 via-black/20 to-transparent"
      />

      <!-- Top-Left: Back to Town Street (inside building) or Back to Island (on street) -->
      <div class="absolute left-3 top-2.5 z-20 flex items-center gap-2">
        <button
          type="button"
          class="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/70 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          @pointerdown.stop
          @click="handleTopLeftBack"
        >
          <ArrowLeft :size="15" :stroke-width="2" />
          <span class="whitespace-nowrap">
            {{ activeSpotId === 'street' ? '返回海岛' : '返回镇上街道' }}
          </span>
        </button>

        <button
          v-if="activeSpotId !== 'street'"
          type="button"
          class="inline-flex min-h-[40px] items-center rounded-lg bg-black/45 px-2.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-sm transition-colors hover:bg-black/65 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          @pointerdown.stop
          @click="emit('exit')"
        >
          <span class="whitespace-nowrap">返回海岛</span>
        </button>
      </div>

      <!-- Top-Right: Clickable Area Info (Opens Town Destination Picker) -->
      <button
        type="button"
        aria-label="点击区域信息切换城镇地点"
        class="absolute right-3 top-2.5 z-20 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-black/55 px-2.5 py-1.5 text-right text-white backdrop-blur-sm transition-colors hover:bg-black/70 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        @pointerdown.stop
        @click="isLocationMenuOpen = true"
      >
        <div class="flex flex-col items-end leading-tight">
          <span class="whitespace-nowrap text-xs font-medium">
            {{ activeSpot.label }} · {{ currentFacingLabel }}
          </span>
          <span class="mt-0.5 text-[10px] text-white/75">左右拖动 · 点击切换区域</span>
        </div>
        <MapPin :size="15" :stroke-width="2" class="shrink-0 text-[#FFE5BA]" />
      </button>
    </div>

    <!-- Expanded Town Destinations Modal (Opened from Top-Right Area Info) -->
    <Transition
      enter-active-class="transition-opacity duration-150 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition-opacity duration-120 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="isLocationMenuOpen"
        class="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm"
        @click.self="isLocationMenuOpen = false"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="城镇可前往区域"
          class="flex w-full max-w-[320px] flex-col overflow-hidden rounded-2xl border border-[#CFC8B9] bg-[#EAE6DC] shadow-2xl"
        >
          <div class="flex items-center justify-between border-b border-[#D5CEC0] px-3.5 py-2.5">
            <div class="flex items-center gap-2 text-xs">
              <span class="font-semibold text-[#2A2E33]">海港小镇区域</span>
              <span class="text-[#756E63]">选择前往地点</span>
            </div>
            <button
              type="button"
              aria-label="关闭区域列表"
              class="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#46423B] transition-colors hover:bg-black/10 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
              @click="isLocationMenuOpen = false"
            >
              <X :size="17" :stroke-width="2" />
            </button>
          </div>

          <div class="grid grid-cols-2 gap-2 p-3">
            <button
              v-for="spot in TOWN_SPOTS"
              :key="spot.id"
              type="button"
              class="flex min-h-[44px] items-center justify-center rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6913B]"
              :class="
                activeSpotId === spot.id
                  ? 'bg-[#2A2E33] text-[#FFE5BA] shadow-sm'
                  : 'border border-[#D5CEC0] bg-[#F4F1EA] text-[#3B3832] hover:bg-white active:scale-[0.98]'
              "
              @click="selectSpot(spot.id, true)"
            >
              {{ spot.id === 'street' ? '镇上街道' : spot.label }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>
