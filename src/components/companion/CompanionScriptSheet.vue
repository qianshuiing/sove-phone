<script setup lang="ts">
import { ref } from 'vue';
import { ArrowLeftRight, BookmarkCheck, Clapperboard, Loader2, RotateCcw, Send, Sparkles, X } from 'lucide-vue-next';
import type { CharacterProfile, CompanionScriptRun } from '../../types/models';
import { CURATED_SCRIPT_THEMES } from '../../utils/companionEngine';
import CompanionCharPicker from './CompanionCharPicker.vue';

const props = defineProps<{
  open: boolean;
  character: CharacterProfile | null;
  characters: CharacterProfile[];
  hintByCharId?: Record<string, string>;
  activeRun: CompanionScriptRun | null;
  history: CompanionScriptRun[];
  busy: boolean;
  noticeText: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'select-char', charId: string): void;
  (e: 'clear-char'): void;
  (e: 'go-contacts'): void;
  (e: 'start-theme', theme: { id: string; title: string; tagline?: string }): void;
  (e: 'advance-action', actionText: string): void;
  (e: 'archive-run', runId: string): void;
  (e: 'reset-run'): void;
}>();

const customThemeInput = ref('');
const customActionInput = ref('');
const showHistory = ref(false);

function handleStartCustomTheme() {
  const clean = customThemeInput.value.trim();
  if (!clean || props.busy) return;
  customThemeInput.value = '';
  emit('start-theme', {
    id: `custom_${Date.now()}`,
    title: clean,
    tagline: '由你临时开局的双人特别篇',
  });
}

function handleSendCustomAction() {
  const clean = customActionInput.value.trim();
  if (!clean || props.busy) return;
  customActionInput.value = '';
  emit('advance-action', clean);
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:p-4"
      @click.self="emit('close')"
    >
      <div class="flex max-h-[88vh] w-full max-w-[400px] flex-col overflow-hidden rounded-t-3xl border border-theme-border bg-theme-bg text-theme-ink shadow-2xl sm:rounded-3xl">
        <div class="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-theme-border sm:hidden" />

        <header class="flex items-center justify-between border-b border-theme-border/80 px-4 py-3">
          <div class="min-w-0">
            <h2 class="truncate text-[15px] font-semibold text-theme-ink">
              {{ character ? `突发剧本局 · ${character.name}` : '突发剧本局' }}
            </h2>
            <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted tabular-nums">
              {{
                !character
                  ? '先选一位共赴剧本局的角色'
                  : activeRun
                    ? `${activeRun.themeTitle} · 第 ${activeRun.round}/${activeRun.maxRounds} 幕`
                    : `4 幕双人事件体验 · 已留存 ${history.length} 局`
              }}
            </p>
          </div>
          <div class="flex items-center gap-1">
            <button
              v-if="character"
              type="button"
              class="flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint whitespace-nowrap"
              @click="showHistory = false; emit('clear-char')"
            >
              <ArrowLeftRight :size="13" />
              <span>换人</span>
            </button>
            <button
              v-if="character && history.length > 0 && !activeRun"
              type="button"
              class="min-h-[40px] rounded-xl px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint whitespace-nowrap"
              @click="showHistory = !showHistory"
            >
              {{ showHistory ? '返回选本' : `往期 (${history.length})` }}
            </button>
            <button
              type="button"
              aria-label="关闭突发剧本局"
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink"
              @click="emit('close')"
            >
              <X :size="18" />
            </button>
          </div>
        </header>

        <div class="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
          <p
            v-if="noticeText"
            class="rounded-xl bg-theme-tint px-3 py-2 text-[11px] leading-relaxed text-theme-ink-muted"
          >
            {{ noticeText }}
          </p>

          <CompanionCharPicker
            v-if="!character"
            :characters="characters"
            :hint-by-char-id="hintByCharId"
            action-hint="挑选一位角色搭档，再选择剧本主题或自拟剧情开局；结局可写入 TA 的记忆库。"
            @select="(id) => emit('select-char', id)"
            @go-contacts="emit('go-contacts')"
          />

          <!-- History View -->
          <template v-else-if="!activeRun && showHistory">
            <div class="space-y-3">
              <article
                v-for="run in history"
                :key="run.id"
                class="rounded-2xl border border-theme-border bg-theme-surface p-3.5"
              >
                <div class="flex items-center justify-between gap-2 text-[11px] text-theme-ink-muted tabular-nums">
                  <span>{{ run.themeTitle }}</span>
                  <span>默契 {{ run.tacitScore }} · 心动 {{ run.heartbeatScore }}</span>
                </div>
                <h3 class="mt-1 text-[13px] font-semibold text-theme-ink">
                  结局：{{ run.endingTitle || '未完待续' }}
                </h3>
                <p class="mt-1.5 text-xs leading-relaxed text-theme-ink-muted">
                  {{ run.endingSummary || run.synopsis }}
                </p>
                <div class="mt-2.5 flex justify-end border-t border-theme-border/50 pt-2">
                  <button
                    type="button"
                    :disabled="run.archivedToMemory"
                    class="flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium whitespace-nowrap"
                    :class="
                      run.archivedToMemory
                        ? 'text-theme-ink-muted/70'
                        : 'text-theme-accent-deep hover:bg-theme-tint'
                    "
                    @click="emit('archive-run', run.id)"
                  >
                    <BookmarkCheck v-if="run.archivedToMemory" :size="13" />
                    <Sparkles v-else :size="13" />
                    <span>{{ run.archivedToMemory ? '已存入记忆库' : '存入记忆库' }}</span>
                  </button>
                </div>
              </article>
            </div>
          </template>

          <!-- Pick Theme -->
          <template v-else-if="!activeRun">
            <div class="space-y-1">
              <p class="text-xs font-medium text-theme-ink">选择一个双人剧本开局</p>
              <p class="text-[11px] text-theme-ink-muted">共 4 幕轻量分支，结局可一键写入 {{ character.name }} 的记忆库，后续聊天也会记得。</p>
            </div>

            <div class="space-y-2.5">
              <button
                v-for="theme in CURATED_SCRIPT_THEMES"
                :key="theme.id"
                type="button"
                :disabled="busy"
                class="flex min-h-[72px] w-full flex-col items-start justify-center rounded-2xl border border-theme-border bg-theme-surface p-3.5 text-left transition hover:border-theme-accent-border hover:bg-theme-tint/60 active:scale-[0.99] disabled:opacity-60"
                @click="emit('start-theme', theme)"
              >
                <div class="flex w-full items-center justify-between gap-2">
                  <span class="text-[13px] font-semibold text-theme-ink">{{ theme.title }}</span>
                  <Clapperboard :size="14" class="shrink-0 text-theme-accent-deep" />
                </div>
                <p class="mt-1 text-xs leading-snug text-theme-ink-muted">
                  {{ theme.tagline }}
                </p>
              </button>
            </div>

            <div class="border-t border-theme-border/60 pt-3">
              <label class="mb-1.5 block text-[11px] font-medium text-theme-ink-muted">
                或自定义突发事件主题
              </label>
              <div class="flex items-center gap-2">
                <input
                  v-model="customThemeInput"
                  type="text"
                  placeholder="例如：一起被困在游乐园鬼屋后台"
                  class="min-h-[44px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted/60 focus:border-theme-accent-border focus:outline-none"
                  @keyup.enter="handleStartCustomTheme"
                />
                <button
                  type="button"
                  :disabled="busy || !customThemeInput.trim()"
                  class="min-h-[44px] shrink-0 rounded-xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent whitespace-nowrap disabled:opacity-50"
                  @click="handleStartCustomTheme"
                >
                  开局
                </button>
              </div>
            </div>
          </template>

          <!-- Playing / Ended Run -->
          <template v-else>
            <!-- Metrics strip (zero pill) -->
            <div class="flex items-center justify-between rounded-2xl bg-theme-surface-soft px-3.5 py-2.5 text-xs tabular-nums">
              <span class="font-medium text-theme-ink">{{ activeRun.themeTitle }}</span>
              <span class="text-theme-ink-muted">
                默契 {{ activeRun.tacitScore }} · 心动 {{ activeRun.heartbeatScore }} · 悬念 {{ activeRun.suspenseScore }}
              </span>
            </div>

            <div class="space-y-2.5">
              <div
                v-for="turn in activeRun.turns"
                :key="turn.id"
                class="rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed"
                :class="
                  turn.role === 'user'
                    ? 'ml-6 bg-theme-tint text-theme-ink'
                    : turn.role === 'narrator'
                      ? 'bg-theme-surface-soft text-theme-ink-muted'
                      : 'mr-4 border border-theme-border/80 bg-theme-surface text-theme-ink'
                "
              >
                <p v-if="turn.role !== 'narrator'" class="mb-1 text-[10px] font-medium text-theme-ink-muted">
                  {{ turn.role === 'user' ? '你的抉择' : character.name }}
                </p>
                <p>{{ turn.text }}</p>
              </div>
            </div>

            <div v-if="busy" class="flex items-center gap-2 py-2 text-xs text-theme-ink-muted">
              <Loader2 :size="14" class="animate-spin text-theme-accent-deep" />
              <span>剧情正在推演下一幕…</span>
            </div>

            <!-- Choices when playing -->
            <div v-if="activeRun.status === 'playing'" class="space-y-2 border-t border-theme-border/60 pt-3">
              <p class="text-[11px] font-medium text-theme-ink-muted">选择这一幕的行动</p>
              <div class="flex flex-col gap-1.5">
                <button
                  v-for="(choice, idx) in activeRun.currentChoices"
                  :key="idx"
                  type="button"
                  :disabled="busy"
                  class="min-h-[44px] w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-left text-xs text-theme-ink transition hover:border-theme-accent-border hover:bg-theme-tint/60 disabled:opacity-50"
                  @click="emit('advance-action', choice)"
                >
                  {{ choice }}
                </button>
              </div>

              <div class="flex items-center gap-2 pt-1">
                <input
                  v-model="customActionInput"
                  type="text"
                  placeholder="或自由输入你想做的动作…"
                  class="min-h-[44px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted/60 focus:border-theme-accent-border focus:outline-none"
                  @keyup.enter="handleSendCustomAction"
                />
                <button
                  type="button"
                  aria-label="发送剧本行动"
                  :disabled="busy || !customActionInput.trim()"
                  class="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl bg-theme-accent text-theme-on-accent disabled:opacity-50"
                  @click="handleSendCustomAction"
                >
                  <Send :size="15" />
                </button>
              </div>

              <div class="pt-1 flex justify-end">
                <button
                  type="button"
                  :disabled="busy"
                  class="flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-[11px] text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink whitespace-nowrap"
                  @click="emit('reset-run')"
                >
                  <RotateCcw :size="12" />
                  <span>重选剧本</span>
                </button>
              </div>
            </div>

            <!-- Ending card -->
            <div v-else class="space-y-3 rounded-2xl border border-theme-border bg-theme-surface p-4">
              <p class="text-[11px] font-medium text-theme-accent-deep">剧终落幕</p>
              <h3 class="text-[15px] font-semibold text-theme-ink">
                {{ activeRun.endingTitle }}
              </h3>
              <p class="text-xs leading-relaxed text-theme-ink-muted">
                {{ activeRun.endingSummary }}
              </p>
              <div class="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  class="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-theme-border bg-theme-surface-soft px-3.5 text-xs font-medium text-theme-ink hover:bg-theme-tint whitespace-nowrap"
                  @click="emit('reset-run')"
                >
                  <RotateCcw :size="13" />
                  <span>再开一局</span>
                </button>
                <button
                  type="button"
                  :disabled="activeRun.archivedToMemory"
                  class="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent whitespace-nowrap disabled:opacity-60"
                  @click="emit('archive-run', activeRun.id)"
                >
                  <BookmarkCheck v-if="activeRun.archivedToMemory" :size="14" />
                  <Sparkles v-else :size="14" />
                  <span>{{ activeRun.archivedToMemory ? '已写入记忆库' : '存入记忆库' }}</span>
                </button>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>
