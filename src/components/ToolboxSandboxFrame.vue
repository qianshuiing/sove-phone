<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useAppStore } from '../composables/useAppStore';
import type { ToolboxApp } from '../types/models';
import {
  buildToolboxSandboxContextSnapshot,
  buildToolboxSandboxHtml,
  requestToolboxSdkAiAsk,
} from '../utils/toolboxEngine';

const props = defineProps<{
  tool: ToolboxApp;
  resetSeed?: number;
}>();

const store = useAppStore();
const iframeRef = ref<HTMLIFrameElement | null>(null);
const toastText = ref('');
let toastTimer: number | null = null;

// Static session token for the mounted sandbox instance so storage writes don't reload the iframe
const sessionToken = `tb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

// Compute srcdoc ONLY when tool.id, tool.html, tool.updatedAt, resetSeed, or active palette changes
const sandboxSrcdoc = computed(() => {
  void props.resetSeed;
  void props.tool.updatedAt;
  const initialStorage = { ...store.getToolboxAppStorage(props.tool.id) };
  const contextSnapshot = buildToolboxSandboxContextSnapshot({
    characters: store.characters.value,
    timeSettings: store.timeSettings.value,
  });
  return buildToolboxSandboxHtml({
    tool: props.tool,
    palette: store.activeThemePalette.value,
    initialStorage,
    contextSnapshot,
    sessionToken,
  });
});

function showToast(message: string) {
  toastText.value = message;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastText.value = '';
  }, 2200);
}

async function handleBridgeMessage(event: MessageEvent) {
  const frameWin = iframeRef.value?.contentWindow;
  if (!frameWin || event.source !== frameWin) return;
  const data = event.data as Record<string, unknown> | null;
  if (!data || data.__mpBridge !== true || data.sessionToken !== sessionToken) return;

  const type = data.type;
  if (type === 'storage:set' && typeof data.key === 'string') {
    store.setToolboxAppStorageKey(
      props.tool.id,
      data.key,
      typeof data.value === 'string' ? data.value : String(data.value ?? '')
    );
    return;
  }

  if (type === 'storage:remove' && typeof data.key === 'string') {
    store.removeToolboxAppStorageKey(props.tool.id, data.key);
    return;
  }

  if (type === 'toast' && typeof data.message === 'string') {
    if (data.message.trim()) showToast(data.message.trim());
    return;
  }

  if (type === 'ai:ask' && typeof data.requestId === 'string') {
    const prompt = typeof data.prompt === 'string' ? data.prompt : '';
    const systemPrompt = typeof data.systemPrompt === 'string' ? data.systemPrompt : '';
    const res = await requestToolboxSdkAiAsk({
      prompt,
      systemPrompt,
      settings: store.aiSettings.value,
      profile: store.activeChatApiProfile.value,
    });
    iframeRef.value?.contentWindow?.postMessage(
      {
        __mpBridge: true,
        sessionToken,
        type: 'ai:result',
        requestId: data.requestId,
        ok: res.ok,
        text: res.ok ? res.text : '',
        error: res.ok ? '' : res.error,
      },
      '*'
    );
  }
}

onMounted(() => {
  window.addEventListener('message', handleBridgeMessage);
});

onBeforeUnmount(() => {
  window.removeEventListener('message', handleBridgeMessage);
  if (toastTimer !== null) window.clearTimeout(toastTimer);
});
</script>

<template>
  <div class="relative h-full w-full overflow-hidden bg-theme-bg">
    <iframe
      ref="iframeRef"
      :title="tool.name"
      sandbox="allow-scripts"
      :srcdoc="sandboxSrcdoc"
      class="h-full w-full border-0 bg-theme-bg"
    />

    <div
      v-if="toastText"
      class="pointer-events-none absolute bottom-16 left-1/2 z-20 -translate-x-1/2 rounded-xl bg-theme-ink/90 px-3.5 py-2 text-xs font-medium text-theme-bg shadow-md"
    >
      {{ toastText }}
    </div>
  </div>
</template>
