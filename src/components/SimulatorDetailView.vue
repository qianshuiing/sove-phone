<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  BookOpen,
  ChevronLeft,
  Download,
  Edit3,
  Gamepad2,
  Play,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-vue-next';
import type { SimulatorSaveBranch, SimulatorWorldData } from '../types/models';

const props = defineProps<{
  world: SimulatorWorldData;
  branches: SimulatorSaveBranch[];
  extraBookNames: string[];
  exportNotice?: string;
  exportError?: string;
  isExportingPng?: boolean;
}>();

const emit = defineEmits<{
  (e: 'back'): void;
  (e: 'start'): void;
  (e: 'edit'): void;
  (e: 'export-json'): void;
  (e: 'export-png'): void;
  (e: 'delete'): void;
}>();

const confirmingDelete = ref(false);

const totalRounds = computed(() => {
  const firstBranch = props.branches[0];
  if (!firstBranch) return 0;
  return firstBranch.turns.filter((t) => t.role !== 'opening').length;
});

const ctaLabel = computed(() => {
  if (totalRounds.value > 0) {
    return `继续游玩（已演绎 ${totalRounds.value} 轮）`;
  }
  return '开始游玩';
});

const builtInWbCount = computed(() => props.world.worldBook?.entries?.length ?? 0);
const greetingCount = computed(() => 1 + (props.world.alternateGreetings?.length ?? 0));
const inventoryCount = computed(() => props.world.inventoryItems?.length ?? 0);
const commandCount = computed(() => props.world.commandPanels?.length ?? 0);
</script>

<template>
  <section
    :aria-label="`${world.name || '世界'}详情`"
    class="absolute inset-0 z-40 flex flex-col overflow-hidden bg-theme-bg text-theme-ink"
  >
    <!-- Scrollable Hero + Details Body -->
    <div class="flex-1 overflow-y-auto pb-28">
      <!-- Top Floating Navigation over Hero -->
      <div class="relative h-[44vh] min-h-[260px] max-h-[380px] w-full overflow-hidden bg-theme-surface-soft">
        <img
          v-if="world.cover"
          :src="world.cover"
          :alt="world.name"
          class="h-full w-full object-cover"
        />
        <div
          v-else
          class="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-theme-surface-soft via-theme-tint to-theme-bg text-theme-accent"
        >
          <Gamepad2 :size="44" :stroke-width="1.5" />
        </div>

        <!-- Dark Gradient Scrim for Legible Hero Overlay -->
        <div
          class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/40"
        />

        <!-- Top Back & Edit Controls -->
        <header class="absolute inset-x-0 top-0 flex items-center justify-between px-3 pt-2.5">
          <button
            type="button"
            aria-label="返回"
            class="flex min-h-[40px] items-center gap-1 rounded-full bg-black/45 px-3 text-xs font-medium text-white backdrop-blur-md transition-colors hover:bg-black/60 active:scale-95"
            @click="emit('back')"
          >
            <ChevronLeft :size="16" />
            <span>返回</span>
          </button>

          <button
            type="button"
            aria-label="编辑设定"
            class="flex min-h-[40px] items-center gap-1.5 rounded-full bg-black/45 px-3 text-xs font-medium text-white backdrop-blur-md transition-colors hover:bg-black/60 active:scale-95"
            @click="emit('edit')"
          >
            <Edit3 :size="14" />
            <span>编辑设定</span>
          </button>
        </header>

        <!-- Hero Bottom Title & Clean Unboxed Metadata -->
        <div class="absolute inset-x-0 bottom-0 px-4 pb-4 text-white">
          <h1 class="text-xl font-bold leading-snug tracking-tight drop-shadow-sm">
            {{ world.name || '未命名世界' }}
          </h1>
          <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-white/80 tabular-nums">
            <span v-if="world.ageRating === '18+'" class="font-semibold text-amber-300">18+</span>
            <span v-if="world.ageRating === '18+'" class="opacity-50">·</span>
            <span v-if="world.tags.length > 0">{{ world.tags.slice(0, 6).join(' · ') }}</span>
            <span v-if="world.tags.length > 0" class="opacity-50">/</span>
            <span>开场 {{ greetingCount }}</span>
            <span class="opacity-50">·</span>
            <span>分支 {{ Math.max(1, branches.length) }}</span>
            <template v-if="inventoryCount > 0">
              <span class="opacity-50">·</span>
              <span>物品 {{ inventoryCount }}</span>
            </template>
            <template v-if="commandCount > 0">
              <span class="opacity-50">·</span>
              <span>指令 {{ commandCount }}</span>
            </template>
            <span v-if="world.antiLeak !== false" class="inline-flex items-center gap-0.5 text-emerald-300">
              <ShieldCheck :size="11" />
              <span>防套取</span>
            </span>
          </p>
        </div>
      </div>

      <!-- Content Sections -->
      <div class="space-y-4 px-4 pt-4">
        <!-- Export Feedback Banner -->
        <p
          v-if="exportNotice"
          class="rounded-xl border border-[#C6D8CA] bg-[#EDF4EE] px-3 py-2 text-xs text-[#2E5138]"
        >
          {{ exportNotice }}
        </p>
        <p
          v-if="exportError"
          class="rounded-xl border border-[#E5C9C5] bg-[#FAF0EE] px-3 py-2 text-xs text-[#A44A42]"
        >
          {{ exportError }}
        </p>

        <!-- 世界简介 -->
        <section v-if="world.summary?.trim()" class="space-y-1.5">
          <h2 class="text-xs font-semibold uppercase tracking-wider text-theme-accent-deep">
            世界简介
          </h2>
          <p class="whitespace-pre-wrap text-[13px] leading-relaxed text-theme-ink">
            {{ world.summary.trim() }}
          </p>
        </section>

        <!-- 默认玩家身份 / 认知 -->
        <section
          v-if="world.defaultPlayerCognition?.trim()"
          class="rounded-2xl border border-theme-border bg-theme-surface-soft px-3.5 py-3"
        >
          <h2 class="text-xs font-semibold text-theme-accent-deep">
            默认玩家认知（未戴面具时）
          </h2>
          <p class="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-theme-ink-muted">
            {{ world.defaultPlayerCognition.trim() }}
          </p>
        </section>

        <!-- 作者寄语 -->
        <section
          v-if="world.authorNote?.trim()"
          class="rounded-2xl border border-theme-border bg-theme-surface-soft px-3.5 py-3"
        >
          <h2 class="text-xs font-semibold text-theme-accent-deep">
            作者寄语 / 游玩提示
          </h2>
          <p class="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-theme-ink-muted">
            {{ world.authorNote.trim() }}
          </p>
        </section>

        <!-- 双层世界书概览 -->
        <section class="rounded-2xl border border-theme-border bg-theme-surface-soft px-3.5 py-3">
          <div class="flex items-center gap-1.5 text-xs font-semibold text-theme-ink">
            <BookOpen :size="14" class="text-theme-accent-deep" />
            <span>世界书配置</span>
          </div>
          <div class="mt-2 space-y-1.5 text-xs text-theme-ink-muted tabular-nums">
            <div class="flex items-center justify-between">
              <span>卡内自带世界书</span>
              <span class="font-medium text-theme-ink">
                {{ builtInWbCount > 0 ? `${world.worldBook.name || '内置设定'}（${builtInWbCount} 条）` : '暂无条目' }}
              </span>
            </div>
            <div class="flex items-start justify-between gap-3">
              <span class="shrink-0">额外挂载公共库</span>
              <span class="text-right font-medium text-theme-ink">
                {{ extraBookNames.length > 0 ? extraBookNames.join(' · ') : '未额外挂载' }}
              </span>
            </div>
          </div>
        </section>

        <!-- 核心角色 -->
        <section v-if="world.characters.length > 0" class="space-y-2">
          <div class="flex items-center gap-1.5 text-xs font-semibold text-theme-ink">
            <Users :size="14" class="text-theme-accent-deep" />
            <span>登场角色（{{ world.characters.length }}）</span>
          </div>
          <div class="space-y-2">
            <div
              v-for="npc in world.characters"
              :key="npc.id"
              class="rounded-xl border border-theme-border bg-theme-surface-soft px-3 py-2.5"
            >
              <p class="text-xs font-semibold text-theme-ink">
                {{ npc.name || '未命名角色' }}
              </p>
              <p v-if="npc.description" class="mt-1 line-clamp-3 text-xs leading-relaxed text-theme-ink-muted">
                {{ npc.description }}
              </p>
            </div>
          </div>
        </section>

        <!-- 开场白预览 -->
        <section v-if="world.openingSetting?.trim()" class="space-y-1.5">
          <h2 class="text-xs font-semibold text-theme-accent-deep">
            开场预览
          </h2>
          <div class="rounded-2xl border border-theme-border bg-theme-surface-soft px-3.5 py-3 text-xs leading-relaxed text-theme-ink-muted">
            <p class="line-clamp-5 whitespace-pre-wrap">
              {{ world.openingSetting.trim() }}
            </p>
          </div>
        </section>

        <!-- 导出与删除管理 -->
        <section class="rounded-2xl border border-theme-border bg-theme-surface-soft p-3.5">
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-1.5 text-xs font-semibold text-theme-ink">
              <Download :size="14" class="text-theme-accent-deep" />
              <span>导出与管理</span>
            </span>
            <span class="text-[10.5px] text-theme-ink-muted">仅导出设定，不含对话存档</span>
          </div>

          <div class="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              class="flex min-h-[38px] items-center justify-center rounded-xl border border-theme-border bg-theme-tint text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
              @click="emit('export-json')"
            >
              导出 .json
            </button>
            <button
              type="button"
              :disabled="isExportingPng"
              class="flex min-h-[38px] items-center justify-center rounded-xl border border-theme-border bg-theme-tint text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover disabled:opacity-50"
              @click="emit('export-png')"
            >
              {{ isExportingPng ? '导出中...' : '导出 .png' }}
            </button>
          </div>

          <div class="mt-2.5 border-t border-theme-border pt-2.5">
            <div v-if="!confirmingDelete">
              <button
                type="button"
                class="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#E5C9C5] bg-[#FAF0EE]/60 text-xs font-medium text-[#A44A42] transition-colors hover:bg-[#FAF0EE]"
                @click="confirmingDelete = true"
              >
                <Trash2 :size="13" />
                <span>删除此世界卡</span>
              </button>
            </div>
            <div v-else class="flex items-center justify-between gap-2 rounded-xl border border-[#E5C9C5] bg-[#FAF0EE] px-3 py-2">
              <span class="text-xs font-medium text-[#A44A42]">确认删除卡片与存档？</span>
              <div class="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  class="min-h-[30px] rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink"
                  @click="confirmingDelete = false"
                >
                  取消
                </button>
                <button
                  type="button"
                  class="min-h-[30px] rounded-lg bg-[#A44A42] px-2.5 text-xs font-medium text-white"
                  @click="emit('delete')"
                >
                  确认删除
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <!-- Bottom Sticky Primary CTA -->
    <div class="absolute inset-x-0 bottom-0 border-t border-theme-border bg-theme-bg/95 px-4 pb-14 pt-2.5 backdrop-blur-md">
      <button
        type="button"
        class="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-theme-accent-deep px-4 text-sm font-semibold text-theme-on-accent shadow-md transition-transform active:scale-[0.99]"
        @click="emit('start')"
      >
        <Play :size="16" />
        <span>{{ ctaLabel }}</span>
      </button>
    </div>
  </section>
</template>
