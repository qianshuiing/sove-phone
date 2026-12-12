<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { useAppStore } from '../composables/useAppStore';
import type { CustomWidgetTemplate } from '../types/models';
import { buildDesktopWidgetSandboxHtml } from '../utils/themeCssEngine';

const props = defineProps<{
  widget: CustomWidgetTemplate;
  scopeId: string;
}>();

const emit = defineEmits<{
  (e: 'longpress'): void;
  (e: 'swipe', deltaX: number): void;
}>();

const store = useAppStore();

const isFrameless = computed(() =>
  props.widget.frameless ?? Boolean(props.widget.html.trim() || props.widget.css.trim())
);

const sandboxSrcdoc = computed(() => {
  void props.widget.updatedAt;
  return buildDesktopWidgetSandboxHtml({
    widget: props.widget,
    palette: store.activeThemePalette.value,
    scopeId: props.scopeId,
  });
});

function handleBridgeMessage(event: MessageEvent) {
  const data = event.data as Record<string, unknown> | null;
  if (!data || data.__widgetBridge !== true || data.scopeId !== props.scopeId) return;

  if (data.type === 'longpress') {
    emit('longpress');
  } else if (data.type === 'swipe' && typeof data.deltaX === 'number') {
    emit('swipe', data.deltaX);
  }
}

onMounted(() => {
  window.addEventListener('message', handleBridgeMessage);
});

onBeforeUnmount(() => {
  window.removeEventListener('message', handleBridgeMessage);
});
</script>

<template>
  <div
    :id="scopeId"
    class="desktop-widget-card relative h-full w-full overflow-hidden rounded-[22px]"
    :class="
      isFrameless
        ? 'border-0 bg-transparent p-0 shadow-none'
        : 'border border-theme-border bg-theme-surface/95 shadow-[0_6px_18px_rgba(46,58,70,0.08)]'
    "
  >
    <iframe
      :title="widget.name || widget.title || '桌面小组件'"
      sandbox="allow-scripts"
      allowtransparency="true"
      :srcdoc="sandboxSrcdoc"
      class="block h-full w-full border-0 bg-transparent"
    />
  </div>
</template>
