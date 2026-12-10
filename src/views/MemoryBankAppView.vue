<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  BookHeart,
  Brain,
  ChevronLeft,
  Clock,
  Edit3,
  FileText,
  FolderOpen,
  History,
  Layers,
  Mail,
  Plus,
  RefreshCw,
  Trash2,
  User,
} from 'lucide-vue-next';
import { createId, useAppStore } from '../composables/useAppStore';
import type {
  IndexedMemory,
  MemoryArchive,
  PermanentMemory,
  PermanentMemoryCategory,
  RawChatBinding,
  ShortTermMemory,
} from '../types/models';
import {
  computeRecallScore,
  computeRetentionRatio,
  sortIndexedMemoriesByRecall,
} from '../utils/memoryEngine';

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const {
  characters,
  singleChats,
  groupChats,
  storyChats,
  memoryArchives,
  activeArchiveByChar,
  ensureActiveArchive,
  createMemoryArchive,
  setActiveArchive,
  saveArchive,
  deleteMemoryArchive,
  updateArchiveThreshold,
  summarizeSingleChatForCharacter,
  summarizeGroupChatForMembers,
  summarizeStoryChatForCharacter,
  upsertShortTermMemory,
  deleteShortTermMemory,
  upsertIndexedMemory,
  deleteIndexedMemory,
  upsertPermanentMemory,
  deletePermanentMemory,
  hasCharacterInteracted,
} = useAppStore();

const selectedCharacterId = ref<string | null>(null);
const selectedArchiveId = ref<string | null>(null);
const memoryTab = ref<'short_term' | 'indexed' | 'permanent'>('indexed');
const searchKeyword = ref('');
const summaryNotice = ref('');
const isSummarizing = ref(false);
const avatarErrorMap = ref<Record<string, boolean>>({});

// Archive creation state
const creatingArchive = ref(false);
const newArchiveName = ref('');

// Drill-down traceback state
const inspectingIndexed = ref<IndexedMemory | null>(null);
const inspectingShortTerm = ref<ShortTermMemory | null>(null);

// Manual add/edit modals (all 3 tiers editable)
const editingShortTerm = ref<ShortTermMemory | null>(null);
const editingIndexed = ref<IndexedMemory | null>(null);
const indexedKeywordsText = ref('');
const editingPermanent = ref<PermanentMemory | null>(null);

// Only characters that have interacted (chat messages or saved memories) appear in Memory Bank
const interactedCharacters = computed(() =>
  characters.value.filter((c) => hasCharacterInteracted(c.id))
);

const selectedCharacter = computed(
  () => characters.value.find((c) => c.id === selectedCharacterId.value) ?? null
);

const characterArchives = computed<MemoryArchive[]>(() => {
  if (!selectedCharacterId.value) return [];
  return memoryArchives.value[selectedCharacterId.value] ?? [];
});

const selectedArchive = computed<MemoryArchive | null>(() => {
  if (!selectedCharacterId.value || !selectedArchiveId.value) return null;
  return (
    characterArchives.value.find((a) => a.id === selectedArchiveId.value) ?? null
  );
});

const sortedIndexedMemories = computed(() => {
  if (!selectedArchive.value) return [];
  const sorted = sortIndexedMemoriesByRecall(selectedArchive.value.indexedMemories);
  const q = searchKeyword.value.trim().toLowerCase();
  if (!q) return sorted;
  return sorted.filter(
    (m) =>
      m.themeTitle.toLowerCase().includes(q) ||
      m.summary.toLowerCase().includes(q) ||
      m.keywords.some((k) => k.toLowerCase().includes(q))
  );
});

const permanentCategoryLabels: Record<PermanentMemoryCategory, string> = {
  personality_base: '人格底色',
  emotional_attitude: '情感态度',
  anniversary: '特殊纪念日',
  milestone: '重要事件',
};

function getCharArchiveCount(characterId: string): number {
  return (memoryArchives.value[characterId] ?? []).length;
}

function getCharTotalMemoryCount(characterId: string): number {
  const list = memoryArchives.value[characterId] ?? [];
  return list.reduce(
    (sum, a) =>
      sum +
      a.shortTermMemories.length +
      a.indexedMemories.length +
      a.permanentMemories.length,
    0
  );
}

function getCharInteractionCount(characterId: string): number {
  const singleCount = singleChats.value[characterId]?.length ?? 0;
  const storyCount = storyChats.value[characterId]?.length ?? 0;
  const groupCount = groupChats.value
    .filter((g) => g.memberIds.includes(characterId))
    .reduce((sum, g) => sum + g.messages.length, 0);
  return singleCount + storyCount + groupCount;
}

function getActiveArchiveName(characterId: string): string {
  const list = memoryArchives.value[characterId] ?? [];
  if (list.length === 0) return '默认存档';
  const activeId = activeArchiveByChar.value[characterId];
  return list.find((a) => a.id === activeId)?.name ?? list[0].name;
}

function getLastActivityDate(characterId: string): string {
  const list = memoryArchives.value[characterId] ?? [];
  const latestArchiveTs = list.reduce((max, a) => Math.max(max, a.updatedAt), 0);
  const singleMsgs = singleChats.value[characterId] ?? [];
  const storyMsgs = storyChats.value[characterId] ?? [];
  const latestSingleTs = singleMsgs[singleMsgs.length - 1]?.createdAt ?? 0;
  const latestStoryTs = storyMsgs[storyMsgs.length - 1]?.createdAt ?? 0;
  const ts = Math.max(latestArchiveTs, latestSingleTs, latestStoryTs);
  if (!ts) return '今日封存';
  const d = new Date(ts);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

function openCharacterArchives(characterId: string) {
  ensureActiveArchive(characterId);
  selectedCharacterId.value = characterId;
  selectedArchiveId.value = null;
  creatingArchive.value = false;
  summaryNotice.value = '';
}

function openArchiveDetail(archiveId: string) {
  selectedArchiveId.value = archiveId;
  memoryTab.value = 'indexed';
  searchKeyword.value = '';
  summaryNotice.value = '';
  inspectingIndexed.value = null;
  inspectingShortTerm.value = null;
}

function handleCreateArchive() {
  if (!selectedCharacterId.value) return;
  const created = createMemoryArchive(selectedCharacterId.value, newArchiveName.value);
  newArchiveName.value = '';
  creatingArchive.value = false;
  openArchiveDetail(created.id);
}

function handleThresholdChange(event: Event) {
  if (!selectedCharacterId.value || !selectedArchive.value) return;
  const value = Number((event.target as HTMLInputElement).value);
  if (!Number.isNaN(value) && value >= 5) {
    updateArchiveThreshold(selectedCharacterId.value, selectedArchive.value.id, value);
  }
}

async function handleOneClickSummarize() {
  if (!selectedCharacterId.value || !selectedArchive.value || isSummarizing.value) return;
  isSummarizing.value = true;
  summaryNotice.value = '';
  try {
    setActiveArchive(selectedCharacterId.value, selectedArchive.value.id);

    const singleRes = await summarizeSingleChatForCharacter(selectedCharacterId.value, {
      archiveId: selectedArchive.value.id,
      force: true,
    });

    const storyRes = await summarizeStoryChatForCharacter(selectedCharacterId.value, {
      archiveId: selectedArchive.value.id,
      force: true,
    });

    let groupMsgCount = 0;
    const joinedGroups = groupChats.value.filter((g) =>
      g.memberIds.includes(selectedCharacterId.value!)
    );
    for (const group of joinedGroups) {
      const gRes = await summarizeGroupChatForMembers(group.id, {
        memberIds: [selectedCharacterId.value],
        force: true,
      });
      groupMsgCount += gRes.messageCount;
    }

    const total = singleRes.count + storyRes.count + groupMsgCount;
    if (total === 0) {
      summaryNotice.value = '当前暂无新增聊天或剧情消息可总结';
    } else {
      summaryNotice.value = `已封存总结 ${total} 条消息并更新三层记忆`;
    }
  } finally {
    isSummarizing.value = false;
  }
}

function formatDateTime(ts: number): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}-${day} ${hh}:${mm}`;
}

function getBoundShortTerms(indexed: IndexedMemory): ShortTermMemory[] {
  if (!selectedArchive.value) return [];
  const idSet = new Set(indexed.shortTermIds);
  return selectedArchive.value.shortTermMemories.filter((s) => idSet.has(s.id));
}

function findRawBindingForShortTerm(stm: ShortTermMemory): RawChatBinding | null {
  if (!selectedArchive.value) return null;
  for (const idxMem of selectedArchive.value.indexedMemories) {
    const found = idxMem.rawBindings.find((r) => r.id === stm.rawBindingId);
    if (found) return found;
  }
  return null;
}

function openEditShortTerm(stm: ShortTermMemory) {
  editingShortTerm.value = JSON.parse(JSON.stringify(stm)) as ShortTermMemory;
}

function saveEditingShortTerm() {
  if (!selectedCharacterId.value || !selectedArchive.value || !editingShortTerm.value) return;
  upsertShortTermMemory(selectedCharacterId.value, selectedArchive.value.id, {
    ...editingShortTerm.value,
    summary: editingShortTerm.value.summary.trim() || '空白记忆记录',
  });
  editingShortTerm.value = null;
}

function openCreateIndexed() {
  if (!selectedCharacterId.value || !selectedArchive.value) return;
  const now = Date.now();
  editingIndexed.value = {
    id: createId('idx'),
    archiveId: selectedArchive.value.id,
    characterId: selectedCharacterId.value,
    source: 'chat',
    themeTitle: '',
    summary: '',
    keywords: [],
    valence: 0.2,
    arousal: 0.5,
    emotionLabel: '温暖',
    weight: 0.7,
    decayRate: 0.08,
    recallCount: 1,
    lastRecalledAt: now,
    shortTermIds: [],
    rawBindings: [],
    createdAt: now,
    updatedAt: now,
  };
  indexedKeywordsText.value = '';
}

function openEditIndexed(mem: IndexedMemory) {
  editingIndexed.value = JSON.parse(JSON.stringify(mem)) as IndexedMemory;
  indexedKeywordsText.value = mem.keywords.join(', ');
}

function saveEditingIndexed() {
  if (!selectedCharacterId.value || !selectedArchive.value || !editingIndexed.value) return;
  const keywords = indexedKeywordsText.value
    .split(/[,，、]/)
    .map((k) => k.trim())
    .filter(Boolean);
  upsertIndexedMemory(selectedCharacterId.value, selectedArchive.value.id, {
    ...editingIndexed.value,
    themeTitle: editingIndexed.value.themeTitle.trim() || '未命名主题事件',
    keywords,
    updatedAt: Date.now(),
  });
  editingIndexed.value = null;
}

function openCreatePermanent() {
  if (!selectedCharacterId.value || !selectedArchive.value) return;
  const now = Date.now();
  editingPermanent.value = {
    id: createId('perm'),
    archiveId: selectedArchive.value.id,
    characterId: selectedCharacterId.value,
    category: 'personality_base',
    title: '',
    content: '',
    importance: 0.85,
    createdAt: now,
    updatedAt: now,
  };
}

function openEditPermanent(mem: PermanentMemory) {
  editingPermanent.value = JSON.parse(JSON.stringify(mem)) as PermanentMemory;
}

function saveEditingPermanent() {
  if (!selectedCharacterId.value || !selectedArchive.value || !editingPermanent.value) return;
  upsertPermanentMemory(selectedCharacterId.value, selectedArchive.value.id, {
    ...editingPermanent.value,
    title: editingPermanent.value.title.trim() || '永久记忆条目',
    updatedAt: Date.now(),
  });
  editingPermanent.value = null;
}

function renameArchive(archive: MemoryArchive) {
  saveArchive({
    ...archive,
    name: archive.name.trim() || '未命名存档',
  });
}
</script>

<template>
  <section aria-label="记忆库应用" class="flex h-full flex-col">
    <!-- LEVEL 3: Archive Detail View (手账页 + 时间轴 + 封存信笺) -->
    <template v-if="selectedCharacter && selectedArchive">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
          @click="selectedArchiveId = null"
        >
          <ChevronLeft :size="18" :stroke-width="2" />
          <span class="whitespace-nowrap shrink-0">存档</span>
        </button>

        <div class="min-w-0 text-center">
          <h1 class="text-sm font-semibold text-theme-ink truncate">
            {{ selectedArchive.name }}
          </h1>
          <p class="text-[11px] text-theme-ink-muted truncate">
            {{ selectedCharacter.name }} · 手账记忆档案
          </p>
        </div>

        <button
          type="button"
          :disabled="isSummarizing"
          class="flex min-h-[40px] items-center gap-1 rounded-xl bg-theme-accent px-3 text-xs font-medium text-theme-on-accent transition-colors hover:bg-theme-accent-deep active:scale-95 disabled:opacity-50"
          @click="handleOneClickSummarize"
        >
          <RefreshCw :size="14" :class="isSummarizing ? 'animate-spin' : ''" />
          <span class="whitespace-nowrap shrink-0">
            {{ isSummarizing ? '封存中...' : '一键总结' }}
          </span>
        </button>
      </div>

      <!-- Journal Threshold Strip & Summary Notice -->
      <div class="shrink-0 space-y-2 border-b border-dashed border-theme-border bg-theme-surface-soft/70 px-4 py-2.5">
        <div class="flex items-center justify-between gap-2 text-xs">
          <span class="text-theme-accent-deep">自动封存总结轮次</span>
          <div class="flex items-center gap-1.5">
            <input
              :value="selectedArchive.summaryThreshold"
              type="number"
              min="5"
              max="500"
              class="w-16 rounded-lg border border-theme-border bg-theme-surface px-2 py-1 text-center text-xs font-medium text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
              @change="handleThresholdChange"
            />
            <span class="text-theme-ink-muted">条</span>
          </div>
        </div>

        <p
          v-if="summaryNotice"
          class="rounded-xl border border-theme-border bg-theme-tint/80 px-3 py-1.5 text-xs text-theme-accent-deep"
        >
          {{ summaryNotice }}
        </p>
      </div>

      <!-- 3-Tier Memory Tabs -->
      <div class="shrink-0 px-4 pt-3">
        <div class="grid grid-cols-3 gap-1 rounded-2xl bg-theme-surface-muted p-1">
          <button
            type="button"
            class="min-h-[38px] rounded-xl text-xs font-medium transition-all duration-150"
            :class="
              memoryTab === 'short_term'
                ? 'bg-theme-surface text-theme-ink shadow-xs'
                : 'text-theme-ink-muted hover:text-theme-ink'
            "
            @click="memoryTab = 'short_term'"
          >
            <span class="whitespace-nowrap">短时记忆</span>
          </button>

          <button
            type="button"
            class="min-h-[38px] rounded-xl text-xs font-medium transition-all duration-150"
            :class="
              memoryTab === 'indexed'
                ? 'bg-theme-surface text-theme-ink shadow-xs'
                : 'text-theme-ink-muted hover:text-theme-ink'
            "
            @click="memoryTab = 'indexed'"
          >
            <span class="whitespace-nowrap">索引记忆</span>
          </button>

          <button
            type="button"
            class="min-h-[38px] rounded-xl text-xs font-medium transition-all duration-150"
            :class="
              memoryTab === 'permanent'
                ? 'bg-theme-surface text-theme-ink shadow-xs'
                : 'text-theme-ink-muted hover:text-theme-ink'
            "
            @click="memoryTab = 'permanent'"
          >
            <span class="whitespace-nowrap">永久记忆</span>
          </button>
        </div>
      </div>

      <!-- Tab Content -->
      <div class="flex-1 overflow-y-auto overscroll-contain px-4 py-3 pb-8">
        <!-- Short-Term Memories (时间轴排版 + 可编辑删除) -->
        <template v-if="memoryTab === 'short_term'">
          <div
            v-if="selectedArchive.shortTermMemories.length === 0"
            class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-theme-border bg-theme-surface-soft/70 py-12 px-5 text-center"
          >
            <Clock :size="26" class="text-theme-accent" />
            <p class="mt-3 text-sm font-medium text-theme-ink">时间轴尚为空白</p>
            <p class="mt-1 max-w-[240px] text-xs leading-relaxed text-theme-ink-muted">
              聊天达到设定轮次或点击右上角「一键总结」后，将沿时间轴记录短时记忆
            </p>
          </div>

          <div v-else class="space-y-3 pt-1">
            <div
              v-for="(stm, idx) in selectedArchive.shortTermMemories"
              :key="stm.id"
              class="flex gap-3"
            >
              <!-- Timeline rail outside card -->
              <div class="flex w-4 shrink-0 flex-col items-center pt-3">
                <span class="h-2.5 w-2.5 rounded-full border-2 border-theme-accent bg-theme-surface" />
                <span
                  v-if="idx < selectedArchive.shortTermMemories.length - 1"
                  class="mt-1 w-px flex-1 bg-theme-border"
                />
              </div>

              <!-- Journal Timeline Card -->
              <article class="min-w-0 flex-1 rounded-2xl border border-theme-border bg-theme-surface p-3.5 shadow-[0_2px_10px_rgba(95,119,141,0.04)]">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-x-2 text-[11px] text-theme-ink-muted">
                      <span class="font-medium">{{ stm.sourceChatTitle }}</span>
                      <span aria-hidden="true">·</span>
                      <span class="tabular-nums">{{ stm.messageCount }} 条</span>
                      <span aria-hidden="true">·</span>
                      <span class="tabular-nums">{{ formatDateTime(stm.createdAt) }}</span>
                    </div>
                  </div>

                  <div class="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      aria-label="修改短时记忆"
                      class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-accent hover:bg-theme-tint-hover hover:text-theme-ink"
                      @click="openEditShortTerm(stm)"
                    >
                      <Edit3 :size="14" />
                    </button>
                    <button
                      type="button"
                      aria-label="删除短时记忆"
                      class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-[#F5ECEA] hover:text-[#B4534B]"
                      @click="deleteShortTermMemory(selectedCharacter.id, selectedArchive.id, stm.id)"
                    >
                      <Trash2 :size="14" />
                    </button>
                  </div>
                </div>

                <p class="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-theme-ink">
                  {{ stm.summary }}
                </p>

                <div class="mt-2.5 flex justify-end border-t border-dashed border-theme-border pt-2">
                  <button
                    type="button"
                    class="flex items-center gap-1 rounded-lg bg-theme-tint px-2.5 py-1 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                    @click="inspectingShortTerm = stm"
                  >
                    <History :size="13" />
                    <span>回溯原始记录</span>
                  </button>
                </div>
              </article>
            </div>
          </div>
        </template>

        <!-- Indexed Memories (封存信笺风 + Ombre-Brain 排序 + 修改删除) -->
        <template v-else-if="memoryTab === 'indexed'">
          <div class="mb-3 flex items-center gap-2">
            <input
              v-model="searchKeyword"
              type="text"
              placeholder="按主题或关键词检索排序..."
              class="min-h-[40px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
            <button
              type="button"
              class="flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep"
              @click="openCreateIndexed"
            >
              <Plus :size="14" />
              <span>新增</span>
            </button>
          </div>

          <div
            v-if="sortedIndexedMemories.length === 0"
            class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-theme-border bg-theme-surface-soft/70 py-10 px-5 text-center"
          >
            <Layers :size="26" class="text-theme-accent" />
            <p class="mt-3 text-sm font-medium text-theme-ink">暂无封存的主题记忆</p>
            <p class="mt-1 max-w-[240px] text-xs leading-relaxed text-theme-ink-muted">
              聊天室总结会自动归纳主题事件与关键词，支持绑定多份原始聊天记录并下钻回溯
            </p>
          </div>

          <div v-else class="space-y-3">
            <article
              v-for="mem in sortedIndexedMemories"
              :key="mem.id"
              class="rounded-2xl border border-theme-border bg-theme-surface p-3.5 shadow-[0_3px_12px_rgba(46,58,70,0.05)]"
            >
              <div class="flex items-start justify-between gap-2 border-b border-dashed border-theme-border pb-2.5">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <Mail :size="13" class="shrink-0 text-theme-accent" />
                    <h2 class="text-sm font-semibold text-theme-ink truncate">
                      {{ mem.themeTitle }}
                    </h2>
                  </div>
                  <div class="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-theme-ink-muted tabular-nums">
                    <span>聊天室</span>
                    <span aria-hidden="true">·</span>
                    <span>召回分 {{ computeRecallScore(mem).toFixed(2) }}</span>
                    <span aria-hidden="true">·</span>
                    <span>留存 {{ Math.round(computeRetentionRatio(mem) * 100) }}%</span>
                    <span aria-hidden="true">·</span>
                    <span>{{ mem.emotionLabel }}</span>
                    <span aria-hidden="true">·</span>
                    <span>唤醒 {{ mem.recallCount }} 次</span>
                  </div>
                </div>

                <div class="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    aria-label="修改索引记忆"
                    class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-accent hover:bg-theme-tint-hover hover:text-theme-ink"
                    @click="openEditIndexed(mem)"
                  >
                    <Edit3 :size="14" />
                  </button>
                  <button
                    type="button"
                    aria-label="删除索引记忆"
                    class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-[#F5ECEA] hover:text-[#B4534B]"
                    @click="deleteIndexedMemory(selectedCharacter.id, selectedArchive.id, mem.id)"
                  >
                    <Trash2 :size="14" />
                  </button>
                </div>
              </div>

              <p class="mt-2.5 whitespace-pre-line text-xs leading-relaxed text-theme-ink">
                {{ mem.summary }}
              </p>

              <div v-if="mem.keywords.length > 0" class="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-theme-accent-deep">
                <span v-for="kw in mem.keywords" :key="kw">#{{ kw }}</span>
              </div>

              <div class="mt-2.5 flex items-center justify-between border-t border-dashed border-theme-border pt-2 text-[11px] text-theme-ink-muted">
                <span class="tabular-nums">
                  绑定 {{ mem.shortTermIds.length }} 份总结 · {{ mem.rawBindings.length }} 份原始记录
                </span>
                <button
                  type="button"
                  class="flex items-center gap-1 rounded-lg bg-theme-tint px-2.5 py-1 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                  @click="inspectingIndexed = mem"
                >
                  <History :size="13" />
                  <span>下钻回溯</span>
                </button>
              </div>
            </article>
          </div>
        </template>

        <!-- Permanent Memories (手账页卡片 + 修改删除) -->
        <template v-else>
          <div class="mb-3 flex items-center justify-between">
            <span class="text-xs text-theme-ink-muted">
              人格底色 · 情感态度 · 纪念日 · 重要事件
            </span>
            <button
              type="button"
              class="flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep"
              @click="openCreatePermanent"
            >
              <Plus :size="14" />
              <span>新增</span>
            </button>
          </div>

          <div
            v-if="selectedArchive.permanentMemories.length === 0"
            class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-theme-border bg-theme-surface-soft/70 py-10 px-5 text-center"
          >
            <BookHeart :size="26" class="text-theme-accent" />
            <p class="mt-3 text-sm font-medium text-theme-ink">手账本暂未写下永久记忆</p>
            <p class="mt-1 max-w-[240px] text-xs leading-relaxed text-theme-ink-muted">
              用于沉淀角色人格底色、对用户的情感态度、特殊纪念日与重要事件
            </p>
          </div>

          <div v-else class="space-y-2.5">
            <article
              v-for="perm in selectedArchive.permanentMemories"
              :key="perm.id"
              class="rounded-2xl border border-theme-border bg-theme-surface p-3.5 shadow-[0_3px_12px_rgba(46,58,70,0.04)]"
            >
              <div class="flex items-start justify-between gap-2 border-b border-dashed border-theme-border pb-2">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 text-[11px] text-theme-ink-muted">
                    <span class="font-medium">{{ permanentCategoryLabels[perm.category] }}</span>
                    <span aria-hidden="true">·</span>
                    <span class="tabular-nums">重要度 {{ Math.round(perm.importance * 100) }}%</span>
                  </div>
                  <h2 class="mt-0.5 text-sm font-semibold text-theme-ink truncate">
                    {{ perm.title }}
                  </h2>
                </div>

                <div class="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    aria-label="修改永久记忆"
                    class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-accent hover:bg-theme-tint-hover hover:text-theme-ink"
                    @click="openEditPermanent(perm)"
                  >
                    <Edit3 :size="14" />
                  </button>
                  <button
                    type="button"
                    aria-label="删除永久记忆"
                    class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-[#F5ECEA] hover:text-[#B4534B]"
                    @click="deletePermanentMemory(selectedCharacter.id, selectedArchive.id, perm.id)"
                  >
                    <Trash2 :size="14" />
                  </button>
                </div>
              </div>

              <p class="mt-2 whitespace-pre-line text-xs leading-relaxed text-theme-ink">
                {{ perm.content }}
              </p>
            </article>
          </div>
        </template>
      </div>
    </template>

    <!-- LEVEL 2: Character's Multi-Archive List View (封存信笺档案袋) -->
    <template v-else-if="selectedCharacter">
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
          @click="selectedCharacterId = null"
        >
          <ChevronLeft :size="18" :stroke-width="2" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">
          {{ selectedCharacter.name }} · 记忆档案
        </h1>

        <button
          type="button"
          class="flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-sm font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
          @click="creatingArchive = !creatingArchive"
        >
          <Plus :size="16" :stroke-width="2.2" />
          <span class="whitespace-nowrap shrink-0">新存档</span>
        </button>
      </div>

      <div class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
        <!-- Create archive inline form -->
        <form
          v-if="creatingArchive"
          class="flex items-center gap-2 rounded-2xl border border-theme-border bg-theme-tint/70 p-3"
          @submit.prevent="handleCreateArchive"
        >
          <input
            v-model="newArchiveName"
            type="text"
            placeholder="输入新存档名称，例如：海边重逢线"
            class="min-h-[40px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-3 text-xs text-theme-ink focus:outline-none"
          />
          <button
            type="submit"
            class="min-h-[40px] shrink-0 rounded-xl bg-theme-accent px-3.5 text-xs font-medium text-theme-on-accent"
          >
            创建
          </button>
        </form>

        <article
          v-for="arch in characterArchives"
          :key="arch.id"
          class="rounded-3xl border p-4 shadow-[0_4px_14px_rgba(46,58,70,0.05)] transition-colors"
          :class="
            activeArchiveByChar[selectedCharacter.id] === arch.id
              ? 'border-theme-accent bg-theme-surface'
              : 'border-theme-border bg-theme-surface-soft/85'
          "
        >
          <div class="flex items-start justify-between gap-2">
            <button
              type="button"
              class="min-w-0 flex-1 text-left"
              @click="openArchiveDetail(arch.id)"
            >
              <div class="flex items-center gap-2">
                <Mail :size="15" class="shrink-0 text-theme-accent" />
                <h2 class="text-base font-semibold text-theme-ink truncate">
                  {{ arch.name }}
                </h2>
                <span
                  v-if="activeArchiveByChar[selectedCharacter.id] === arch.id"
                  class="shrink-0 text-[11px] font-medium text-theme-accent-deep"
                >
                  · 当前关联聊天
                </span>
              </div>
              <div class="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-theme-ink-muted tabular-nums">
                <span>短时 {{ arch.shortTermMemories.length }}</span>
                <span aria-hidden="true">·</span>
                <span>索引 {{ arch.indexedMemories.length }}</span>
                <span aria-hidden="true">·</span>
                <span>永久 {{ arch.permanentMemories.length }}</span>
                <span aria-hidden="true">·</span>
                <span>每 {{ arch.summaryThreshold }} 条触发</span>
              </div>
            </button>

            <div class="flex shrink-0 items-center gap-1">
              <button
                v-if="activeArchiveByChar[selectedCharacter.id] !== arch.id"
                type="button"
                class="min-h-[36px] rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="setActiveArchive(selectedCharacter.id, arch.id)"
              >
                启用
              </button>
              <button
                v-if="characterArchives.length > 1"
                type="button"
                aria-label="删除存档"
                class="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-theme-ink-muted hover:text-[#B4534B]"
                @click="deleteMemoryArchive(selectedCharacter.id, arch.id)"
              >
                <Trash2 :size="15" />
              </button>
            </div>
          </div>

          <div class="mt-3 flex items-center justify-between border-t border-dashed border-theme-border pt-2.5">
            <input
              v-model="arch.name"
              type="text"
              aria-label="修改存档名称"
              class="min-w-0 flex-1 bg-transparent text-xs text-theme-ink-muted focus:text-theme-ink focus:outline-none"
              @change="renameArchive(arch)"
            />
            <button
              type="button"
              class="flex items-center gap-1 rounded-xl bg-theme-tint px-3 py-1.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="openArchiveDetail(arch.id)"
            >
              <FolderOpen :size="14" />
              <span>打开档案</span>
            </button>
          </div>
        </article>
      </div>
    </template>

    <!-- LEVEL 1: Sealed-Days Polaroid & Stationery Card Gallery (仅展示已互动角色) -->
    <template v-else>
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
          @click="emit('back')"
        >
          <ChevronLeft :size="18" :stroke-width="2" />
          <span class="whitespace-nowrap shrink-0">返回</span>
        </button>

        <h1 class="text-base font-semibold text-theme-ink truncate">
          记忆库
        </h1>

        <div class="w-[68px]" aria-hidden="true" />
      </div>

      <div class="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <!-- Empty state: no interacted characters yet -->
        <div
          v-if="interactedCharacters.length === 0"
          class="flex h-full flex-col items-center justify-center py-10 text-center"
        >
          <div class="w-full max-w-[260px] rounded-[26px] border border-theme-border bg-theme-surface p-6 shadow-[0_8px_24px_rgba(46,58,70,0.06)]">
            <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-ink-muted">
              <Brain :size="26" :stroke-width="1.8" />
            </div>
            <h2 class="mt-4 text-base font-semibold text-theme-ink">
              尚无已封存的角色记忆
            </h2>
            <p class="mt-2 text-xs leading-relaxed text-theme-ink-muted">
              在「通讯录」创建角色并前往「聊天」产生互动后，这里会自动生成该角色的独立记忆卡片
            </p>
            <div class="mt-4 border-t border-dashed border-theme-border pt-3 text-[11px] text-theme-ink-muted">
              每位角色拥有各自独立的记忆档案
            </div>
          </div>
        </div>

        <!-- Polaroid + Sealed Letter Character Cards Grid -->
        <div v-else class="grid grid-cols-2 gap-3">
          <button
            v-for="char in interactedCharacters"
            :key="char.id"
            type="button"
            class="group flex flex-col overflow-hidden rounded-[22px] border border-theme-border bg-theme-surface p-2.5 text-left shadow-[0_6px_18px_rgba(46,58,70,0.07)] transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
            @click="openCharacterArchives(char.id)"
          >
            <!-- Polaroid Photo Frame -->
            <div class="relative aspect-square w-full overflow-hidden rounded-2xl border border-theme-border bg-theme-tint">
              <img
                v-if="char.avatar && !avatarErrorMap[char.id]"
                :src="char.avatar"
                :alt="char.name"
                referrerPolicy="no-referrer"
                class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                @error="avatarErrorMap[char.id] = true"
              />
              <div
                v-else
                class="flex h-full w-full items-center justify-center text-theme-accent"
              >
                <User :size="32" :stroke-width="1.6" />
              </div>

              <!-- Subtle wax-seal date stamp -->
              <span
                class="absolute bottom-2 right-2 rounded-lg bg-theme-surface/90 px-2 py-0.5 text-[10px] font-medium text-theme-accent-deep tabular-nums backdrop-blur-xs"
              >
                {{ getLastActivityDate(char.id) }}
              </span>
            </div>

            <!-- Stationery Caption Area -->
            <div class="mt-2.5 flex flex-1 flex-col justify-between px-0.5">
              <div>
                <h2 class="text-sm font-semibold text-theme-ink truncate">
                  {{ char.name }}
                </h2>
                <p class="mt-0.5 text-[11px] text-theme-ink-muted truncate">
                  {{ getActiveArchiveName(char.id) }}
                </p>
              </div>

              <div class="mt-2.5 flex items-center justify-between border-t border-dashed border-theme-border pt-2 text-[11px] text-theme-ink-muted tabular-nums">
                <span>{{ Math.max(1, getCharArchiveCount(char.id)) }} 存档</span>
                <span>
                  {{
                    getCharTotalMemoryCount(char.id) > 0
                      ? `${getCharTotalMemoryCount(char.id)} 记忆`
                      : `${getCharInteractionCount(char.id)} 互动`
                  }}
                </span>
              </div>
            </div>
          </button>
        </div>
      </div>
    </template>

    <!-- Drill-Down Modal: Indexed Memory -> Bound Short-Term & Multiple Raw Chat Logs -->
    <div
      v-if="inspectingIndexed"
      class="absolute inset-0 z-30 flex flex-col bg-theme-bg"
    >
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep"
          @click="inspectingIndexed = null"
        >
          <ChevronLeft :size="18" />
          <span>返回</span>
        </button>
        <h2 class="text-sm font-semibold text-theme-ink truncate">
          下钻回溯 · {{ inspectingIndexed.themeTitle }}
        </h2>
        <div class="w-[60px]" aria-hidden="true" />
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
        <div>
          <h3 class="flex items-center gap-1.5 text-xs font-semibold text-theme-accent-deep">
            <FileText :size="14" />
            <span>绑定的短时记忆总结（{{ getBoundShortTerms(inspectingIndexed).length }}）</span>
          </h3>
          <div
            v-if="getBoundShortTerms(inspectingIndexed).length === 0"
            class="mt-2 rounded-xl border border-dashed border-theme-border p-3 text-xs text-theme-ink-muted"
          >
            暂无绑定的短时记忆
          </div>
          <div v-else class="mt-2 space-y-2">
            <div
              v-for="stm in getBoundShortTerms(inspectingIndexed)"
              :key="stm.id"
              class="rounded-xl border border-theme-border bg-theme-surface p-3 text-xs leading-relaxed text-theme-ink"
            >
              <p class="text-[11px] text-theme-ink-muted">
                {{ stm.sourceChatTitle }} · {{ formatDateTime(stm.createdAt) }}
              </p>
              <p class="mt-1">{{ stm.summary }}</p>
            </div>
          </div>
        </div>

        <div>
          <h3 class="flex items-center gap-1.5 text-xs font-semibold text-theme-accent-deep">
            <History :size="14" />
            <span>关联的原始聊天记录（{{ inspectingIndexed.rawBindings.length }} 份）</span>
          </h3>
          <div
            v-if="inspectingIndexed.rawBindings.length === 0"
            class="mt-2 rounded-xl border border-dashed border-theme-border p-3 text-xs text-theme-ink-muted"
          >
            暂无关联的原始聊天记录
          </div>
          <div v-else class="mt-2 space-y-3">
            <div
              v-for="(binding, bIdx) in inspectingIndexed.rawBindings"
              :key="binding.id"
              class="rounded-2xl border border-theme-border bg-theme-tint/60 p-3"
            >
              <div class="flex items-center justify-between text-[11px] text-theme-accent-deep">
                <span class="font-semibold">
                  原始记录 {{ bIdx + 1 }} · {{ binding.chatTitle }}
                </span>
                <span class="tabular-nums">{{ binding.messages.length }} 条</span>
              </div>
              <div class="mt-2 space-y-1.5 border-t border-theme-border pt-2">
                <div
                  v-for="msg in binding.messages"
                  :key="msg.id"
                  class="text-xs leading-relaxed text-theme-ink"
                >
                  <span class="font-semibold text-theme-accent-deep">{{ msg.senderName }}：</span>
                  <span>{{ msg.content }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Drill-Down Modal: Short-Term Memory -> Original Raw Messages -->
    <div
      v-if="inspectingShortTerm"
      class="absolute inset-0 z-30 flex flex-col bg-theme-bg"
    >
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep"
          @click="inspectingShortTerm = null"
        >
          <ChevronLeft :size="18" />
          <span>返回</span>
        </button>
        <h2 class="text-sm font-semibold text-theme-ink truncate">
          原始聊天记录回溯
        </h2>
        <div class="w-[60px]" aria-hidden="true" />
      </div>

      <div class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
        <div class="rounded-2xl border border-theme-border bg-theme-surface p-3 text-xs leading-relaxed text-theme-ink">
          <p class="font-semibold text-theme-accent-deep">短时总结</p>
          <p class="mt-1">{{ inspectingShortTerm.summary }}</p>
        </div>

        <template v-if="findRawBindingForShortTerm(inspectingShortTerm)">
          <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-tint/60 p-3">
            <div
              v-for="msg in findRawBindingForShortTerm(inspectingShortTerm)?.messages"
              :key="msg.id"
              class="text-xs leading-relaxed text-theme-ink"
            >
              <span class="font-semibold text-theme-accent-deep">{{ msg.senderName }}：</span>
              <span>{{ msg.content }}</span>
            </div>
          </div>
        </template>
        <p v-else class="text-xs text-theme-ink-muted">
          对应的原始记录已随索引记忆移除。
        </p>
      </div>
    </div>

    <!-- Edit Short-Term Memory Overlay -->
    <div
      v-if="editingShortTerm"
      class="absolute inset-0 z-30 flex flex-col bg-theme-bg"
    >
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="min-h-[44px] px-2 text-sm font-medium text-theme-accent-deep"
          @click="editingShortTerm = null"
        >
          取消
        </button>
        <h2 class="text-sm font-semibold text-theme-ink">修改短时记忆</h2>
        <button
          type="button"
          class="min-h-[40px] rounded-xl bg-theme-accent px-3.5 text-xs font-medium text-theme-on-accent"
          @click="saveEditingShortTerm"
        >
          保存
        </button>
      </div>

      <div class="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">来源聊天室</label>
          <input
            v-model="editingShortTerm.sourceChatTitle"
            type="text"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:outline-none"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">短时记忆总结内容</label>
          <textarea
            v-model="editingShortTerm.summary"
            rows="6"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm leading-relaxed text-theme-ink focus:outline-none"
          />
        </div>
      </div>
    </div>

    <!-- Edit/Create Indexed Memory Overlay -->
    <div
      v-if="editingIndexed"
      class="absolute inset-0 z-30 flex flex-col bg-theme-bg"
    >
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="min-h-[44px] px-2 text-sm font-medium text-theme-accent-deep"
          @click="editingIndexed = null"
        >
          取消
        </button>
        <h2 class="text-sm font-semibold text-theme-ink">索引记忆编辑</h2>
        <button
          type="button"
          class="min-h-[40px] rounded-xl bg-theme-accent px-3.5 text-xs font-medium text-theme-on-accent"
          @click="saveEditingIndexed"
        >
          保存
        </button>
      </div>

      <div class="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">主题事件名称</label>
          <input
            v-model="editingIndexed.themeTitle"
            type="text"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:outline-none"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">触发关键词（逗号分隔）</label>
          <input
            v-model="indexedKeywordsText"
            type="text"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:outline-none"
          />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">情绪标签</label>
            <input
              v-model="editingIndexed.emotionLabel"
              type="text"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-xs text-theme-ink focus:outline-none"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">权重 (0.1~1)</label>
            <input
              v-model.number="editingIndexed.weight"
              type="number"
              step="0.05"
              min="0.1"
              max="1"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-xs text-theme-ink tabular-nums focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">记忆摘要</label>
          <textarea
            v-model="editingIndexed.summary"
            rows="4"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:outline-none"
          />
        </div>
      </div>
    </div>

    <!-- Edit/Create Permanent Memory Overlay -->
    <div
      v-if="editingPermanent"
      class="absolute inset-0 z-30 flex flex-col bg-theme-bg"
    >
      <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
        <button
          type="button"
          class="min-h-[44px] px-2 text-sm font-medium text-theme-accent-deep"
          @click="editingPermanent = null"
        >
          取消
        </button>
        <h2 class="text-sm font-semibold text-theme-ink">永久记忆编辑</h2>
        <button
          type="button"
          class="min-h-[40px] rounded-xl bg-theme-accent px-3.5 text-xs font-medium text-theme-on-accent"
          @click="saveEditingPermanent"
        >
          保存
        </button>
      </div>

      <div class="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">分类</label>
          <select
            v-model="editingPermanent.category"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:outline-none"
          >
            <option value="personality_base">人格底色</option>
            <option value="emotional_attitude">对用户的情感态度</option>
            <option value="anniversary">特殊纪念日</option>
            <option value="milestone">重要事件</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">标题</label>
          <input
            v-model="editingPermanent.title"
            type="text"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:outline-none"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">重要度 (0.1~1)</label>
          <input
            v-model.number="editingPermanent.importance"
            type="number"
            step="0.05"
            min="0.1"
            max="1"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-xs text-theme-ink tabular-nums focus:outline-none"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">内容</label>
          <textarea
            v-model="editingPermanent.content"
            rows="4"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink focus:outline-none"
          />
        </div>
      </div>
    </div>
  </section>
</template>
