<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { StoryUiThemeId } from '../types/models';
import {
  buildInteractiveCardSandboxHtml,
  resolveInteractiveBridgeCommand,
  resolveSandboxPalette,
  type InteractiveBridgeCommand,
} from '../utils/interactiveSandboxEngine';
import type { StoryThemePalette } from '../utils/storyHtmlRenderer';

const props = withDefaults(
  defineProps<{
    rawHtml: string;
    sharedCss?: string;
    scopeId: string;
    themeId?: StoryUiThemeId;
    customPalette?: Partial<StoryThemePalette>;
    isDark?: boolean;
    charName?: string;
    userName?: string;
    renderVersion?: number;
  }>(),
  {
    sharedCss: '',
    themeId: 'cream_journal',
    customPalette: undefined,
    isDark: false,
    charName: 'TA',
    userName: '我',
    renderVersion: 0,
  }
);

const emit = defineEmits<{
  (e: 'command', cmd: InteractiveBridgeCommand): void;
}>();

const iframeRef = ref<HTMLIFrameElement | null>(null);
const frameHeight = ref(120);
const localToast = ref('');
let toastTimer: number | null = null;

// Non-reactive snapshot for interactive card local state (avoids reloading iframe on state writes)
const cardMemoryStorage: Record<string, string> = {};
const bridgeToken = `mpc_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

const palette = computed<StoryThemePalette>(() =>
  resolveSandboxPalette({
    themeId: props.themeId,
    customPalette: props.customPalette,
    isDark: props.isDark,
  })
);

const sandboxSrcdoc = computed(() => {
  void props.renderVersion;
  return buildInteractiveCardSandboxHtml({
    rawHtml: props.rawHtml,
    sharedCss: props.sharedCss,
    bridgeToken,
    palette: palette.value,
    charName: props.charName,
    userName: props.userName,
    initialStorage: { ...cardMemoryStorage },
  });
});

function showLocalToast(msg: string) {
  localToast.value = msg;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    localToast.value = '';
  }, 2400);
}

function handleWindowMessage(event: MessageEvent) {
  const frameWin = iframeRef.value?.contentWindow;
  if (!frameWin || event.source !== frameWin) return;

  const data = event.data as Record<string, unknown> | null;
  if (!data || data.__mpCardBridge !== true || data.token !== bridgeToken) return;

  if (data.type === 'resize' && typeof data.height === 'number' && Number.isFinite(data.height)) {
    const clamped = Math.max(44, Math.min(2200, Math.ceil(data.height)));
    frameHeight.value = clamped;
    return;
  }

  if (data.type === 'storage:set' && typeof data.key === 'string') {
    const cleanKey = data.key.slice(0, 120);
    if (cleanKey && (Object.keys(cardMemoryStorage).length < 48 || cleanKey in cardMemoryStorage)) {
      cardMemoryStorage[cleanKey] =
        typeof data.value === 'string' ? data.value.slice(0, 4000) : String(data.value ?? '');
    }
    return;
  }

  if (data.type === 'storage:remove' && typeof data.key === 'string') {
    delete cardMemoryStorage[data.key];
    return;
  }

  if (data.type === 'command') {
    const cmd = resolveInteractiveBridgeCommand({
      action: data.action,
      text: data.text,
      command: data.command,
    });
    if (!cmd) return;
    if (cmd.kind === 'toast') {
      showLocalToast(cmd.text);
    }
    emit('command', cmd);
  }
}

onMounted(() => {
  window.addEventListener('message', handleWindowMessage);
});

onBeforeUnmount(() => {
  window.removeEventListener('message', handleWindowMessage);
  if (toastTimer !== null) window.clearTimeout(toastTimer);
});
</script>

<template>
  <div
    :id="`${scopeId}-sandbox-wrap`"
    class="relative w-full overflow-hidden rounded-xl"
    @click.stop
  >
    <iframe
      ref="iframeRef"
      :title="`互动卡片 ${scopeId}`"
      sandbox="allow-scripts"
      allowtransparency="true"
      :srcdoc="sandboxSrcdoc"
      :style="{ height: `${frameHeight}px` }"
      class="block w-full border-0 bg-transparent transition-[height] duration-150 ease-out"
    />

    <div
      v-if="localToast"
      class="pointer-events-none absolute bottom-2 left-1/2 z-20 -translate-x-1/2 rounded-lg bg-black/80 px-3 py-1.5 text-[11px] font-medium text-white shadow-sm whitespace-nowrap"
    >
      {{ localToast }}
    </div>
  </div>
</template>
