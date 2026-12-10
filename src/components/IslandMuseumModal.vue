<script setup lang="ts">
import { computed, ref } from 'vue';
import type { IslandMuseumExhibit, IslandMuseumExhibitCategory } from '../types/models';

const props = defineProps<{
  open: boolean;
  exhibits: IslandMuseumExhibit[];
}>();

const emit = defineEmits<{
  close: [];
}>();

const activeCategory = ref<'all' | IslandMuseumExhibitCategory>('all');

const CATEGORIES: Array<{ id: 'all' | IslandMuseumExhibitCategory; label: string }> = [
  { id: 'all', label: '全部展品' },
  { id: 'gift', label: '赠礼' },
  { id: 'date', label: '约会' },
  { id: 'ultrasound', label: '产检B超' },
  { id: 'birth', label: '宝宝诞生' },
  { id: 'growth', label: '成长纪念' },
  { id: 'interaction', label: '亲密时刻' },
];

const CATEGORY_LABELS: Record<IslandMuseumExhibitCategory, string> = {
  gift: '赠礼纪念',
  date: '小岛约会',
  ultrasound: '产检 / 筹备',
  birth: '宝宝诞生',
  growth: '成长里程碑',
  interaction: '亲密回忆',
};

const filteredExhibits = computed(() => {
  if (activeCategory.value === 'all') return props.exhibits;
  return props.exhibits.filter((item) => item.category === activeCategory.value);
});

function formatTime(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-[72] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      @click.self="emit('close')"
    >
      <div class="flex max-h-[84vh] w-full max-w-[430px] flex-col overflow-hidden rounded-[26px] border border-amber-200/70 bg-[#faf7f2] text-slate-800 shadow-2xl">
        <div class="flex items-center justify-between border-b border-amber-200/70 bg-white/80 px-5 py-4">
          <div>
            <p class="text-[11px] font-medium tracking-wide text-amber-700/80">
              ISLAND MEMORY PAVILION
            </p>
            <h2 class="text-[16px] font-semibold text-slate-900">
              私人博物馆 · 共同生活纪念展柜
            </h2>
          </div>
          <button
            type="button"
            class="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-[14px] text-slate-500 transition hover:bg-slate-50"
            @click="emit('close')"
          >
            ✕
          </button>
        </div>

        <div class="border-b border-amber-100 bg-white/60 px-4 py-2.5">
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="cat in CATEGORIES"
              :key="cat.id"
              type="button"
              class="min-h-[30px] rounded-xl border px-2.5 text-[11px] font-medium transition"
              :class="
                activeCategory === cat.id
                  ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                  : 'border-amber-200/80 bg-white text-slate-600 hover:bg-amber-50'
              "
              @click="activeCategory = cat.id"
            >
              {{ cat.label }}
            </button>
          </div>
        </div>

        <div class="flex-1 space-y-2.5 overflow-y-auto px-4 py-3.5">
          <div
            v-if="filteredExhibits.length === 0"
            class="rounded-2xl border border-dashed border-amber-200 bg-white/80 px-4 py-10 text-center"
          >
            <p class="text-[13px] font-medium text-slate-600">
              展柜暂时还是空的
            </p>
            <p class="mt-1.5 text-[12px] leading-relaxed text-slate-400">
              在岛上送礼、答应邀约、面对面亲密互动、陪产检或迎接宝宝成长时，珍贵瞬间会自动入馆陈列。
            </p>
          </div>

          <article
            v-for="item in filteredExhibits"
            :key="item.id"
            class="rounded-2xl border border-amber-200/75 bg-white p-3.5 shadow-sm"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="rounded-md bg-amber-100/90 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                    {{ CATEGORY_LABELS[item.category] }}
                  </span>
                  <span class="text-[11px] font-medium text-slate-500">
                    {{ item.characterName }} · {{ item.locationLabel }}
                  </span>
                </div>
                <h3 class="mt-1.5 text-[14px] font-semibold text-slate-900">
                  {{ item.title }}
                </h3>
              </div>
              <span
                v-if="item.kaomoji"
                class="shrink-0 rounded-lg bg-amber-50 px-2 py-1 text-[11px] text-amber-700"
              >
                {{ item.kaomoji }}
              </span>
            </div>

            <p class="mt-1.5 text-[12px] leading-relaxed text-slate-600">
              {{ item.description }}
            </p>
            <p class="mt-2 text-right text-[10px] tabular-nums text-slate-400">
              入馆时间 · {{ formatTime(item.createdAt) }}
            </p>
          </article>
        </div>

        <div class="flex items-center justify-between border-t border-amber-200/70 bg-white/80 px-5 py-2.5 text-[11px] text-slate-500">
          <span class="tabular-nums">共收录 {{ exhibits.length }} 件人生纪念展品</span>
          <span>点击岛上实体展馆即可随时参观</span>
        </div>
      </div>
    </div>
  </Teleport>
</template>
