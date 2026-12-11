<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { CustomWidgetTemplate } from '../types/models';
import { extractStylesAndSanitizeHtml } from '../utils/storyHtmlRenderer';
import { scopeCssStrictly } from '../utils/themeCssEngine';

const props = defineProps<{
  widget: CustomWidgetTemplate;
  scopeId: string;
}>();

const containerRef = ref<HTMLElement | null>(null);
const innerContentRef = ref<HTMLElement | null>(null);
const imgFailed = ref(false);
const fitScale = ref(1);
const unscaledWidthPx = ref<number | null>(null);

const isFrameless = computed(() =>
  props.widget.frameless ?? Boolean(props.widget.html.trim())
);

const isAutoScale = computed(() => props.widget.autoScale !== false);

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const parsedWidget = computed(() => {
  if (!props.widget.html.trim()) {
    return { html: '', extractedCssList: [] as string[] };
  }
  const hydrated = props.widget.html
    .replace(/\{\{\s*title\s*\}\}/g, escapeText(props.widget.title || props.widget.name))
    .replace(/\{\{\s*subtitle\s*\}\}/g, escapeText(props.widget.subtitle || ''))
    .replace(/\{\{\s*image\s*\}\}/g, escapeText(props.widget.imageUrl || ''));
  return extractStylesAndSanitizeHtml(hydrated);
});

const sanitizedHtml = computed(() => parsedWidget.value.html);

const scopedCss = computed(() => {
  const baseCss = `
#${props.scopeId} {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}
#${props.scopeId} *, #${props.scopeId} *::before, #${props.scopeId} *::after {
  box-sizing: border-box;
}
#${props.scopeId} img {
  max-width: 100%;
}
`;
  const combinedRawCss = [
    ...parsedWidget.value.extractedCssList,
    props.widget.css,
  ]
    .filter((s) => s && s.trim())
    .join('\n');

  const userCss = scopeCssStrictly(combinedRawCss, `#${props.scopeId}`, {
    allowSafeUrls: true,
  });
  return userCss ? `${baseCss}\n${userCss}` : baseCss;
});

function recomputeAutoScale() {
  if (!isAutoScale.value || !sanitizedHtml.value) {
    fitScale.value = 1;
    unscaledWidthPx.value = null;
    return;
  }

  const outer = containerRef.value;
  const inner = innerContentRef.value;
  if (!outer || !inner) return;

  const boxW = outer.clientWidth;
  const boxH = outer.clientHeight;
  if (boxW <= 0 || boxH <= 0) return;

  // Measure at natural width first so Mufy fixed-width widgets can reveal their intrinsic size
  const naturalW = Math.max(boxW, inner.scrollWidth);
  const naturalH = Math.max(boxH, inner.scrollHeight);

  if (naturalW <= boxW + 2 && naturalH <= boxH + 2) {
    fitScale.value = 1;
    unscaledWidthPx.value = null;
    return;
  }

  const nextScale = Math.max(0.32, Math.min(1, boxW / naturalW, boxH / naturalH));
  fitScale.value = Math.round(nextScale * 1000) / 1000;
  unscaledWidthPx.value = Math.round(boxW / nextScale);
}

let resizeObserver: ResizeObserver | null = null;

onMounted(() => {
  void nextTick(recomputeAutoScale);
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      recomputeAutoScale();
    });
    if (containerRef.value) resizeObserver.observe(containerRef.value);
    if (innerContentRef.value) resizeObserver.observe(innerContentRef.value);
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  resizeObserver = null;
});

watch(
  [sanitizedHtml, scopedCss, isAutoScale, isFrameless],
  () => {
    void nextTick(recomputeAutoScale);
  }
);

const scaledContentStyle = computed<Record<string, string>>(() => {
  if (!isAutoScale.value || fitScale.value >= 0.995) {
    return { width: '100%', height: '100%' };
  }
  return {
    width: unscaledWidthPx.value ? `${unscaledWidthPx.value}px` : '100%',
    transform: `scale(${fitScale.value})`,
    transformOrigin: 'top left',
  };
});

function handleImgError(event: Event) {
  const target = event.target as HTMLElement | null;
  if (target && target.tagName === 'IMG') {
    target.setAttribute('style', 'display:none;');
  }
}
</script>

<template>
  <div
    :id="scopeId"
    ref="containerRef"
    class="desktop-widget-card relative h-full w-full overflow-hidden rounded-[22px]"
    :class="
      isFrameless
        ? 'border-0 bg-transparent p-0 shadow-none'
        : 'border border-theme-border bg-theme-surface/95 shadow-[0_6px_18px_rgba(46,58,70,0.08)]'
    "
    @error.capture="handleImgError"
  >
    <component :is="'style'" v-text="scopedCss" />

    <!-- Optional Background / Photo Image if not referenced explicitly inside custom HTML -->
    <img
      v-if="widget.imageUrl && !imgFailed && !widget.html.includes('{{image}}')"
      :src="widget.imageUrl"
      :alt="widget.title || widget.name"
      referrerPolicy="no-referrer"
      class="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
      @error="imgFailed = true"
    />

    <div
      v-if="sanitizedHtml"
      ref="innerContentRef"
      class="relative z-[1]"
      :style="scaledContentStyle"
      v-html="sanitizedHtml"
    />
    <div
      v-else
      class="relative z-[1] flex h-full w-full flex-col justify-between p-3"
    >
      <p class="text-xs font-semibold text-theme-ink truncate">
        {{ widget.title || widget.name }}
      </p>
      <p
        v-if="widget.subtitle"
        class="text-[11px] leading-snug text-theme-ink-muted line-clamp-3 whitespace-pre-wrap"
      >
        {{ widget.subtitle }}
      </p>
    </div>
  </div>
</template>
