<script setup lang="ts">
import { computed } from 'vue';
import type { StoryUiThemeId } from '../types/models';
import {
  buildScopedStoryStyles,
  parseMixedStoryContent,
} from '../utils/storyHtmlRenderer';

const props = defineProps<{
  rawContent: string;
  scopeId: string;
  themeId: StoryUiThemeId;
  renderVersion?: number;
}>();

const emit = defineEmits<{
  (e: 'select-option', optionText: string): void;
}>();

const parsed = computed(() => {
  // Touch renderVersion so clicking "重渲染" triggers a fresh parse & sanitization pass
  void props.renderVersion;
  return parseMixedStoryContent(props.rawContent, props.scopeId);
});

const scopedStyleSheet = computed(() =>
  buildScopedStoryStyles(
    props.scopeId,
    props.themeId,
    parsed.value.scopedStyles
  )
);

function handleContainerClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null;
  if (!target) return;

  // 1. Controlled Story Option Trigger
  const optionEl = target.closest<HTMLElement>(
    '[data-story-option], [data-option], [data-choice], .story-option, .choice-btn, .story-options button, .choices button, .story-options a, .choices a'
  );
  if (optionEl) {
    event.preventDefault();
    const rawOption =
      optionEl.dataset.storyOption ||
      optionEl.dataset.option ||
      optionEl.dataset.choice ||
      optionEl.textContent ||
      '';
    const cleanText = rawOption.replace(/\s+/g, ' ').trim();
    if (cleanText) {
      emit('select-option', cleanText);
    }
    return;
  }

  // 2. Prevent accidental navigation inside iframe on arbitrary <a> tags
  const linkEl = target.closest<HTMLAnchorElement>('a');
  if (linkEl) {
    event.preventDefault();
  }

  // 3. Controlled Collapse / Expand for letters, notes, diaries, status panels
  const toggleTrigger = target.closest<HTMLElement>(
    '[data-toggle], .collapsible-header, .letter-header, .diary-header, .note-header, .panel-header, .letter-title, .diary-title, .note-title'
  );
  if (toggleTrigger) {
    const card = toggleTrigger.closest<HTMLElement>(
      '.letter-card, .letter-box, .diary-card, .note-card, .memo-card, .status-panel, .collapsible, [data-collapsible]'
    );
    if (card) {
      const collapsed = card.classList.toggle('is-collapsed');
      toggleTrigger.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    }
  }
}

function handleMediaError(event: Event) {
  const target = event.target as HTMLElement | null;
  if (target && target.tagName === 'IMG') {
    target.setAttribute('style', 'display:none;');
  }
}
</script>

<template>
  <div
    :id="scopeId"
    :key="`${scopeId}_${renderVersion ?? 0}`"
    class="story-render-scope space-y-3"
    @click="handleContainerClick"
    @error.capture="handleMediaError"
  >
    <component :is="'style'" v-text="scopedStyleSheet" />

    <template v-for="(seg, idx) in parsed.segments" :key="`${idx}_${seg.type}`">
      <p
        v-if="seg.type === 'text'"
        class="whitespace-pre-wrap text-[14px] leading-[1.82] tracking-[0.01em]"
      >
        {{ seg.content }}
      </p>
      <div
        v-else
        class="story-html-block"
        v-html="seg.html"
      />
    </template>
  </div>
</template>
