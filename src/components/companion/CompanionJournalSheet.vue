<script setup lang="ts">
import { ref } from 'vue';
import { ArrowLeftRight, BookHeart, Gift, Loader2, Quote, Sparkles, Users, X } from 'lucide-vue-next';
import type {
  CharacterProfile,
  CompanionDiaryEntry,
  CompanionHighlightItem,
  CompanionKeepsakeItem,
  IslandChildProfile,
  IslandPairFamilyState,
} from '../../types/models';
import { getChildStageLabel, getPregnancyStageLabel } from '../../utils/islandFamilyEngine';
import CompanionCharPicker from './CompanionCharPicker.vue';

const props = defineProps<{
  open: boolean;
  character: CharacterProfile | null;
  characters: CharacterProfile[];
  hintByCharId?: Record<string, string>;
  diaries: CompanionDiaryEntry[];
  highlights: CompanionHighlightItem[];
  keepsakes: CompanionKeepsakeItem[];
  familyState: IslandPairFamilyState;
  childrenList: IslandChildProfile[];
  exhibitsCount: number;
  busyAction: 'diary' | 'highlight' | 'keepsake' | null;
  noticeText: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'select-char', charId: string): void;
  (e: 'clear-char'): void;
  (e: 'go-contacts'): void;
  (e: 'generate-diary'): void;
  (e: 'extract-highlight'): void;
  (e: 'add-manual-highlight', quote: string, note: string): void;
  (e: 'draw-keepsake'): void;
  (e: 'open-child', childId: string): void;
  (e: 'open-museum'): void;
}>();

const activeTab = ref<'diary' | 'highlight' | 'keepsake' | 'family'>('diary');
const manualQuote = ref('');
const manualNote = ref('');
const revealedSecretIds = ref<Record<string, boolean>>({});

function toggleSecret(id: string) {
  revealedSecretIds.value = {
    ...revealedSecretIds.value,
    [id]: !revealedSecretIds.value[id],
  };
}

function submitManualHighlight() {
  const q = manualQuote.value.trim();
  if (!q) return;
  emit('add-manual-highlight', q, manualNote.value.trim() || '手动夹进手账里的一句话。');
  manualQuote.value = '';
  manualNote.value = '';
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:p-4"
      @click.self="emit('close')"
    >
      <div class="flex max-h-[86vh] w-full max-w-[400px] flex-col overflow-hidden rounded-t-3xl border border-theme-border bg-theme-bg text-theme-ink shadow-2xl sm:rounded-3xl">
        <div class="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-theme-border sm:hidden" />

        <header class="flex items-center justify-between border-b border-theme-border/80 px-4 py-3">
          <div class="min-w-0">
            <h2 class="truncate text-[15px] font-semibold text-theme-ink">
              {{ character ? `时光手账 · ${character.name}` : '时光手账 & 关系羁绊' }}
            </h2>
            <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted tabular-nums">
              {{
                character
                  ? `${diaries.length}篇日记 · ${highlights.length}句高光 · ${keepsakes.length}件信物`
                  : '先选一位角色，再翻看私密日记与信物'
              }}
            </p>
          </div>
          <div class="flex items-center gap-1">
            <button
              v-if="character"
              type="button"
              class="flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint whitespace-nowrap"
              @click="emit('clear-char')"
            >
              <ArrowLeftRight :size="13" />
              <span>换人</span>
            </button>
            <button
              type="button"
              aria-label="关闭时光手账"
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink"
              @click="emit('close')"
            >
              <X :size="18" />
            </button>
          </div>
        </header>

        <!-- 4 sub-tabs -->
        <div
          v-if="character"
          class="grid grid-cols-4 gap-1 border-b border-theme-border/60 bg-theme-surface px-3 py-2"
        >
          <button
            type="button"
            class="min-h-[40px] rounded-xl px-1 text-[11px] font-medium whitespace-nowrap transition-colors"
            :class="
              activeTab === 'diary'
                ? 'bg-theme-accent text-theme-on-accent'
                : 'text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink'
            "
            @click="activeTab = 'diary'"
          >
            私密日记
          </button>
          <button
            type="button"
            class="min-h-[40px] rounded-xl px-1 text-[11px] font-medium whitespace-nowrap transition-colors"
            :class="
              activeTab === 'highlight'
                ? 'bg-theme-accent text-theme-on-accent'
                : 'text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink'
            "
            @click="activeTab = 'highlight'"
          >
            聊天高光
          </button>
          <button
            type="button"
            class="min-h-[40px] rounded-xl px-1 text-[11px] font-medium whitespace-nowrap transition-colors"
            :class="
              activeTab === 'keepsake'
                ? 'bg-theme-accent text-theme-on-accent'
                : 'text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink'
            "
            @click="activeTab = 'keepsake'"
          >
            信物柜
          </button>
          <button
            type="button"
            class="min-h-[40px] rounded-xl px-1 text-[11px] font-medium whitespace-nowrap transition-colors"
            :class="
              activeTab === 'family'
                ? 'bg-theme-accent text-theme-on-accent'
                : 'text-theme-ink-muted hover:bg-theme-tint hover:text-theme-ink'
            "
            @click="activeTab = 'family'"
          >
            家庭纪念
          </button>
        </div>

        <div class="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5">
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
            action-hint="挑选一位角色，查看 TA 的私密手账日记、聊天心动高光、信物柜和宝宝纪念记录。"
            @select="(id) => emit('select-char', id)"
            @go-contacts="emit('go-contacts')"
          />

          <!-- Secret Diary -->
          <template v-else-if="activeTab === 'diary'">
            <button
              type="button"
              :disabled="busyAction === 'diary'"
              class="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent whitespace-nowrap disabled:opacity-60"
              @click="emit('generate-diary')"
            >
              <Loader2 v-if="busyAction === 'diary'" :size="14" class="animate-spin" />
              <BookHeart v-else :size="14" />
              <span>{{ busyAction === 'diary' ? '正在翻看 TA 的日记本…' : '偷看 TA 今天写的私密日记' }}</span>
            </button>

            <div v-if="diaries.length === 0" class="py-10 text-center text-xs text-theme-ink-muted">
              还没有写下的手账日记，点上面按钮偷看一篇吧。
            </div>
            <div v-else class="space-y-3">
              <article
                v-for="item in diaries"
                :key="item.id"
                class="rounded-2xl border border-theme-border bg-theme-surface p-3.5"
              >
                <div class="flex items-center justify-between gap-2 text-[11px] text-theme-ink-muted tabular-nums">
                  <span>{{ item.dateLabel }}</span>
                  <span>{{ item.moodLabel }}</span>
                </div>
                <h3 class="mt-1.5 text-[14px] font-semibold text-theme-ink">
                  {{ item.title }}
                </h3>
                <p class="mt-2 text-xs leading-relaxed text-theme-ink">
                  {{ item.content }}
                </p>
                <div class="mt-3 border-t border-theme-border/60 pt-2.5">
                  <button
                    type="button"
                    class="flex min-h-[36px] w-full items-center justify-between text-left text-[11px]"
                    @click="toggleSecret(item.id)"
                  >
                    <span class="font-medium text-theme-accent-deep">
                      {{ revealedSecretIds[item.id] ? '折页角的小字（已展开）' : '折页角似乎写着一行很小的字 · 点开看' }}
                    </span>
                  </button>
                  <p
                    v-if="revealedSecretIds[item.id]"
                    class="mt-1 rounded-xl bg-theme-surface-soft px-3 py-2 text-xs italic text-theme-ink"
                  >
                    “{{ item.secretWhisper }}”
                  </p>
                </div>
              </article>
            </div>
          </template>

          <!-- Chat Highlights -->
          <template v-else-if="activeTab === 'highlight'">
            <button
              type="button"
              :disabled="busyAction === 'highlight'"
              class="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent whitespace-nowrap disabled:opacity-60"
              @click="emit('extract-highlight')"
            >
              <Loader2 v-if="busyAction === 'highlight'" :size="14" class="animate-spin" />
              <Quote v-else :size="14" />
              <span>{{ busyAction === 'highlight' ? '正在从近期单聊中摘录…' : '从最近聊天中摘录心动原话' }}</span>
            </button>

            <div class="rounded-2xl bg-theme-surface-soft p-3 space-y-2">
              <p class="text-[11px] font-medium text-theme-ink-muted">手动收藏一句想记住的话</p>
              <input
                v-model="manualQuote"
                type="text"
                placeholder="输入 TA 说过的某句话…"
                class="min-h-[42px] w-full rounded-xl border border-theme-border bg-theme-surface px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted/60 focus:border-theme-accent-border focus:outline-none"
              />
              <div class="flex items-center gap-2">
                <input
                  v-model="manualNote"
                  type="text"
                  placeholder="附一句当时心情（可选）"
                  class="min-h-[42px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted/60 focus:border-theme-accent-border focus:outline-none"
                />
                <button
                  type="button"
                  :disabled="!manualQuote.trim()"
                  class="min-h-[42px] shrink-0 rounded-xl border border-theme-border bg-theme-surface px-3.5 text-xs font-medium text-theme-ink hover:bg-theme-tint whitespace-nowrap disabled:opacity-50"
                  @click="submitManualHighlight"
                >
                  夹进手账
                </button>
              </div>
            </div>

            <div v-if="highlights.length === 0" class="py-8 text-center text-xs text-theme-ink-muted">
              还没有收藏的语句，让 AI 帮你从最近聊天里挑一句吧。
            </div>
            <div v-else class="space-y-2.5">
              <article
                v-for="hl in highlights"
                :key="hl.id"
                class="rounded-2xl border border-theme-border bg-theme-surface p-3.5"
              >
                <p class="text-[11px] text-theme-ink-muted">{{ hl.sourceLabel }}</p>
                <p class="mt-1.5 text-[13px] font-medium leading-relaxed text-theme-ink">
                  “{{ hl.quote }}”
                </p>
                <p class="mt-1.5 text-[11px] text-theme-ink-muted">
                  {{ hl.note }}
                </p>
              </article>
            </div>
          </template>

          <!-- Keepsakes -->
          <template v-else-if="activeTab === 'keepsake'">
            <button
              type="button"
              :disabled="busyAction === 'keepsake'"
              class="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-theme-accent px-4 text-xs font-medium text-theme-on-accent whitespace-nowrap disabled:opacity-60"
              @click="emit('draw-keepsake')"
            >
              <Loader2 v-if="busyAction === 'keepsake'" :size="14" class="animate-spin" />
              <Gift v-else :size="14" />
              <span>{{ busyAction === 'keepsake' ? '正在翻找口袋里的纪念物…' : '收下一件 TA 留下的小信物' }}</span>
            </button>

            <div v-if="keepsakes.length === 0" class="py-10 text-center text-xs text-theme-ink-muted">
              信物柜还是空的，看看 TA 会为你留下什么纪念物件。
            </div>
            <div v-else class="space-y-2.5">
              <article
                v-for="ks in keepsakes"
                :key="ks.id"
                class="rounded-2xl border border-theme-border bg-theme-surface p-3.5"
              >
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-[13px] font-semibold text-theme-ink">{{ ks.name }}</h3>
                  <span class="text-[11px] text-theme-ink-muted">{{ ks.originLabel }}</span>
                </div>
                <p class="mt-1.5 text-xs leading-relaxed text-theme-ink-muted">
                  {{ ks.story }}
                </p>
              </article>
            </div>
          </template>

          <!-- Family & Museum preservation -->
          <template v-else>
            <div class="rounded-2xl border border-theme-border bg-theme-surface p-3.5 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <p class="text-xs font-semibold text-theme-ink">共同生活与家庭记录</p>
                  <p class="mt-0.5 text-[11px] text-theme-ink-muted">
                    保留并同步原小岛里的亲子与展柜纪念
                  </p>
                </div>
                <button
                  type="button"
                  class="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep whitespace-nowrap hover:bg-theme-tint-hover"
                  @click="emit('open-museum')"
                >
                  <Sparkles :size="13" />
                  <span>展柜 ({{ exhibitsCount }})</span>
                </button>
              </div>

              <div class="border-t border-theme-border/60 pt-2.5 text-xs text-theme-ink-muted">
                <span>当前阶段：</span>
                <span class="font-medium text-theme-ink">
                  {{
                    familyState.contraceptionStatus === 'pregnant' || familyState.contraceptionStatus === 'adopting'
                      ? getPregnancyStageLabel(familyState.stage, familyState.conceptionMode)
                      : familyState.contraceptionStatus === 'trying'
                        ? '共同筹备家庭阶段'
                        : '日常陪伴阶段'
                  }}
                </span>
              </div>
            </div>

            <div v-if="childrenList.length === 0" class="rounded-2xl bg-theme-surface-soft p-4 text-center text-xs text-theme-ink-muted">
              你与 {{ character.name }} 目前还没有宝宝档案；后续在互动或展柜中诞生的小成员也会自动出现在这里。
            </div>
            <div v-else class="space-y-2.5">
              <button
                v-for="kid in childrenList"
                :key="kid.id"
                type="button"
                class="flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border border-theme-border bg-theme-surface px-3.5 py-2.5 text-left transition hover:border-theme-accent-border hover:bg-theme-tint/50"
                @click="emit('open-child', kid.id)"
              >
                <div class="flex min-w-0 items-center gap-3">
                  <div class="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-theme-tint text-theme-accent-deep">
                    <img
                      v-if="kid.avatar"
                      :src="kid.avatar"
                      :alt="kid.name"
                      referrerpolicy="no-referrer"
                      class="h-full w-full object-cover"
                    />
                    <Users v-else :size="18" />
                  </div>
                  <div class="min-w-0">
                    <p class="truncate text-[13px] font-semibold text-theme-ink">
                      {{ kid.name }} · {{ getChildStageLabel(kid.stage) }}
                    </p>
                    <p class="mt-0.5 truncate text-[11px] text-theme-ink-muted">
                      {{ kid.statusText || kid.personalityNote }}
                    </p>
                  </div>
                </div>
                <span class="shrink-0 text-xs font-medium text-theme-accent-deep whitespace-nowrap">
                  照看
                </span>
              </button>
            </div>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>
