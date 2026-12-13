<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useAppStore } from '../composables/useAppStore';
import { getBrandIconOption } from '../utils/brandIcons';

const emit = defineEmits<{
  (e: 'complete'): void;
}>();

const store = useAppStore();
const splash = computed(() => store.mistSplashSettings.value);
const activeIcon = computed(() => getBrandIconOption(splash.value.brandIconId));

const isLeaving = ref(false);
const iconLoadFailed = ref(false);
const quoteIndex = ref(0);
let leaveTimer: number | null = null;

watch(
  () => activeIcon.value.src,
  () => {
    iconLoadFailed.value = false;
  }
);

function isSafeImageSrc(raw: string): boolean {
  const url = raw.trim();
  if (!url) return false;
  return (
    /^https?:\/\//i.test(url) ||
    /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[a-z0-9+/=\s]+$/i.test(url) ||
    /^blob:/i.test(url)
  );
}

const customWallpaperUrl = computed(() => {
  const raw = splash.value.wallpaperUrl.trim();
  return isSafeImageSrc(raw) ? raw : '';
});

const hasCustomWallpaper = computed(() => Boolean(customWallpaperUrl.value));

const displayTitle = computed(() => {
  const custom = splash.value.centerTitle.trim();
  if (!custom || custom === 'Mist') return '小窝小手机';
  return custom;
});

const displayIntroEn = computed(() => {
  const custom = splash.value.introEn.trim();
  if (!custom || custom === 'TOUCH THE GLASS.') return 'A Quiet Nest in Your Pocket';
  return custom;
});

const displayIntroCn = computed(() => {
  const custom = splash.value.introCn.trim();
  if (!custom || custom === '用手指擦开这层雾。') return '专属的温柔陪伴角落';
  return custom;
});

const enterButtonText = computed(() => splash.value.enterText.trim() || 'ENTER');

const activeQuotes = computed(() =>
  splash.value.quotes.map((q) => q.trim()).filter(Boolean)
);

const currentQuote = computed(() => {
  const list = activeQuotes.value;
  if (list.length === 0) return '';
  return list[quoteIndex.value % list.length];
});

function cycleQuote() {
  if (activeQuotes.value.length <= 1) return;
  quoteIndex.value = (quoteIndex.value + 1) % activeQuotes.value.length;
}

function handleEnter() {
  if (isLeaving.value) return;
  isLeaving.value = true;
  window.dispatchEvent(new CustomEvent('mist:enter'));
  leaveTimer = window.setTimeout(() => {
    emit('complete');
  }, 360);
}

onBeforeUnmount(() => {
  if (leaveTimer !== null) {
    clearTimeout(leaveTimer);
  }
});
</script>

<template>
  <div
    id="brand-badge-splash"
    :class="{ 'bb-leaving': isLeaving }"
    role="region"
    aria-label="小窝欢迎开屏页"
  >
    <!-- Custom wallpaper layer with soft readability scrim if user set one -->
    <template v-if="hasCustomWallpaper">
      <img
        :src="customWallpaperUrl"
        alt="开屏背景壁纸"
        referrerPolicy="no-referrer"
        class="bb-wallpaper"
      />
      <div class="bb-wallpaper-scrim" aria-hidden="true" />
    </template>

    <!-- Cream-white & Morandi mist-blue atmospheric backdrop -->
    <div v-else class="bb-ambient" aria-hidden="true">
      <div class="bb-aura bb-aura-top" />
      <div class="bb-aura bb-aura-bottom" />
      <div class="bb-aura bb-aura-center" />
    </div>

    <!-- Main centered composition -->
    <div class="bb-stage">
      <!-- Top quiet English kicker -->
      <div v-if="splash.showText" class="bb-top-kicker">
        <p class="bb-kicker-en">{{ displayIntroEn }}</p>
      </div>
      <div v-else class="bb-top-spacer" aria-hidden="true" />

      <!-- Center brand Logo badge + Title + Quote -->
      <div class="bb-center">
        <div class="bb-halo-wrap">
          <div class="bb-halo-ring" aria-hidden="true" />
          <div class="bb-badge-frame">
              <img
                v-if="!iconLoadFailed"
                :src="activeIcon.src"
                :alt="`${displayTitle} 图标`"
                referrerPolicy="no-referrer"
                class="bb-badge-img"
                :class="activeIcon.imageClass"
                @error="iconLoadFailed = true"
              />
            <div v-else class="bb-badge-fallback" aria-hidden="true">
              <svg viewBox="0 0 128 128" class="h-full w-full">
                <rect width="128" height="128" rx="28" fill="#FAF9F7" />
                <path d="M57 26C52 33 52 38 57 42A5 5 0 0 0 65 42C68 38 66 32 61 25Z" fill="#C63B40" />
                <path d="M75 30C69 27 62 32 62 41L62 67L54 67L54 44C47 41 42 46 42 54C42 66 51 73 57 76C58 84 56 93 48 103L55 103Q61 95 67 103L74 103C66 93 64 84 65 76L73 70L73 43L88 41C85 34 80 31 75 30Z" fill="#141519" />
                <circle cx="74" cy="36" r="2" fill="#C63B40" />
              </svg>
            </div>
          </div>
        </div>

        <h1
          class="bb-title"
          :class="hasCustomWallpaper ? 'bb-text-light' : 'bb-text-dark'"
        >
          {{ displayTitle }}
        </h1>

        <p
          v-if="splash.showText"
          class="bb-subtitle"
          :class="hasCustomWallpaper ? 'bb-sub-light' : 'bb-sub-dark'"
        >
          {{ displayIntroCn }}
        </p>

        <button
          v-if="splash.showText && currentQuote"
          type="button"
          class="bb-quote-btn"
          :class="hasCustomWallpaper ? 'bb-quote-light' : 'bb-quote-dark'"
          title="轻点切换下一句"
          @click="cycleQuote"
        >
          {{ currentQuote }}
        </button>
      </div>

      <!-- Bottom primary Enter action in thumb zone -->
      <div class="bb-bottom">
        <button
          type="button"
          class="bb-enter-btn"
          :class="hasCustomWallpaper ? 'bb-enter-light' : 'bb-enter-cream'"
          @click="handleEnter"
        >
          {{ enterButtonText }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
#brand-badge-splash {
  position: absolute;
  inset: 0;
  z-index: 50;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #f9f7f2;
  opacity: 1;
  transition: opacity 0.36s cubic-bezier(0.16, 1, 0.3, 1);
  user-select: none;
  -webkit-user-select: none;
}

#brand-badge-splash.bb-leaving {
  opacity: 0;
  pointer-events: none;
}

.bb-wallpaper {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.bb-wallpaper-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(28, 39, 51, 0.34) 0%,
    rgba(28, 39, 51, 0.42) 52%,
    rgba(24, 34, 46, 0.62) 100%
  );
  backdrop-filter: blur(4px);
}

.bb-ambient {
  position: absolute;
  inset: 0;
  background: linear-gradient(165deg, #fbfaf6 0%, #f4f1ea 48%, #e8eef4 100%);
}

.bb-aura {
  position: absolute;
  border-radius: 9999px;
  pointer-events: none;
  filter: blur(46px);
}

.bb-aura-top {
  top: -70px;
  right: -50px;
  width: 260px;
  height: 260px;
  background: rgba(154, 180, 204, 0.34);
}

.bb-aura-bottom {
  bottom: -80px;
  left: -60px;
  width: 280px;
  height: 280px;
  background: rgba(182, 203, 222, 0.36);
}

.bb-aura-center {
  top: 44%;
  left: 50%;
  width: 240px;
  height: 240px;
  transform: translate(-50%, -50%);
  background: rgba(110, 133, 155, 0.16);
}

.bb-stage {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  height: 100%;
  padding: 44px 28px 36px;
}

.bb-top-kicker,
.bb-top-spacer {
  min-height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.bb-kicker-en {
  font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.22em;
  color: rgba(68, 86, 104, 0.72);
  text-align: center;
}

.bb-wallpaper-scrim ~ .bb-stage .bb-kicker-en {
  color: rgba(255, 255, 255, 0.8);
}

.bb-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  width: 100%;
  max-width: 300px;
}

.bb-halo-wrap {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 148px;
  height: 148px;
  margin-bottom: 24px;
}

.bb-halo-ring {
  position: absolute;
  inset: 0;
  border-radius: 9999px;
  background: radial-gradient(
    circle,
    rgba(255, 255, 255, 0.72) 0%,
    rgba(220, 232, 243, 0.42) 55%,
    rgba(220, 232, 243, 0) 74%
  );
  border: 1px solid rgba(110, 133, 155, 0.14);
  animation: bbBreathe 4.2s ease-in-out infinite;
}

.bb-badge-frame {
  position: relative;
  z-index: 2;
  width: 104px;
  height: 104px;
  border-radius: 28px;
  overflow: hidden;
  border: 2px solid rgba(255, 255, 255, 0.92);
  background: #f9f7f2;
  box-shadow:
    0 18px 36px -10px rgba(70, 90, 110, 0.22),
    0 4px 12px rgba(70, 90, 110, 0.1);
}

.bb-badge-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.bb-badge-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #eef3f7;
}

.bb-title {
  font-size: 24px;
  font-weight: 600;
  letter-spacing: 0.04em;
  line-height: 1.25;
  text-wrap: balance;
}

.bb-text-dark {
  color: #2f3a44;
}

.bb-text-light {
  color: #ffffff;
  text-shadow: 0 2px 10px rgba(15, 24, 38, 0.35);
}

.bb-subtitle {
  margin-top: 8px;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.03em;
}

.bb-sub-dark {
  color: #637689;
}

.bb-sub-light {
  color: rgba(255, 255, 255, 0.86);
}

.bb-quote-btn {
  margin-top: 22px;
  max-width: 268px;
  padding: 8px 12px;
  border-radius: 16px;
  font-size: 12px;
  line-height: 1.75;
  white-space: pre-line;
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.bb-quote-btn:active {
  transform: scale(0.98);
}

.bb-quote-dark {
  color: rgba(74, 92, 110, 0.85);
}

.bb-quote-light {
  color: rgba(255, 255, 255, 0.88);
  text-shadow: 0 1px 6px rgba(15, 24, 38, 0.35);
}

.bb-bottom {
  width: 100%;
  display: flex;
  justify-content: center;
}

.bb-enter-btn {
  min-height: 46px;
  min-width: 156px;
  padding: 0 32px;
  border-radius: 9999px;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.16em;
  white-space: nowrap;
  transition: transform 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
}

.bb-enter-btn:active {
  transform: scale(0.96);
}

.bb-enter-cream {
  color: #ffffff;
  background: #6e859b;
  border: 1px solid rgba(90, 112, 134, 0.25);
  box-shadow: 0 10px 24px -6px rgba(110, 133, 155, 0.42);
}

.bb-enter-cream:hover {
  background: #5f768c;
}

.bb-enter-light {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.18);
  border: 1px solid rgba(255, 255, 255, 0.42);
  backdrop-filter: blur(12px);
  box-shadow: 0 10px 24px rgba(15, 24, 38, 0.22);
}

@keyframes bbBreathe {
  0%,
  100% {
    transform: scale(0.98);
    opacity: 0.82;
  }
  50% {
    transform: scale(1.04);
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bb-halo-ring {
    animation: none;
  }
  #brand-badge-splash {
    transition: none;
  }
}
</style>
