<script setup lang="ts">
import { computed } from 'vue';
import type { StoryUiThemeId } from '../types/models';
import {
  parseRichContentForDisplay,
  resolveInteractiveBridgeCommand,
  type InteractiveBridgeCommand,
} from '../utils/interactiveSandboxEngine';
import { stripStatusBarBlocks } from '../utils/mufyStatusEngine';
import {
  buildScopedStoryStyles,
  sanitizeAndScopeCss,
  type StoryThemePalette,
} from '../utils/storyHtmlRenderer';
import InteractiveHtmlSandbox from './InteractiveHtmlSandbox.vue';

const props = withDefaults(
  defineProps<{
    rawContent: string;
    scopeId: string;
    themeId: StoryUiThemeId;
    customPalette?: Partial<StoryThemePalette>;
    charName?: string;
    userName?: string;
    renderVersion?: number;
    hideStatusBar?: boolean;
    dialogueHighlight?: boolean;
    quoteColor?: string;
    italicsColor?: string;
  }>(),
  {
    customPalette: undefined,
    charName: 'TA',
    userName: '我',
    renderVersion: 0,
    hideStatusBar: true,
    dialogueHighlight: true,
    quoteColor: '',
    italicsColor: '',
  }
);

const emit = defineEmits<{
  (e: 'select-option', optionText: string): void;
  (e: 'bridge-command', cmd: InteractiveBridgeCommand): void;
}>();

interface ProseToken {
  kind: 'plain' | 'dialogue' | 'narration';
  text: string;
}

interface ProseBlock {
  kind: 'divider' | 'paragraph';
  tokens: ProseToken[];
}

function tokenizeLineToTokens(line: string, enableHighlight: boolean): ProseToken[] {
  if (!enableHighlight) {
    return [{ kind: 'plain', text: line }];
  }

  const tokens: ProseToken[] = [];
  const pattern =
    /(“[^”\n]+”|「[^」\n]+」|『[^』\n]+』|"[^"\n]+"|（[^）\n]+）|\([^)\n]+\)|\*[^*\n]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ kind: 'plain', text: line.slice(lastIdx, match.index) });
    }
    const piece = match[0];
    const isDialogue =
      piece.startsWith('“') ||
      piece.startsWith('「') ||
      piece.startsWith('『') ||
      piece.startsWith('"');
    tokens.push({
      kind: isDialogue ? 'dialogue' : 'narration',
      text: piece,
    });
    lastIdx = match.index + piece.length;
  }

  if (lastIdx < line.length) {
    tokens.push({ kind: 'plain', text: line.slice(lastIdx) });
  }

  return tokens.length > 0 ? tokens : [{ kind: 'plain', text: line }];
}

function tokenizeProse(rawText: string, enableHighlight: boolean): ProseBlock[] {
  const lines = rawText.split(/\r?\n/);
  const blocks: ProseBlock[] = [];
  let paragraphLines: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    const joined = paragraphLines.join('\n');
    blocks.push({
      kind: 'paragraph',
      tokens: tokenizeLineToTokens(joined, enableHighlight),
    });
    paragraphLines = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (enableHighlight && /^(?:[-*_]{3,}|[—·]{3,})$/.test(trimmed)) {
      flushParagraph();
      blocks.push({ kind: 'divider', tokens: [] });
    } else {
      paragraphLines.push(line);
    }
  }
  flushParagraph();
  return blocks;
}

const effectiveContent = computed(() => {
  void props.renderVersion;
  return props.hideStatusBar ? stripStatusBarBlocks(props.rawContent) : props.rawContent;
});

const parsed = computed(() => {
  void props.renderVersion;
  return parseRichContentForDisplay(effectiveContent.value, props.scopeId);
});

const scopedStyleSheet = computed(() =>
  buildScopedStoryStyles(
    props.scopeId,
    props.themeId,
    parsed.value.scopedStyles
      .map((css) => sanitizeAndScopeCss(css, props.scopeId))
      .filter(Boolean)
  )
);

function dispatchCommand(cmd: InteractiveBridgeCommand) {
  emit('bridge-command', cmd);
  if ((cmd.kind === 'option' || cmd.kind === 'send') && cmd.text) {
    emit('select-option', cmd.text);
  }
}

function handleSandboxCommand(cmd: InteractiveBridgeCommand) {
  dispatchCommand(cmd);
}

function handleContainerClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null;
  if (!target) return;

  // 1. Declarative command bridge attributes (data-send / data-fill / data-command)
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

  // 2. Controlled Story Option Trigger
  const optionEl = target.closest<HTMLElement>(
    '[data-story-option], [data-option], [data-choice], .story-option, .choice-btn, .mufy-option, .option-btn, .story-options button, .choices button, .story-options a, .choices a'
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

  // 3. Prevent accidental navigation on arbitrary <a> tags
  const linkEl = target.closest<HTMLAnchorElement>('a');
  if (linkEl) {
    event.preventDefault();
  }

  // 4. Controlled Collapse / Expand for letters, notes, diaries, status panels
  const summaryEl = target.closest<HTMLElement>('summary');
  if (summaryEl) {
    event.stopPropagation();
  }

  const toggleTrigger = target.closest<HTMLElement>(
    '[data-toggle], .collapsible-header, .letter-header, .diary-header, .note-header, .panel-header, .letter-title, .diary-title, .note-title'
  );
  if (toggleTrigger) {
    event.stopPropagation();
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
      <div v-if="seg.type === 'text'" class="space-y-2">
        <template
          v-for="(block, bIdx) in tokenizeProse(seg.content, props.dialogueHighlight)"
          :key="`${idx}_${bIdx}`"
        >
          <div v-if="block.kind === 'divider'" class="story-scene-divider">
            <span>✦</span>
          </div>
          <p
            v-else
            class="whitespace-pre-wrap text-[14px] leading-[1.85] tracking-[0.01em]"
          >
            <span
              v-for="(tok, tIdx) in block.tokens"
              :key="`${idx}_${bIdx}_${tIdx}`"
              :class="
                tok.kind === 'dialogue'
                  ? 'story-dialogue'
                  : tok.kind === 'narration'
                    ? 'story-narration'
                    : ''
              "
              :style="
                tok.kind === 'dialogue' && props.quoteColor
                  ? { color: props.quoteColor }
                  : tok.kind === 'narration' && props.italicsColor
                    ? { color: props.italicsColor }
                    : undefined
              "
              >{{ tok.text }}</span
            >
          </p>
        </template>
      </div>
      <InteractiveHtmlSandbox
        v-else-if="seg.type === 'sandbox'"
        :raw-html="seg.rawHtml"
        :shared-css="seg.sharedCss"
        :scope-id="seg.id"
        :theme-id="themeId"
        :custom-palette="customPalette"
        :char-name="charName"
        :user-name="userName"
        :render-version="renderVersion"
        @command="handleSandboxCommand"
      />
      <div
        v-else
        class="story-html-block"
        v-html="seg.html"
      />
    </template>
  </div>
</template>
