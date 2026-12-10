<script setup lang="ts">
import { computed, ref } from 'vue';
import type { CustomWidgetTemplate } from '../types/models';
import { sanitizeHtmlFragment } from '../utils/storyHtmlRenderer';
import { scopeCssStrictly } from '../utils/themeCssEngine';

const props = defineProps<{
  widget: CustomWidgetTemplate;
  scopeId: string;
}>();

const imgFailed = ref(false);

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const sanitizedHtml = computed(() => {
  if (!props.widget.html.trim()) return '';
  const hydrated = props.widget.html
    .replace(/\{\{\s*title\s*\}\}/g, escapeText(props.widget.title || props.widget.name))
    .replace(/\{\{\s*subtitle\s*\}\}/g, escapeText(props.widget.subtitle || ''))
    .replace(/\{\{\s*image\s*\}\}/g, escapeText(props.widget.imageUrl || ''));
  return sanitizeHtmlFragment(hydrated);
});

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
  max-width: 100%;
}
`;
  const userCss = scopeCssStrictly(props.widget.css, `#${props.scopeId}`, {
    allowSafeUrls: true,
  });
  return userCss ? `${baseCss}\n${userCss}` : baseCss;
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
    class="desktop-widget-card relative h-full w-full overflow-hidden rounded-[22px] border border-theme-border bg-theme-surface/95 shadow-[0_6px_18px_rgba(46,58,70,0.08)]"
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
      class="relative z-[1] h-full w-full"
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
