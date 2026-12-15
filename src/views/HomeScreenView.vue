<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import {
  Activity,
  Aperture,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  Contact,
  Feather,
  GraduationCap,
  MessageCircle,
  Palette,
  Plus,
  Regex,
  Settings,
  Terminal,
  Trash2,
  VenetianMask,
  Wrench,
  X,
  Zap,
} from 'lucide-vue-next';
import DesktopWidgetCard from '../components/DesktopWidgetCard.vue';
import ToolboxIconGlyph from '../components/ToolboxIconGlyph.vue';
import {
  DESKTOP_COLS,
  DESKTOP_PAGE_CAPACITY,
  DESKTOP_ROWS,
  getDesktopItemSpan,
  useAppStore,
} from '../composables/useAppStore';
import type { CustomWidgetTemplate, DesktopItemRef, ToolboxApp } from '../types/models';
import type { HomeAppId } from '../types/navigation';
import { parseCssColor, resolveGlobalVisual } from '../utils/themeCssEngine';

const emit = defineEmits<{
  (e: 'open-app', appId: HomeAppId): void;
  (e: 'open-tool', toolId: string): void;
}>();

const store = useAppStore();

const APP_LABEL_MAP: Record<HomeAppId, string> = {
  chat: '聊天',
  story: '剧情模式',
  contacts: '通讯录',
  worldbook: '世界书',
  memory: '记忆库',
  mask: '面具',
  theme: '主题美化',
  settings: '设置',
  regex: '正则工坊',
  quickreply: '快捷指令',
  promptlab: '上下文实验',
  toolbox: '工具箱',
  zcode: '工作吧',
  moments: '圈子',
  xubuxue: '学不学',
};

interface GridCellCoord {
  col: number;
  row: number;
  key: string;
}

const GRID_CELL_COORDS: GridCellCoord[] = Array.from(
  { length: DESKTOP_COLS * DESKTOP_ROWS },
  (_, idx) => {
    const col = idx % DESKTOP_COLS;
    const row = Math.floor(idx / DESKTOP_COLS);
    return { col, row, key: `${col}-${row}` };
  }
);

interface DragMetrics {
  stepX: number;
  stepY: number;
}

interface PendingDragState {
  pointerId: number;
  instanceId: string;
  startX: number;
  startY: number;
  origCol: number;
  origRow: number;
  spanW: number;
  spanH: number;
}

interface ActiveDragState extends PendingDragState {
  metrics: DragMetrics;
  renderX: number;
  renderY: number;
  snapCol: number;
  snapRow: number;
}

const currentPageIndex = ref(0);
const isEditing = ref(false);
const selectedInstanceId = ref<string | null>(null);
const feedbackNotice = ref('');
const iconErrorMap = ref<Partial<Record<HomeAppId, boolean>>>({});
const gridRef = ref<HTMLElement | null>(null);

const activeDrag = ref<ActiveDragState | null>(null);
const hoverDropPageIndex = ref<number | null>(null);

const chatUnreadTotal = computed(() =>
  Object.values(store.proactiveUnreadByChar.value).reduce((sum, n) => sum + (n || 0), 0)
);

watch(
  () => store.customAppIcons.value,
  () => {
    iconErrorMap.value = {};
  },
  { deep: true }
);

let pendingDrag: PendingDragState | null = null;
let longPressTimer: number | null = null;
let pressStartX = 0;
let pressStartY = 0;
let suppressNextClick = false;
let noticeTimer: number | null = null;

// Page swipe tracking
let swipeStartX = 0;
let swipeStartY = 0;
let isSwipingTrack = false;

const pages = computed(() => store.desktopPages.value);

watch(
  () => pages.value.length,
  (len) => {
    if (currentPageIndex.value >= len) {
      currentPageIndex.value = Math.max(0, len - 1);
    }
  }
);

const currentPage = computed(() => pages.value[currentPageIndex.value] ?? pages.value[0]);

const currentPageUsedCells = computed(() =>
  currentPage.value ? store.getDesktopPageUsedCells(currentPage.value) : 0
);

const widgetMap = computed(() => {
  const map = new Map<string, CustomWidgetTemplate>();
  for (const tpl of store.customWidgets.value) {
    map.set(tpl.id, tpl);
  }
  return map;
});

const selectedItemContext = computed(() => {
  if (!selectedInstanceId.value || !currentPage.value) return null;
  const item = currentPage.value.items.find(
    (entry) => entry.instanceId === selectedInstanceId.value
  );
  if (!item) return null;
  const span = getItemSpan(item);
  const col = item.col ?? 0;
  const row = item.row ?? 0;
  return {
    item,
    span,
    isAtStart: col === 0 && row === 0,
    isAtEnd: col >= DESKTOP_COLS - span.w && row >= DESKTOP_ROWS - span.h,
  };
});

function showNotice(text: string) {
  feedbackNotice.value = text;
  if (noticeTimer !== null) window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => {
    feedbackNotice.value = '';
  }, 2000);
}

function getWidgetTemplate(item: DesktopItemRef): CustomWidgetTemplate | null {
  if (item.kind !== 'widget' || !item.widgetId) return null;
  return widgetMap.value.get(item.widgetId) ?? null;
}

function getToolboxApp(item: DesktopItemRef): ToolboxApp | null {
  if (item.kind !== 'tool' || !item.toolId) return null;
  return store.toolboxApps.value.find((t) => t.id === item.toolId) ?? null;
}

function getItemSpan(item: DesktopItemRef): { w: number; h: number } {
  return getDesktopItemSpan(item, store.customWidgets.value);
}

function getItemGridStyle(item: DesktopItemRef): Record<string, string | number> {
  const span = getItemSpan(item);
  const col = Math.max(0, Math.min(DESKTOP_COLS - span.w, item.col ?? 0));
  const row = Math.max(0, Math.min(DESKTOP_ROWS - span.h, item.row ?? 0));
  const draggingThis = activeDrag.value?.instanceId === item.instanceId;

  const style: Record<string, string | number> = {
    gridColumn: `${col + 1} / span ${span.w}`,
    gridRow: `${row + 1} / span ${span.h}`,
  };

  if (draggingThis && activeDrag.value) {
    style.transform = `translate3d(${activeDrag.value.renderX}px, ${activeDrag.value.renderY}px, 0) scale(1.04)`;
    style.zIndex = 40;
    style.transition = 'none';
  } else {
    style.transition = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease';
  }

  return style;
}

function getSnapPreviewStyle(): Record<string, string | number> {
  const drag = activeDrag.value;
  if (!drag) return {};
  return {
    gridColumn: `${drag.snapCol + 1} / span ${drag.spanW}`,
    gridRow: `${drag.snapRow + 1} / span ${drag.spanH}`,
  };
}

function getAppLabel(appId?: HomeAppId): string {
  if (!appId) return '';
  return APP_LABEL_MAP[appId] ?? appId;
}

function getAppIconClasses(appId?: HomeAppId): string {
  const iconStyle = store.activeGlobalTheme.value?.visual?.iconStyle ?? 'solid';
  if (iconStyle === 'glass') {
    return 'border-theme-bg/75 bg-theme-surface/68 text-theme-ink backdrop-blur-md shadow-[0_8px_20px_rgba(46,58,70,0.10)]';
  }
  if (iconStyle === 'outline') {
    return 'border-theme-accent/70 bg-theme-bg/85 text-theme-accent-deep shadow-xs';
  }

  switch (appId) {
    case 'chat':
      return 'border-theme-accent-border bg-theme-accent text-theme-on-accent shadow-[0_6px_16px_rgba(46,58,70,0.14)]';
    case 'story':
      return 'border-theme-accent-border bg-theme-accent-deep text-theme-on-accent shadow-[0_6px_16px_rgba(46,58,70,0.14)]';
    case 'contacts':
      return 'border-theme-accent-border bg-theme-accent/85 text-theme-on-accent shadow-[0_6px_16px_rgba(46,58,70,0.12)]';
    case 'worldbook':
      return 'border-theme-border bg-theme-tint text-theme-accent-deep shadow-[0_6px_16px_rgba(46,58,70,0.08)]';
    case 'memory':
      return 'border-theme-border bg-theme-surface-soft text-theme-accent-deep shadow-[0_6px_16px_rgba(46,58,70,0.08)]';
    case 'mask':
      return 'border-theme-accent-border bg-theme-accent-deep/90 text-theme-on-accent shadow-[0_6px_16px_rgba(46,58,70,0.14)]';
    case 'theme':
      return 'border-theme-accent-border bg-theme-accent text-theme-on-accent shadow-[0_6px_16px_rgba(46,58,70,0.14)]';
    case 'regex':
      return 'border-theme-border bg-theme-tint text-theme-accent-deep shadow-[0_6px_16px_rgba(46,58,70,0.08)]';
    case 'quickreply':
      return 'border-theme-accent-border bg-theme-accent/85 text-theme-on-accent shadow-[0_6px_16px_rgba(46,58,70,0.12)]';
    case 'promptlab':
      return 'border-theme-border bg-theme-surface-soft text-theme-accent-deep shadow-[0_6px_16px_rgba(46,58,70,0.08)]';
    case 'toolbox':
      return 'border-theme-accent-border bg-theme-accent text-theme-on-accent shadow-[0_6px_16px_rgba(46,58,70,0.14)]';
    case 'zcode':
      return 'border-theme-border bg-theme-surface text-theme-ink shadow-[0_6px_16px_rgba(46,58,70,0.10)]';
    case 'moments':
      return 'border-theme-accent-border bg-theme-accent text-theme-on-accent shadow-[0_6px_16px_rgba(46,58,70,0.14)]';
    case 'xubuxue':
      return 'border-[#EBC0CF] bg-[#FFF2F6] text-[#9E4A68] shadow-[0_6px_16px_rgba(142,73,96,0.12)]';
    default:
      return 'border-theme-border bg-theme-surface text-theme-accent-deep shadow-[0_6px_16px_rgba(46,58,70,0.08)]';
  }
}

const activeGlobalVisual = computed(() => resolveGlobalVisual(store.activeGlobalTheme.value));

function isColorDarkForContrast(colorStr: string): boolean | null {
  const c = parseCssColor(colorStr);
  if (!c) return null;
  const conv = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * conv(c.r) + 0.7152 * conv(c.g) + 0.0722 * conv(c.b);
  return lum < 0.42;
}

function getDesktopIconFrameStyle(hasCustomPhoto: boolean): Record<string, string> {
  const visual = activeGlobalVisual.value;
  const style: Record<string, string> = {};

  if (visual.iconRadius !== 18) {
    style.borderRadius = `${visual.iconRadius}px`;
  }
  if (visual.iconBorderColor) {
    style.borderColor = visual.iconBorderColor;
  }
  if (visual.iconShadowCss) {
    style.boxShadow = visual.iconShadowCss;
  }

  if (!hasCustomPhoto && visual.iconBgColor) {
    style.background = visual.iconBgColor;
    const parsedBg = parseCssColor(visual.iconBgColor);
    const dark = isColorDarkForContrast(visual.iconBgColor);
    if (dark !== null) {
      style.color = dark ? '#F4F6F9' : store.activeThemePalette.value.accentDeep;
    }
    if ((parsedBg && parsedBg.a < 0.96) || visual.iconStyle === 'glass') {
      style.backdropFilter = 'blur(10px)';
      style.WebkitBackdropFilter = 'blur(10px)';
    }
  }

  return style;
}

function clearLongPressTimer() {
  if (longPressTimer !== null) {
    window.clearTimeout(longPressTimer);
    longPressTimer = null;
  }
}

function measureGridMetrics(): DragMetrics | null {
  const el = gridRef.value;
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  const computedStyle = window.getComputedStyle(el);
  const gapX = Number.parseFloat(computedStyle.columnGap) || 10;
  const gapY = Number.parseFloat(computedStyle.rowGap) || 12;
  const cellW = (rect.width - gapX * (DESKTOP_COLS - 1)) / DESKTOP_COLS;
  const cellH = (rect.height - gapY * (DESKTOP_ROWS - 1)) / DESKTOP_ROWS;
  return {
    stepX: Math.max(1, cellW + gapX),
    stepY: Math.max(1, cellH + gapY),
  };
}

function detectHoverPageDot(clientX: number, clientY: number): number | null {
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const el of elements) {
    const target = el.closest('[data-page-drop-idx]') as HTMLElement | null;
    if (target) {
      const idx = Number.parseInt(target.dataset.pageDropIdx ?? '', 10);
      if (Number.isFinite(idx)) return idx;
    }
  }
  return null;
}

function updateActiveDragPosition(clientX: number, clientY: number) {
  if (!pendingDrag) return;

  const rawDx = clientX - pendingDrag.startX;
  const rawDy = clientY - pendingDrag.startY;

  if (!activeDrag.value) {
    if (Math.hypot(rawDx, rawDy) < 5) return;
    const metrics = measureGridMetrics();
    if (!metrics) return;
    selectedInstanceId.value = pendingDrag.instanceId;
    activeDrag.value = {
      ...pendingDrag,
      metrics,
      renderX: rawDx,
      renderY: rawDy,
      snapCol: pendingDrag.origCol,
      snapRow: pendingDrag.origRow,
    };
  }

  const drag = activeDrag.value;
  const { stepX, stepY } = drag.metrics;
  const floatCol = (drag.origCol * stepX + rawDx) / stepX;
  const floatRow = (drag.origRow * stepY + rawDy) / stepY;

  const snapCol = Math.max(0, Math.min(DESKTOP_COLS - drag.spanW, Math.round(floatCol)));
  const snapRow = Math.max(0, Math.min(DESKTOP_ROWS - drag.spanH, Math.round(floatRow)));

  const snapDx = (snapCol - drag.origCol) * stepX;
  const snapDy = (snapRow - drag.origRow) * stepY;

  // Subtle magnetic pull toward grid cell alignment when near cell center
  const distNorm = Math.hypot(floatCol - snapCol, floatRow - snapRow);
  const magneticRadius = 0.44;
  const maxMagneticPull = 0.28;
  const pull =
    distNorm < magneticRadius ? maxMagneticPull * (1 - distNorm / magneticRadius) : 0;

  drag.snapCol = snapCol;
  drag.snapRow = snapRow;
  drag.renderX = rawDx + (snapDx - rawDx) * pull;
  drag.renderY = rawDy + (snapDy - rawDy) * pull;

  hoverDropPageIndex.value = detectHoverPageDot(clientX, clientY);
}

function detachDragWindowListeners() {
  window.removeEventListener('pointermove', handleGlobalPointerMove);
  window.removeEventListener('pointerup', handleGlobalPointerUp);
  window.removeEventListener('pointercancel', handleGlobalPointerCancel);
}

function handleGlobalPointerMove(event: PointerEvent) {
  if (!pendingDrag || event.pointerId !== pendingDrag.pointerId) return;
  updateActiveDragPosition(event.clientX, event.clientY);
}

function finishPointerDrag(commitDrop: boolean) {
  detachDragWindowListeners();
  const drag = activeDrag.value;
  const droppedPage = hoverDropPageIndex.value;

  pendingDrag = null;
  activeDrag.value = null;
  hoverDropPageIndex.value = null;

  if (!drag) return;

  suppressNextClick = true;
  window.setTimeout(() => {
    suppressNextClick = false;
  }, 160);

  if (!commitDrop) return;

  if (droppedPage !== null && droppedPage !== currentPageIndex.value) {
    const landed = store.moveDesktopItemToPage(
      currentPageIndex.value,
      drag.instanceId,
      droppedPage
    );
    currentPageIndex.value = landed;
    showNotice(`已移至第 ${landed + 1} 页`);
    return;
  }

  const ok = store.placeDesktopItemAtCell(
    currentPageIndex.value,
    drag.instanceId,
    drag.snapCol,
    drag.snapRow
  );
  if (!ok) {
    showNotice('目标位置空间不足');
  }
}

function handleGlobalPointerUp(event: PointerEvent) {
  if (!pendingDrag || event.pointerId !== pendingDrag.pointerId) return;
  finishPointerDrag(true);
}

function handleGlobalPointerCancel(event: PointerEvent) {
  if (!pendingDrag || event.pointerId !== pendingDrag.pointerId) return;
  finishPointerDrag(false);
}

function armItemDrag(event: PointerEvent, item: DesktopItemRef) {
  const span = getItemSpan(item);
  pendingDrag = {
    pointerId: event.pointerId,
    instanceId: item.instanceId,
    startX: event.clientX,
    startY: event.clientY,
    origCol: item.col ?? 0,
    origRow: item.row ?? 0,
    spanW: span.w,
    spanH: span.h,
  };
  detachDragWindowListeners();
  window.addEventListener('pointermove', handleGlobalPointerMove);
  window.addEventListener('pointerup', handleGlobalPointerUp);
  window.addEventListener('pointercancel', handleGlobalPointerCancel);
}

function handleStagePointerDown(event: PointerEvent) {
  if (event.button !== 0 && event.pointerType === 'mouse') return;
  pressStartX = event.clientX;
  pressStartY = event.clientY;
  swipeStartX = event.clientX;
  swipeStartY = event.clientY;
  isSwipingTrack = !isEditing.value;

  if (!isEditing.value) {
    clearLongPressTimer();
    longPressTimer = window.setTimeout(() => {
      isEditing.value = true;
      suppressNextClick = true;
      isSwipingTrack = false;
      window.setTimeout(() => {
        suppressNextClick = false;
      }, 280);
    }, 420);
  }
}

function handleStagePointerMove(event: PointerEvent) {
  const dx = Math.abs(event.clientX - pressStartX);
  const dy = Math.abs(event.clientY - pressStartY);
  if (dx > 8 || dy > 8) {
    clearLongPressTimer();
  }
}

function handleStagePointerUp(event: PointerEvent) {
  clearLongPressTimer();
  if (!isSwipingTrack || isEditing.value) {
    isSwipingTrack = false;
    return;
  }
  isSwipingTrack = false;

  const deltaX = event.clientX - swipeStartX;
  const deltaY = event.clientY - swipeStartY;
  if (Math.abs(deltaX) > 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.3) {
    if (deltaX < 0 && currentPageIndex.value < pages.value.length - 1) {
      currentPageIndex.value += 1;
    } else if (deltaX > 0 && currentPageIndex.value > 0) {
      currentPageIndex.value -= 1;
    }
  }
}

function handleItemPointerDown(event: PointerEvent, item: DesktopItemRef) {
  if (event.button !== 0 && event.pointerType === 'mouse') return;

  if (isEditing.value) {
    armItemDrag(event, item);
    return;
  }

  const pointerId = event.pointerId;
  const startX = event.clientX;
  const startY = event.clientY;
  pressStartX = startX;
  pressStartY = startY;

  clearLongPressTimer();
  longPressTimer = window.setTimeout(() => {
    isEditing.value = true;
    selectedInstanceId.value = item.instanceId;
    suppressNextClick = true;
    isSwipingTrack = false;
    const span = getItemSpan(item);
    pendingDrag = {
      pointerId,
      instanceId: item.instanceId,
      startX,
      startY,
      origCol: item.col ?? 0,
      origRow: item.row ?? 0,
      spanW: span.w,
      spanH: span.h,
    };
    detachDragWindowListeners();
    window.addEventListener('pointermove', handleGlobalPointerMove);
    window.addEventListener('pointerup', handleGlobalPointerUp);
    window.addEventListener('pointercancel', handleGlobalPointerCancel);

    window.setTimeout(() => {
      suppressNextClick = false;
    }, 280);
  }, 420);
}

function handleItemClick(item: DesktopItemRef) {
  if (suppressNextClick) {
    suppressNextClick = false;
    return;
  }

  if (isEditing.value) {
    if (!selectedInstanceId.value) {
      selectedInstanceId.value = item.instanceId;
      return;
    }
    if (selectedInstanceId.value === item.instanceId) {
      selectedInstanceId.value = null;
      return;
    }
    const ok = store.placeDesktopItemAtCell(
      currentPageIndex.value,
      selectedInstanceId.value,
      item.col ?? 0,
      item.row ?? 0
    );
    if (!ok) {
      showNotice('目标位置空间不足');
    }
    return;
  }

  if (item.kind === 'app' && item.appId) {
    emit('open-app', item.appId);
  } else if (item.kind === 'tool' && item.toolId) {
    emit('open-tool', item.toolId);
  }
}

function handleEmptyCellClick(col: number, row: number) {
  if (!isEditing.value || !selectedInstanceId.value || activeDrag.value) return;
  const ok = store.placeDesktopItemAtCell(
    currentPageIndex.value,
    selectedInstanceId.value,
    col,
    row
  );
  if (!ok) {
    showNotice('该位置放不下当前项目');
  }
}

function moveSelectedWithinPage(delta: -1 | 1) {
  const ctx = selectedItemContext.value;
  if (!ctx) return;
  store.stepDesktopItem(currentPageIndex.value, ctx.item.instanceId, delta);
}

function moveSelectedToPage(targetPageIdx: number) {
  const ctx = selectedItemContext.value;
  if (!ctx) return;
  const landed = store.moveDesktopItemToPage(
    currentPageIndex.value,
    ctx.item.instanceId,
    targetPageIdx
  );
  currentPageIndex.value = landed;
  showNotice(`已移至第 ${landed + 1} 页`);
}

function handleCreatePage() {
  const newIdx = store.addDesktopPage();
  currentPageIndex.value = newIdx;
  showNotice(`已新建第 ${newIdx + 1} 页`);
}

function handleDeleteCurrentEmptyPage() {
  if (!currentPage.value || currentPage.value.items.length > 0 || pages.value.length <= 1) {
    return;
  }
  const ok = store.removeEmptyDesktopPage(currentPageIndex.value);
  if (ok) {
    currentPageIndex.value = Math.max(0, currentPageIndex.value - 1);
    showNotice('已删除空白页');
  }
}

function handleRemoveWidget(instanceId: string) {
  store.removeDesktopWidgetInstance(currentPageIndex.value, instanceId);
  if (selectedInstanceId.value === instanceId) {
    selectedInstanceId.value = null;
  }
  showNotice('已从桌面移除小组件');
}

function handleRemoveToolShortcut(instanceId: string) {
  store.removeDesktopToolInstance(currentPageIndex.value, instanceId);
  if (selectedInstanceId.value === instanceId) {
    selectedInstanceId.value = null;
  }
  showNotice('已从桌面移除快捷方式');
}

function exitEditMode() {
  finishPointerDrag(false);
  isEditing.value = false;
  selectedInstanceId.value = null;
}

function enterEditModeFromWidget(item: DesktopItemRef) {
  if (isEditing.value) return;
  isEditing.value = true;
  selectedInstanceId.value = item.instanceId;
  isSwipingTrack = false;
}

function handleWidgetSwipe(deltaX: number) {
  if (isEditing.value) return;
  if (deltaX < 0 && currentPageIndex.value < pages.value.length - 1) {
    currentPageIndex.value += 1;
  } else if (deltaX > 0 && currentPageIndex.value > 0) {
    currentPageIndex.value -= 1;
  }
}

onBeforeUnmount(() => {
  clearLongPressTimer();
  detachDragWindowListeners();
  if (noticeTimer !== null) window.clearTimeout(noticeTimer);
});
</script>

<template>
  <section
    aria-label="我的手机主屏幕"
    class="desktop-stage flex h-full select-none flex-col justify-between px-4 pb-2 pt-1.5 sm:px-5 sm:pt-2"
    @pointerdown="handleStagePointerDown"
    @pointermove="handleStagePointerMove"
    @pointerup="handleStagePointerUp"
    @pointercancel="clearLongPressTimer"
  >
    <!-- Edit mode bar -->
    <div
      v-if="isEditing"
      class="mb-2.5 shrink-0 space-y-2 rounded-2xl border border-theme-border bg-theme-surface/95 px-3 py-2.5 shadow-[0_6px_18px_rgba(46,58,70,0.10)] backdrop-blur-sm"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <p class="text-xs font-semibold text-theme-ink">
            桌面整理模式
          </p>
          <p class="text-[11px] text-theme-ink-muted">
            第 {{ currentPageIndex + 1 }}/{{ pages.length }} 页 · 已用 {{ currentPageUsedCells }}/{{ DESKTOP_PAGE_CAPACITY }} 格
          </p>
        </div>

        <div class="flex shrink-0 items-center gap-1.5">
          <button
            v-if="currentPage && currentPage.items.length === 0 && pages.length > 1"
            type="button"
            class="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-[#E5C9C5] bg-[#FAF0EE] px-2.5 text-[11px] font-medium text-[#A44A42] active:scale-95"
            @click="handleDeleteCurrentEmptyPage"
          >
            <Trash2 :size="12" />
            <span>删空页</span>
          </button>

          <button
            type="button"
            class="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-[11px] font-medium text-theme-accent-deep active:scale-95"
            @click="handleCreatePage"
          >
            <Plus :size="12" />
            <span>新建一页</span>
          </button>

          <button
            type="button"
            class="inline-flex min-h-[32px] items-center gap-1 rounded-xl bg-theme-accent px-3 text-[11px] font-medium text-theme-on-accent active:scale-95"
            @click="exitEditMode"
          >
            <Check :size="12" />
            <span>完成</span>
          </button>
        </div>
      </div>

      <!-- Touch & drag cross-page / reorder controls -->
      <div
        v-if="selectedItemContext"
        class="flex flex-wrap items-center justify-between gap-1.5 border-t border-theme-border pt-2"
      >
        <span class="text-[11px] font-medium text-theme-accent-deep">
          已选：{{
            selectedItemContext.item.kind === 'app'
              ? getAppLabel(selectedItemContext.item.appId)
              : selectedItemContext.item.kind === 'tool'
                ? getToolboxApp(selectedItemContext.item)?.name || '桌面工具'
                : getWidgetTemplate(selectedItemContext.item)?.name || '小组件'
          }}
        </span>

        <div class="flex flex-wrap items-center gap-1">
          <button
            type="button"
            :disabled="selectedItemContext.isAtStart"
            class="inline-flex min-h-[28px] items-center gap-0.5 rounded-lg border border-theme-border bg-theme-bg px-2 text-[11px] text-theme-ink disabled:opacity-40"
            @click="moveSelectedWithinPage(-1)"
          >
            <ArrowLeft :size="11" />
            <span>前移</span>
          </button>
          <button
            type="button"
            :disabled="selectedItemContext.isAtEnd"
            class="inline-flex min-h-[28px] items-center gap-0.5 rounded-lg border border-theme-border bg-theme-bg px-2 text-[11px] text-theme-ink disabled:opacity-40"
            @click="moveSelectedWithinPage(1)"
          >
            <span>后移</span>
            <ArrowRight :size="11" />
          </button>
          <button
            v-if="currentPageIndex > 0"
            type="button"
            class="inline-flex min-h-[28px] items-center gap-0.5 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] text-theme-accent-deep"
            @click="moveSelectedToPage(currentPageIndex - 1)"
          >
            <ChevronLeft :size="11" />
            <span>上一页</span>
          </button>
          <button
            type="button"
            class="inline-flex min-h-[28px] items-center gap-0.5 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] text-theme-accent-deep"
            @click="moveSelectedToPage(currentPageIndex + 1)"
          >
            <span>{{ currentPageIndex + 1 < pages.length ? '下一页' : '移到新页' }}</span>
            <ChevronRight :size="11" />
          </button>
        </div>
      </div>
      <p v-else class="text-[11px] text-theme-ink-muted">
        拖拽图标或小组件自由对齐摆放，也可点选后点空位 / 换页
      </p>
    </div>

    <!-- Brief feedback toast inside desktop -->
    <div
      v-if="feedbackNotice"
      class="mb-2 shrink-0 rounded-xl bg-theme-accent-deep/90 px-3 py-1.5 text-center text-[11px] font-medium text-theme-on-accent"
    >
      {{ feedbackNotice }}
    </div>

    <!-- Desktop grid (4x4 fixed grid supporting free non-sequential placement & magnetic snap) -->
    <div class="relative flex-1 overflow-y-auto overflow-x-hidden py-1">
      <div
        v-if="isEditing || (currentPage && currentPage.items.length > 0)"
        ref="gridRef"
        class="relative h-[372px] sm:h-[404px]"
        :class="isEditing ? 'touch-none' : ''"
      >
        <!-- Edit-mode 4x4 grid slot guides & magnetic snap preview -->
        <div
          v-if="isEditing"
          class="absolute inset-0 z-0 grid grid-cols-4 grid-rows-4 gap-x-2.5 gap-y-3"
        >
          <button
            v-for="cell in GRID_CELL_COORDS"
            :key="cell.key"
            type="button"
            :aria-label="`放置到第 ${cell.row + 1} 行第 ${cell.col + 1} 列`"
            class="rounded-[18px] border border-dashed border-theme-border/60 bg-theme-surface-soft/25 transition-colors hover:border-theme-accent/60 hover:bg-theme-tint/40"
            @click="handleEmptyCellClick(cell.col, cell.row)"
          />
        </div>

        <div
          v-if="isEditing && activeDrag && hoverDropPageIndex === null"
          class="pointer-events-none absolute inset-0 z-[5] grid grid-cols-4 grid-rows-4 gap-x-2.5 gap-y-3"
        >
          <div
            :style="getSnapPreviewStyle()"
            class="rounded-[20px] border-2 border-dashed border-theme-accent bg-theme-accent/18 shadow-[0_0_0_2px_rgba(255,255,255,0.35)_inset] transition-all duration-150 ease-out"
          />
        </div>

        <!-- Placed apps & widgets layer -->
        <div
          class="pointer-events-none relative z-10 grid h-full grid-cols-4 grid-rows-4 gap-x-2.5 gap-y-3"
        >
          <div
            v-for="item in currentPage?.items ?? []"
            :key="item.instanceId"
            :style="getItemGridStyle(item)"
            class="pointer-events-auto relative"
            :class="[
              isEditing ? 'cursor-grab active:cursor-grabbing' : '',
              isEditing && selectedInstanceId === item.instanceId && activeDrag?.instanceId !== item.instanceId
                ? 'ring-2 ring-theme-accent ring-offset-2 ring-offset-transparent rounded-[22px]'
                : '',
              activeDrag?.instanceId === item.instanceId
                ? 'drop-shadow-[0_12px_20px_rgba(46,58,70,0.22)]'
                : '',
            ]"
            @pointerdown="handleItemPointerDown($event, item)"
          >
            <!-- App tile (1x1) -->
            <button
              v-if="item.kind === 'app'"
              type="button"
              class="desktop-app-tile group flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-2xl p-1 text-center transition-transform duration-150 ease-out active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
              @click="handleItemClick(item)"
            >
              <span class="relative inline-flex">
                <span
                  class="desktop-app-icon flex h-13 w-13 items-center justify-center overflow-hidden rounded-[18px] border transition-all duration-150 group-hover:-translate-y-0.5 group-hover:shadow-md sm:h-14 sm:w-14"
                  :class="getAppIconClasses(item.appId)"
                  :style="getDesktopIconFrameStyle(Boolean(item.appId && store.customAppIcons.value[item.appId] && !iconErrorMap[item.appId]))"
                >
                  <img
                    v-if="item.appId && store.customAppIcons.value[item.appId] && !iconErrorMap[item.appId]"
                    :src="store.customAppIcons.value[item.appId]"
                    :alt="getAppLabel(item.appId)"
                    referrerPolicy="no-referrer"
                    draggable="false"
                    class="h-full w-full object-cover"
                    @error="item.appId && (iconErrorMap[item.appId] = true)"
                  />
                  <template v-else>
                    <MessageCircle v-if="item.appId === 'chat'" :size="24" :stroke-width="1.9" />
                    <Feather v-else-if="item.appId === 'story'" :size="24" :stroke-width="1.9" />
                    <Contact v-else-if="item.appId === 'contacts'" :size="24" :stroke-width="1.9" />
                    <BookOpen v-else-if="item.appId === 'worldbook'" :size="24" :stroke-width="1.9" />
                    <Brain v-else-if="item.appId === 'memory'" :size="24" :stroke-width="1.9" />
                    <VenetianMask v-else-if="item.appId === 'mask'" :size="24" :stroke-width="1.9" />
                    <Palette v-else-if="item.appId === 'theme'" :size="24" :stroke-width="1.9" />
                    <Regex v-else-if="item.appId === 'regex'" :size="24" :stroke-width="1.9" />
                    <Zap v-else-if="item.appId === 'quickreply'" :size="24" :stroke-width="1.9" />
                    <Activity v-else-if="item.appId === 'promptlab'" :size="24" :stroke-width="1.9" />
                    <Wrench v-else-if="item.appId === 'toolbox'" :size="24" :stroke-width="1.9" />
                    <Terminal v-else-if="item.appId === 'zcode'" :size="24" :stroke-width="1.9" />
                    <Aperture v-else-if="item.appId === 'moments'" :size="24" :stroke-width="1.9" />
                    <GraduationCap v-else-if="item.appId === 'xubuxue'" :size="24" :stroke-width="1.9" />
                    <Settings v-else :size="24" :stroke-width="1.9" />
                  </template>
                </span>
                <span
                  v-if="item.appId === 'chat' && chatUnreadTotal > 0"
                  class="pointer-events-none absolute -right-1 -top-1 z-20 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-theme-bg bg-[#DC4C42] px-1 text-[10px] font-semibold text-white tabular-nums shadow-xs"
                >
                  {{ chatUnreadTotal > 99 ? '99+' : chatUnreadTotal }}
                </span>
              </span>

              <span class="desktop-app-label max-w-full truncate whitespace-nowrap text-[11px] font-medium text-theme-ink">
                {{ getAppLabel(item.appId) }}
              </span>
            </button>

            <!-- Pinned Toolbox Mini-App Shortcut (1x1) -->
            <div
              v-else-if="item.kind === 'tool'"
              class="relative h-full w-full"
            >
              <button
                type="button"
                class="desktop-app-tile group flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-2xl p-1 text-center transition-transform duration-150 ease-out active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
                @click="handleItemClick(item)"
              >
                <span
                  class="desktop-app-icon flex h-13 w-13 items-center justify-center overflow-hidden rounded-[18px] border border-theme-border bg-theme-tint text-theme-accent-deep shadow-[0_6px_16px_rgba(46,58,70,0.08)] transition-all duration-150 group-hover:-translate-y-0.5 group-hover:shadow-md sm:h-14 sm:w-14"
                  :style="getDesktopIconFrameStyle(false)"
                >
                  <ToolboxIconGlyph
                    :icon-name="getToolboxApp(item)?.iconName ?? 'wrench'"
                    :size="24"
                    :stroke-width="1.9"
                  />
                </span>
                <span class="desktop-app-label max-w-full truncate whitespace-nowrap text-[11px] font-medium text-theme-ink">
                  {{ getToolboxApp(item)?.name || '已删工具' }}
                </span>
              </button>

              <button
                v-if="isEditing"
                type="button"
                aria-label="移出桌面"
                class="absolute -right-1 -top-1 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-[#E5C9C5] bg-[#FAF0EE] text-[#A44A42] shadow-sm active:scale-90"
                @pointerdown.stop
                @click.stop="handleRemoveToolShortcut(item.instanceId)"
              >
                <X :size="12" />
              </button>
            </div>

            <!-- Custom Widget (flexible WxH grid span) -->
            <div
              v-else
              class="relative h-full w-full"
            >
              <DesktopWidgetCard
                v-if="getWidgetTemplate(item)"
                :widget="getWidgetTemplate(item)!"
                :scope-id="`widget_${item.instanceId}`"
                @longpress="enterEditModeFromWidget(item)"
                @swipe="handleWidgetSwipe"
              />
              <div
                v-else
                class="flex h-full w-full items-center justify-center rounded-[22px] border border-dashed border-theme-border bg-theme-surface-soft/80 p-2 text-center text-[11px] text-theme-ink-muted"
              >
                小组件已删除
              </div>

              <!-- Transparent overlay in edit mode so drag/tap/reorder works cleanly over sandboxed iframes -->
              <div
                v-if="isEditing"
                class="absolute inset-0 z-[5] cursor-grab active:cursor-grabbing rounded-[22px]"
                @click="handleItemClick(item)"
              />

              <button
                v-if="isEditing"
                type="button"
                aria-label="移除桌面小组件"
                class="absolute -right-1.5 -top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-[#E5C9C5] bg-[#FAF0EE] text-[#A44A42] shadow-sm active:scale-90"
                @pointerdown.stop
                @click.stop="handleRemoveWidget(item.instanceId)"
              >
                <X :size="12" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Empty desktop page state -->
      <div
        v-else
        class="flex h-full min-h-[240px] flex-col items-center justify-center rounded-3xl border border-dashed border-theme-border bg-theme-bg/50 px-5 text-center"
      >
        <p class="text-sm font-medium text-theme-accent-deep">
          第 {{ currentPageIndex + 1 }} 页还是空的
        </p>
        <p class="mt-1 text-xs leading-relaxed text-theme-ink-muted">
          长按任意应用图标进入整理模式，可将应用或小组件移到这一页，或在「主题美化」里放置小组件
        </p>
      </div>
    </div>

    <!-- Bottom page switcher & indicators -->
    <div class="shrink-0 pb-12 pt-1">
      <div class="flex items-center justify-center gap-2">
        <button
          v-if="pages.length > 1"
          type="button"
          :disabled="currentPageIndex === 0"
          aria-label="上一页桌面"
          :data-page-drop-idx="currentPageIndex > 0 ? currentPageIndex - 1 : undefined"
          class="flex h-6 w-6 items-center justify-center rounded-full text-theme-ink-muted transition hover:bg-theme-tint/70 disabled:opacity-30"
          :class="
            hoverDropPageIndex !== null && hoverDropPageIndex === currentPageIndex - 1
              ? 'bg-theme-accent/25 text-theme-accent-deep scale-110'
              : ''
          "
          @click="currentPageIndex = Math.max(0, currentPageIndex - 1)"
        >
          <ChevronLeft :size="14" />
        </button>

        <div class="flex items-center gap-1.5 rounded-full bg-theme-surface-soft/85 px-2.5 py-1">
          <button
            v-for="(page, idx) in pages"
            :key="page.id"
            type="button"
            :aria-label="`切换到第 ${idx + 1} 页`"
            :data-page-drop-idx="idx"
            class="h-2 rounded-full transition-all duration-150"
            :class="[
              idx === currentPageIndex
                ? 'w-5 bg-theme-accent'
                : 'w-2 bg-theme-border hover:bg-theme-accent/60',
              hoverDropPageIndex === idx ? 'ring-2 ring-theme-accent scale-125' : '',
            ]"
            @click="currentPageIndex = idx"
          />
        </div>

        <button
          v-if="pages.length > 1"
          type="button"
          :disabled="currentPageIndex >= pages.length - 1"
          aria-label="下一页桌面"
          :data-page-drop-idx="currentPageIndex < pages.length - 1 ? currentPageIndex + 1 : undefined"
          class="flex h-6 w-6 items-center justify-center rounded-full text-theme-ink-muted transition hover:bg-theme-tint/70 disabled:opacity-30"
          :class="
            hoverDropPageIndex !== null && hoverDropPageIndex === currentPageIndex + 1
              ? 'bg-theme-accent/25 text-theme-accent-deep scale-110'
              : ''
          "
          @click="currentPageIndex = Math.min(pages.length - 1, currentPageIndex + 1)"
        >
          <ChevronRight :size="14" />
        </button>
      </div>

      <p
        v-if="!isEditing"
        class="mt-1 text-center text-[10px] text-theme-ink-muted"
      >
        长按图标整理桌面 · 左右滑动换页
      </p>
    </div>
  </section>
</template>

