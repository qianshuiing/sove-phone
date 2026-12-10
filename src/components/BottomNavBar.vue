<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Home, Trees, Gamepad2 } from 'lucide-vue-next';
import type { BottomNavItem, BottomTabId } from '../types/navigation';

const props = defineProps<{
  activeTab: BottomTabId;
}>();

const emit = defineEmits<{
  (e: 'select', tabId: BottomTabId): void;
}>();

const navItems: BottomNavItem[] = [
  { id: 'home', label: '我的手机' },
  { id: 'island', label: '我的小岛' },
  { id: 'simulator', label: '模拟器' },
];

const isExpanded = ref(false);

const activeItemLabel = computed(
  () => navItems.find((item) => item.id === props.activeTab)?.label ?? '导航'
);

watch(
  () => props.activeTab,
  () => {
    isExpanded.value = false;
  }
);

function handleSelectTab(tabId: BottomTabId) {
  emit('select', tabId);
  isExpanded.value = false;
}
</script>

<template>
  <div class="pointer-events-none flex justify-center px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
    <!-- Click-away overlay inside phone shell when expanded -->
    <div
      v-if="isExpanded"
      aria-hidden="true"
      class="pointer-events-auto fixed inset-0 z-0"
      @click="isExpanded = false"
    />

    <!-- Collapsed Circular Floating Nav Icon (shows current page icon) -->
    <button
      v-if="!isExpanded"
      type="button"
      :aria-label="`展开导航栏（当前：${activeItemLabel}）`"
      :title="activeItemLabel"
      aria-expanded="false"
      class="phone-bottom-nav-circle pointer-events-auto relative z-10 flex h-11 w-11 items-center justify-center rounded-full border border-theme-border bg-theme-bg/95 text-theme-accent-deep shadow-[0_6px_18px_rgba(46,58,70,0.12)] backdrop-blur-md transition-transform duration-150 ease-out hover:bg-theme-tint active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
      @click="isExpanded = true"
    >
      <Home v-if="activeTab === 'home'" :size="20" :stroke-width="2" />
      <Trees v-else-if="activeTab === 'island'" :size="20" :stroke-width="2" />
      <Gamepad2 v-else :size="20" :stroke-width="2" />
    </button>

    <!-- Expanded Full Navigation Bar -->
    <nav
      v-else
      aria-label="底部导航栏"
      class="phone-bottom-nav pointer-events-auto relative z-10 w-full rounded-[24px] border border-theme-border bg-theme-bg/95 p-1.5 shadow-[0_8px_24px_rgba(46,58,70,0.12)] backdrop-blur-md"
    >
      <div class="grid grid-cols-3 items-center gap-1">
        <button
          v-for="item in navItems"
          :key="item.id"
          type="button"
          :aria-current="activeTab === item.id ? 'page' : undefined"
          class="phone-nav-btn group flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-[18px] px-2 py-1 transition-all duration-150 ease-out active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
          :class="
            activeTab === item.id
              ? 'bg-theme-tint text-theme-accent-deep'
              : 'text-theme-ink-muted hover:bg-theme-tint-hover/60 hover:text-theme-ink'
          "
          @click="handleSelectTab(item.id)"
        >
          <Home
            v-if="item.id === 'home'"
            :size="19"
            :stroke-width="activeTab === item.id ? 2.2 : 1.8"
            class="shrink-0 transition-transform duration-150 group-hover:-translate-y-0.5"
          />
          <Trees
            v-else-if="item.id === 'island'"
            :size="19"
            :stroke-width="activeTab === item.id ? 2.2 : 1.8"
            class="shrink-0 transition-transform duration-150 group-hover:-translate-y-0.5"
          />
          <Gamepad2
            v-else
            :size="19"
            :stroke-width="activeTab === item.id ? 2.2 : 1.8"
            class="shrink-0 transition-transform duration-150 group-hover:-translate-y-0.5"
          />

          <span class="whitespace-nowrap shrink-0 text-[11px] font-medium leading-none tracking-wide">
            {{ item.label }}
          </span>
        </button>
      </div>
    </nav>
  </div>
</template>
