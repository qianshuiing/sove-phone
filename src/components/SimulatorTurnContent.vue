<script setup lang="ts">
import { computed } from 'vue';
import {
  parseRichContentForDisplay,
  resolveInteractiveBridgeCommand,
  type InteractiveBridgeCommand,
} from '../utils/interactiveSandboxEngine';
import { classifyNovelLine, type NovelProseLine } from '../utils/simulatorEngine';
import {
  buildScopedStoryStyles,
  sanitizeAndScopeCss,
} from '../utils/storyHtmlRenderer';
import InteractiveHtmlSandbox from './InteractiveHtmlSandbox.vue';

const props = withDefaults(
  defineProps<{
    rawText: string;
    scopeId: string;
    isLightBackdrop: boolean;
    charName?: string;
    userName?: string;
  }>(),
  {
    charName: '角色',
    userName: '我',
  }
);

const emit = defineEmits<{
  (e: 'select-option', optionText: string): void;
  (e: 'bridge-command', cmd: InteractiveBridgeCommand): void;
}>();

const parsed = computed(() => parseRichContentForDisplay(props.rawText, props.scopeId));

const scopedCss = computed(() => {
  const themeId = props.isLightBackdrop ? 'cream_journal' : 'midnight_theater';
  const base = buildScopedStoryStyles(
    props.scopeId,
    themeId,
    parsed.value.scopedStyles
      .map((css) => sanitizeAndScopeCss(css, props.scopeId))
      .filter(Boolean)
  );
  const s = `#${props.scopeId}`;
  const surfaceVars = props.isLightBackdrop
    ? `
${s} {
  --story-bg: rgba(255, 255, 255, 0.78);
  --story-surface: rgba(246, 242, 234, 0.78);
  --story-border: rgba(30, 36, 43, 0.14);
  --story-accent: #2C5282;
  --story-accent-soft: rgba(44, 82, 130, 0.10);
  --story-text: #1E242B;
  --story-muted: #52606D;
}
`
    : `
${s} {
  --story-bg: rgba(15, 19, 28, 0.72);
  --story-surface: rgba(24, 29, 41, 0.72);
  --story-border: rgba(255, 255, 255, 0.14);
  --story-accent: #F6D393;
  --story-accent-soft: rgba(246, 211, 147, 0.13);
  --story-text: #F3F4F6;
  --story-muted: rgba(243, 244, 246, 0.72);
}
`;
  return `${base}\n${surfaceVars}`;
});

function toNovelLines(chunk: string): NovelProseLine[] {
  const lines: NovelProseLine[] = [];
  for (const rawLine of chunk.split(/\r?\n/)) {
    const item = classifyNovelLine(rawLine);
    if (item) lines.push(item);
  }
  return lines;
}

function dispatchCommand(cmd: InteractiveBridgeCommand) {
  emit('bridge-command', cmd);
  if ((cmd.kind === 'option' || cmd.kind === 'send') && cmd.text) {
    emit('select-option', cmd.text);
  }
}

function handleContentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null;
  if (!target) return;

  const cmdEl = target.closest<HTMLElement>(
    '[data-send], [data-say], [data-message], [data-prompt], [data-fill], [data-input], [data-command], [data-slash]'
  );
  if (cmdEl) {
    event.preventDefault();
    event.stopPropagation();
    const rawSlash = cmdEl.getAttribute('data-command') ?? cmdEl.getAttribute('data-slash');
    const rawFill = cmdEl.getAttribute('data-fill') ?? cmdEl.getAttribute('data-input');
    const rawSend =
      cmdEl.getAttribute('data-send') ??
      cmdEl.getAttribute('data-say') ??
      cmdEl.getAttribute('data-message') ??
      cmdEl.getAttribute('data-prompt');
    const fallbackText = (cmdEl.textContent || '').replace(/\s+/g, ' ').trim();
    const cmd =
      rawSlash !== null
        ? resolveInteractiveBridgeCommand({ action: 'slash', command: rawSlash || fallbackText })
        : rawFill !== null
          ? resolveInteractiveBridgeCommand({ action: 'fill', text: rawFill || fallbackText })
          : resolveInteractiveBridgeCommand({ action: 'send', text: rawSend || fallbackText });
    if (cmd) dispatchCommand(cmd);
    return;
  }

  const optionEl = target.closest<HTMLElement>(
    '[data-story-option], [data-option], [data-choice], .story-option, .choice-btn, .mufy-option, .option-btn, .story-options button, .choices button'
  );
  if (optionEl) {
    event.preventDefault();
    event.stopPropagation();
    const rawOption =
      optionEl.dataset.storyOption ||
      optionEl.dataset.option ||
      optionEl.dataset.choice ||
      optionEl.textContent ||
      '';
    const cleanText = rawOption.replace(/\s+/g, ' ').trim();
    if (cleanText) {
      dispatchCommand({ kind: 'option', text: cleanText });
    }
    return;
  }

  const linkEl = target.closest<HTMLAnchorElement>('a');
  if (linkEl) {
    event.preventDefault();
  }

  const toggleTrigger = target.closest<HTMLElement>(
    '[data-toggle], .collapsible-header, .letter-header, .diary-header, .note-header, .panel-header'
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
    class="sim-rich-scope space-y-3 text-[15px] leading-[1.85] tracking-[0.01em]"
    @click="handleContentClick"
    @error.capture="handleMediaError"
  >
    <component :is="'style'" v-text="scopedCss" />

    <template v-for="(seg, idx) in parsed.segments" :key="`${scopeId}_${idx}_${seg.type}`">
      <div v-if="seg.type === 'text'" class="space-y-2.5">
        <template v-for="(line, lIdx) in toNovelLines(seg.content)" :key="`ln_${idx}_${lIdx}`">
          <p
            v-if="line.kind === 'dialog'"
            class="border-l-2 pl-2.5 font-medium"
            :class="
              isLightBackdrop
                ? 'border-[#334E68]/50 text-[#102A43]'
                : 'border-amber-200/55 text-[#FFF8EB]'
            "
          >
            {{ line.text }}
          </p>
          <p
            v-else-if="line.kind === 'think'"
            class="text-[14px] italic leading-[1.8]"
            :class="isLightBackdrop ? 'text-[#485665]' : 'text-white/65'"
          >
            {{ line.text }}
          </p>
          <p
            v-else-if="line.kind === 'em'"
            class="font-semibold"
            :class="isLightBackdrop ? 'text-[#1D3557]' : 'text-amber-200'"
          >
            {{ line.text }}
          </p>
          <p v-else class="break-words">
            {{ line.text }}
          </p>
        </template>
      </div>

      <InteractiveHtmlSandbox
        v-else-if="seg.type === 'sandbox'"
        :raw-html="seg.rawHtml"
        :shared-css="seg.sharedCss"
        :scope-id="seg.id"
        :theme-id="isLightBackdrop ? 'cream_journal' : 'midnight_theater'"
        :is-dark="!isLightBackdrop"
        :char-name="charName"
        :user-name="userName"
        @command="dispatchCommand"
      />

      <div
        v-else
        class="sim-inline-html overflow-x-auto text-[13.5px] leading-relaxed"
        v-html="seg.html"
      />
    </template>
  </div>
</template>
