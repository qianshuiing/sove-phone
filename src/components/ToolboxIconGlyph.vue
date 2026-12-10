<script setup lang="ts">
import {
  Calculator,
  Calendar,
  Compass,
  Dices,
  FileText,
  Heart,
  Music,
  Sparkles,
  Timer,
  Wrench,
} from 'lucide-vue-next';
import type { ToolboxIconKey } from '../types/models';

withDefaults(
  defineProps<{
    iconName?: ToolboxIconKey;
    size?: number;
    strokeWidth?: number;
  }>(),
  {
    iconName: 'wrench',
    size: 20,
    strokeWidth: 1.9,
  }
);
</script>

<template>
  <Timer v-if="iconName === 'timer'" :size="size" :stroke-width="strokeWidth" />
  <Sparkles v-else-if="iconName === 'sparkles'" :size="size" :stroke-width="strokeWidth" />
  <Dices v-else-if="iconName === 'dice'" :size="size" :stroke-width="strokeWidth" />
  <FileText v-else-if="iconName === 'notepad'" :size="size" :stroke-width="strokeWidth" />
  <Calculator v-else-if="iconName === 'calculator'" :size="size" :stroke-width="strokeWidth" />
  <Compass v-else-if="iconName === 'compass'" :size="size" :stroke-width="strokeWidth" />
  <Calendar v-else-if="iconName === 'calendar'" :size="size" :stroke-width="strokeWidth" />
  <Heart v-else-if="iconName === 'heart'" :size="size" :stroke-width="strokeWidth" />
  <Music v-else-if="iconName === 'music'" :size="size" :stroke-width="strokeWidth" />
  <Wrench v-else :size="size" :stroke-width="strokeWidth" />
</template>
