<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { AlertTriangle, X } from 'lucide-vue-next';
import PhoneStatusBar from './components/PhoneStatusBar.vue';
import BottomNavBar from './components/BottomNavBar.vue';
import MistSplashScreen from './components/MistSplashScreen.vue';
import RainGlassSplashScreen from './components/RainGlassSplashScreen.vue';
import BrandBadgeSplashScreen from './components/BrandBadgeSplashScreen.vue';
import { getBrandIconOption } from './utils/brandIcons';
import HomeScreenView from './views/HomeScreenView.vue';
import ChatAppView from './views/ChatAppView.vue';
import StoryModeAppView from './views/StoryModeAppView.vue';
import ContactsAppView from './views/ContactsAppView.vue';
import WorldBookAppView from './views/WorldBookAppView.vue';
import MemoryBankAppView from './views/MemoryBankAppView.vue';
import Personas from './views/Personas.vue';
import ThemeAppView from './views/ThemeAppView.vue';
import SettingsAppView from './views/SettingsAppView.vue';
import RegexWorkshopAppView from './views/RegexWorkshopAppView.vue';
import QuickReplyAppView from './views/QuickReplyAppView.vue';
import PromptLabAppView from './views/PromptLabAppView.vue';
import Toolbox from './components/Toolbox.vue';
import ZCodeAppView from './views/ZCodeAppView.vue';
import MomentsAppView from './views/MomentsAppView.vue';
import IslandView from './views/IslandView.vue';
import SimulatorView from './views/SimulatorView.vue';
import XuBuXueAppView from './views/XuBuXueAppView.vue';
import FloatingMusicBall from './components/FloatingMusicBall.vue';
import { useAppStore } from './composables/useAppStore';
import {
  BUILTIN_MUSIC_PLAYER_TOOL_ID,
  createDefaultMusicPlayerTool,
} from './utils/toolboxEngine';
import {
  isSafeCssGradient,
  isSafeMediaUrl,
  mapSillyTavernSelectorsForGlobal,
  resolveGlobalVisual,
  scopeCssStrictly,
} from './utils/themeCssEngine';
import type { BottomTabId, HomeAppId } from './types/navigation';

const store = useAppStore();

const activeTab = ref<BottomTabId>('home');
const activeApp = ref<HomeAppId | null>(null);
const activeToolId = ref<string | null>(null);
const showSplash = ref(true);

const activeGlobalTheme = computed(() => store.activeGlobalTheme.value);
const activeThemePalette = computed(() => store.activeThemePalette.value);

const initialSplashCurtainColor = computed(() => {
  const s = store.mistSplashSettings.value;
  if (s.effectId === 'brand_badge' || Boolean(s.wallpaperUrl?.trim())) {
    return 'var(--theme-bg, #F9F7F2)';
  }
  if (s.effectId === 'rain_glass') return '#4d647d';
  return '#719AE0';
});

watch(
  activeThemePalette,
  (palette) => {
    const root = document.documentElement.style;
    root.setProperty('--theme-outer', palette.outer);
    root.setProperty('--theme-bg', palette.bg);
    root.setProperty('--theme-surface', palette.surface);
    root.setProperty('--theme-surface-soft', palette.surfaceSoft);
    root.setProperty('--theme-surface-muted', palette.surfaceMuted);
    root.setProperty('--theme-tint', palette.tint);
    root.setProperty('--theme-tint-hover', palette.tintHover);
    root.setProperty('--theme-border', palette.border);
    root.setProperty('--theme-accent', palette.accent);
    root.setProperty('--theme-accent-deep', palette.accentDeep);
    root.setProperty('--theme-accent-border', palette.accentBorder);
    root.setProperty('--theme-ink', palette.ink);
    root.setProperty('--theme-ink-muted', palette.inkMuted);
    root.setProperty('--theme-on-accent', palette.onAccent);
  },
  { immediate: true, deep: true }
);

watch(
  () => store.mistSplashSettings.value.brandIconId,
  (iconId) => {
    const iconMeta = getBrandIconOption(iconId);
    const favicon = document.getElementById('app-favicon') as HTMLLinkElement | null;
    if (favicon) {
      favicon.type = iconMeta.src.startsWith('data:image/svg+xml')
        ? 'image/svg+xml'
        : 'image/jpeg';
      favicon.href = iconMeta.src;
    }
    const appleIcon = document.getElementById('app-apple-touch-icon') as HTMLLinkElement | null;
    if (appleIcon) {
      appleIcon.href = iconMeta.src;
    }
  },
  { immediate: true }
);

const scopedGlobalThemeCss = computed(() => {
  const raw = activeGlobalTheme.value?.css?.trim();
  if (!raw) return '';
  return scopeCssStrictly(mapSillyTavernSelectorsForGlobal(raw), '#mini-phone-shell', {
    allowSafeUrls: true,
  });
});

const activeGlobalVisual = computed(() => resolveGlobalVisual(activeGlobalTheme.value));

const safeDesktopGradientStyle = computed(() => {
  const grad = activeGlobalVisual.value.backgroundGradient;
  if (!grad || !isSafeCssGradient(grad)) return undefined;
  return {
    background: grad,
  };
});

const safeWallpaperStyle = computed(() => {
  const url = activeGlobalTheme.value?.wallpaperUrl?.trim() ?? '';
  if (!isSafeMediaUrl(url)) return undefined;
  const visual = activeGlobalVisual.value;
  return {
    backgroundImage: `url("${url.replace(/"/g, '%22')}")`,
    opacity: visual.wallpaperOpacity / 100,
    filter: visual.wallpaperBlur > 0 ? `blur(${visual.wallpaperBlur}px)` : undefined,
    transform: visual.wallpaperBlur > 0 ? 'scale(1.06)' : undefined,
  };
});

function handleSelectTab(tabId: BottomTabId) {
  activeTab.value = tabId;
  activeApp.value = null;
  activeToolId.value = null;
}

function handleOpenApp(appId: HomeAppId) {
  activeTab.value = 'home';
  activeApp.value = appId;
  activeToolId.value = null;
}

function handleOpenTool(toolId: string) {
  activeTab.value = 'home';
  activeApp.value = 'toolbox';
  activeToolId.value = toolId;
}

function handleBackToHome() {
  activeApp.value = null;
  activeToolId.value = null;
}

function handleOpenMusicPlayer() {
  let musicTool = store.toolboxApps.value.find(
    (t) => t.nativeRunner === 'music_player' || t.id === BUILTIN_MUSIC_PLAYER_TOOL_ID
  );
  if (!musicTool) {
    musicTool = createDefaultMusicPlayerTool();
    store.saveToolboxApp(musicTool);
  }
  handleOpenTool(musicTool.id);
}
</script>

<template>
  <div class="flex min-h-[100dvh] w-full items-center justify-center bg-theme-outer sm:p-6">
    <!-- Mini-phone shell (全局外部美化严格仅作用于此容器内部，不影响外部网页) -->
    <div
      id="mini-phone-shell"
      class="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-theme-bg text-theme-ink sm:h-[min(820px,92dvh)] sm:max-w-[400px] sm:rounded-[40px] sm:border-[6px] sm:border-theme-border sm:shadow-[0_24px_60px_rgba(46,58,70,0.12)]"
    >
      <!-- Scoped Global Internal Theme CSS -->
      <component :is="'style'" v-if="scopedGlobalThemeCss" v-text="scopedGlobalThemeCss" />

      <!-- Optional internal gradient & wallpaper background inside phone screen -->
      <div
        v-if="safeDesktopGradientStyle"
        aria-hidden="true"
        class="phone-gradient-layer pointer-events-none absolute inset-0 z-0 transition-all duration-200"
        :style="safeDesktopGradientStyle"
      />
      <div
        v-if="safeWallpaperStyle"
        aria-hidden="true"
        class="phone-wallpaper-layer pointer-events-none absolute inset-0 z-0 bg-cover bg-center transition-all duration-200"
        :style="safeWallpaperStyle"
      />
      <div
        v-if="safeWallpaperStyle && activeGlobalVisual.wallpaperMaskOpacity > 0"
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 z-0 bg-theme-bg"
        :style="{ opacity: activeGlobalVisual.wallpaperMaskOpacity / 100 }"
      />

      <!-- Top mini-phone status bar -->
      <PhoneStatusBar class="relative z-[1]" />

      <!-- Storage Quota / Persistence Alert Banner -->
      <div
        v-if="store.storageAlert.value"
        role="alert"
        class="relative z-20 flex shrink-0 items-start gap-2 border-b border-[#E5B8B0] bg-[#FDF1EE] px-3 py-2 text-xs text-[#8C3B32]"
      >
        <AlertTriangle :size="15" class="mt-0.5 shrink-0 text-[#B44A3E]" />
        <p class="min-w-0 flex-1 leading-snug">{{ store.storageAlert.value.message }}</p>
        <button
          type="button"
          class="shrink-0 rounded-lg border border-[#DEB1A8] bg-white px-2 py-0.5 text-[11px] font-medium text-[#8C3B32] hover:bg-[#FFF8F6]"
          @click="handleOpenApp('settings')"
        >
          去备份
        </button>
        <button
          type="button"
          aria-label="关闭存储提醒"
          class="shrink-0 rounded-md p-0.5 text-[#8C3B32]/80 hover:bg-[#F5DBD6]"
          @click="store.dismissStorageAlert()"
        >
          <X :size="14" />
        </button>
      </div>

      <!-- Main screen viewport -->
      <main class="phone-main-viewport relative z-[1] flex-1 overflow-y-auto overflow-x-hidden">
        <Transition
          mode="out-in"
          enter-active-class="transition-all duration-150 ease-out"
          enter-from-class="opacity-0 translate-y-1"
          enter-to-class="opacity-100 translate-y-0"
          leave-active-class="transition-all duration-100 ease-in"
          leave-from-class="opacity-100 translate-y-0"
          leave-to-class="opacity-0 -translate-y-1"
        >
          <ChatAppView
            v-if="activeTab === 'home' && activeApp === 'chat'"
            key="app-chat"
            @back="handleBackToHome"
          />
          <StoryModeAppView
            v-else-if="activeTab === 'home' && activeApp === 'story'"
            key="app-story"
            @back="handleBackToHome"
          />
          <ContactsAppView
            v-else-if="activeTab === 'home' && activeApp === 'contacts'"
            key="app-contacts"
            @back="handleBackToHome"
          />
          <WorldBookAppView
            v-else-if="activeTab === 'home' && activeApp === 'worldbook'"
            key="app-worldbook"
            @back="handleBackToHome"
          />
          <MemoryBankAppView
            v-else-if="activeTab === 'home' && activeApp === 'memory'"
            key="app-memory"
            @back="handleBackToHome"
          />
          <Personas
            v-else-if="activeTab === 'home' && activeApp === 'mask'"
            key="app-mask"
            @back="handleBackToHome"
          />
          <ThemeAppView
            v-else-if="activeTab === 'home' && activeApp === 'theme'"
            key="app-theme"
            @back="handleBackToHome"
            @preview-splash="showSplash = true"
          />
          <SettingsAppView
            v-else-if="activeTab === 'home' && activeApp === 'settings'"
            key="app-settings"
            @back="handleBackToHome"
            @preview-splash="showSplash = true"
          />
          <RegexWorkshopAppView
            v-else-if="activeTab === 'home' && activeApp === 'regex'"
            key="app-regex"
            @back="handleBackToHome"
          />
          <QuickReplyAppView
            v-else-if="activeTab === 'home' && activeApp === 'quickreply'"
            key="app-quickreply"
            @back="handleBackToHome"
          />
          <PromptLabAppView
            v-else-if="activeTab === 'home' && activeApp === 'promptlab'"
            key="app-promptlab"
            @back="handleBackToHome"
          />
          <Toolbox
            v-else-if="activeTab === 'home' && activeApp === 'toolbox'"
            key="app-toolbox"
            :initial-tool-id="activeToolId"
            @back="handleBackToHome"
          />
          <ZCodeAppView
            v-else-if="activeTab === 'home' && activeApp === 'zcode'"
            key="app-zcode"
            @back="handleBackToHome"
          />
          <MomentsAppView
            v-else-if="activeTab === 'home' && activeApp === 'moments'"
            key="app-moments"
            @back="handleBackToHome"
            @open-settings="activeApp = 'settings'"
          />
          <XuBuXueAppView
            v-else-if="activeTab === 'home' && activeApp === 'xubuxue'"
            key="app-xubuxue"
            @back="handleBackToHome"
          />
          <HomeScreenView
            v-else-if="activeTab === 'home'"
            key="tab-home"
            @open-app="handleOpenApp"
            @open-tool="handleOpenTool"
          />
          <IslandView
            v-else-if="activeTab === 'island'"
            key="tab-island"
          />
          <SimulatorView
            v-else
            key="tab-simulator"
          />
        </Transition>
      </main>

      <!-- Floating collapsible bottom navigation bar -->
      <BottomNavBar
        class="pointer-events-none absolute inset-x-0 bottom-0 z-30"
        :active-tab="activeTab"
        @select="handleSelectTab"
      />

      <!-- Draggable floating music playback ball -->
      <FloatingMusicBall
        v-if="!showSplash"
        @open-player="handleOpenMusicPlayer"
      />

      <div
        v-if="showSplash && !store.isStoreHydrated.value"
        aria-hidden="true"
        class="absolute inset-0 z-50"
        :style="{ backgroundColor: initialSplashCurtainColor }"
      />
      <RainGlassSplashScreen
        v-else-if="showSplash && store.mistSplashSettings.value.effectId === 'rain_glass'"
        @complete="showSplash = false"
      />
      <BrandBadgeSplashScreen
        v-else-if="showSplash && store.mistSplashSettings.value.effectId === 'brand_badge'"
        @complete="showSplash = false"
      />
      <MistSplashScreen
        v-else-if="showSplash"
        @complete="showSplash = false"
      />
    </div>
  </div>
</template>
