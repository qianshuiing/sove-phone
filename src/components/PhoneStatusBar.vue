<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { Wifi, BatteryMedium } from 'lucide-vue-next';
import { useAppStore } from '../composables/useAppStore';
import { formatClockHHmm, getEffectiveNow } from '../utils/timeEngine';

const { timeSettings } = useAppStore();
const formattedTime = ref('');

function updateTime() {
  formattedTime.value = formatClockHHmm(getEffectiveNow(timeSettings.value));
}

watch(timeSettings, updateTime, { deep: true });

let timerId: number | undefined;

onMounted(() => {
  updateTime();
  timerId = window.setInterval(updateTime, 1000);
});

onUnmounted(() => {
  if (timerId !== undefined) {
    window.clearInterval(timerId);
  }
});
</script>

<template>
  <header
    aria-label="状态栏"
    class="phone-status-bar flex h-[26px] shrink-0 items-center justify-between px-4 pt-0.5 text-theme-ink select-none"
  >
    <span class="text-[11px] font-semibold leading-none tracking-tight tabular-nums">
      {{ formattedTime }}
    </span>

    <!-- Subtle phone earpiece notch detail on larger frames -->
    <div
      aria-hidden="true"
      class="hidden sm:block h-1 w-12 rounded-full bg-theme-border"
    />

    <div class="flex items-center gap-1.5 text-theme-ink-muted" aria-hidden="true">
      <Wifi :size="12" :stroke-width="2" />
      <BatteryMedium :size="14" :stroke-width="2" />
    </div>
  </header>
</template>
