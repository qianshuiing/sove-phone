<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Copy,
  FlaskConical,
  Plus,
  Search,
  Trash2,
  Upload,
  Download,
  X,
} from 'lucide-vue-next';
import ElasticSwitch from '../components/ElasticSwitch.vue';
import { createId, useAppStore } from '../composables/useAppStore';
import type { WorldBook, WorldBookEntry } from '../types/models';
import {
  exportWorldBookJson,
  importSillyTavernWorldBookFile,
} from '../utils/characterCardIO';
import { simulateWorldBookMatch } from '../utils/chatPromptEngine';
import { estimateTextTokens } from '../utils/sillyTavernEngine';

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const { worldBooks, saveWorldBook, deleteWorldBook } = useAppStore();

const mode = ref<'list' | 'edit'>('list');
const draft = ref<WorldBook>(createEmptyBook());
const listSearch = ref('');
const listFilter = ref<'all' | 'global' | 'local'>('all');

const newBookTag = ref('');
const entryKeyInputs = ref<Record<string, string>>({});
const entrySecondaryInputs = ref<Record<string, string>>({});
const entrySearch = ref('');
const entryFilter = ref<'all' | 'constant' | 'selective' | 'disabled'>('all');
const expandedEntryIds = ref<Record<string, boolean>>({});

const showTriggerTester = ref(false);
const testerInput = ref('');

const importInputRef = ref<HTMLInputElement | null>(null);
const importError = ref('');

function createEmptyEntry(): WorldBookEntry {
  return {
    id: createId('entry'),
    title: '',
    keys: [],
    secondaryKeys: [],
    triggerMode: 'selective',
    position: 'before_char',
    depth: 4,
    order: 100,
    enabled: true,
    content: '',
    role: 'system',
    selectiveLogic: 'and_any',
    caseSensitive: false,
    matchWholeWords: false,
    useRegex: false,
  };
}

function createEmptyBook(): WorldBook {
  const firstEntry = createEmptyEntry();
  return {
    id: createId('wb'),
    name: '',
    description: '',
    isGlobal: false,
    tags: [],
    entries: [firstEntry],
    scanDepth: 8,
    tokenBudget: 0,
    recursiveScanning: false,
    updatedAt: Date.now(),
  };
}

function estimateBookTokens(book: WorldBook): number {
  return book.entries.reduce(
    (sum, e) => (e.enabled ? sum + estimateTextTokens(e.content) : sum),
    0
  );
}

const filteredWorldBooks = computed(() => {
  const q = listSearch.value.trim().toLowerCase();
  return worldBooks.value.filter((book) => {
    if (listFilter.value === 'global' && !book.isGlobal) return false;
    if (listFilter.value === 'local' && book.isGlobal) return false;
    if (!q) return true;
    const inMeta =
      book.name.toLowerCase().includes(q) ||
      book.description.toLowerCase().includes(q) ||
      book.tags.some((t) => t.toLowerCase().includes(q));
    if (inMeta) return true;
    return book.entries.some(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.keys.some((k) => k.toLowerCase().includes(q))
    );
  });
});

const filteredDraftEntries = computed(() => {
  const q = entrySearch.value.trim().toLowerCase();
  return draft.value.entries.filter((entry) => {
    if (entryFilter.value === 'constant' && entry.triggerMode !== 'constant') return false;
    if (entryFilter.value === 'selective' && entry.triggerMode !== 'selective') return false;
    if (entryFilter.value === 'disabled' && entry.enabled) return false;
    if (!q) return true;
    return (
      entry.title.toLowerCase().includes(q) ||
      entry.content.toLowerCase().includes(q) ||
      entry.keys.some((k) => k.toLowerCase().includes(q)) ||
      entry.secondaryKeys.some((k) => k.toLowerCase().includes(q))
    );
  });
});

const draftEstimatedTokens = computed(() => estimateBookTokens(draft.value));

const triggerTestResult = computed(() =>
  simulateWorldBookMatch(draft.value, testerInput.value)
);

function startCreate() {
  const nextBook = createEmptyBook();
  draft.value = nextBook;
  newBookTag.value = '';
  entryKeyInputs.value = {};
  entrySecondaryInputs.value = {};
  entrySearch.value = '';
  entryFilter.value = 'all';
  expandedEntryIds.value = nextBook.entries[0] ? { [nextBook.entries[0].id]: true } : {};
  showTriggerTester.value = false;
  mode.value = 'edit';
}

function startEdit(book: WorldBook) {
  const cloned = JSON.parse(JSON.stringify(book)) as WorldBook;
  cloned.scanDepth = cloned.scanDepth ?? 8;
  cloned.tokenBudget = cloned.tokenBudget ?? 0;
  cloned.recursiveScanning = Boolean(cloned.recursiveScanning);
  cloned.entries = (cloned.entries ?? []).map((e) => ({
    ...e,
    role: e.role ?? 'system',
    selectiveLogic: e.selectiveLogic ?? 'and_any',
    caseSensitive: Boolean(e.caseSensitive),
    matchWholeWords: Boolean(e.matchWholeWords),
    useRegex: Boolean(e.useRegex),
  }));
  draft.value = cloned;
  newBookTag.value = '';
  entryKeyInputs.value = {};
  entrySecondaryInputs.value = {};
  entrySearch.value = '';
  entryFilter.value = 'all';
  expandedEntryIds.value = cloned.entries[0] ? { [cloned.entries[0].id]: true } : {};
  showTriggerTester.value = false;
  mode.value = 'edit';
}

function duplicateBook(book: WorldBook) {
  const cloned = JSON.parse(JSON.stringify(book)) as WorldBook;
  cloned.id = createId('wb');
  cloned.name = `${book.name}（副本）`;
  cloned.isGlobal = false;
  cloned.updatedAt = Date.now();
  cloned.entries = cloned.entries.map((e) => ({ ...e, id: createId('entry') }));
  saveWorldBook(cloned);
}

function triggerImportWorldBook() {
  importError.value = '';
  importInputRef.value?.click();
}

async function handleImportWorldBookFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const imported = await importSillyTavernWorldBookFile(file);
    saveWorldBook(imported);
    importError.value = '';
  } catch (err) {
    importError.value =
      err instanceof Error ? err.message : '世界书导入失败，请检查 JSON / TXT / PNG 文件格式';
  }
}

function addBookTag() {
  const tag = newBookTag.value.trim();
  if (!tag) return;
  if (!draft.value.tags.includes(tag)) {
    draft.value.tags.push(tag);
  }
  newBookTag.value = '';
}

function removeBookTag(tag: string) {
  draft.value.tags = draft.value.tags.filter((t) => t !== tag);
}

function addEntry() {
  const entry = createEmptyEntry();
  draft.value.entries.push(entry);
  expandedEntryIds.value[entry.id] = true;
}

function duplicateEntry(entry: WorldBookEntry) {
  const idx = draft.value.entries.findIndex((e) => e.id === entry.id);
  const copy: WorldBookEntry = {
    ...JSON.parse(JSON.stringify(entry)),
    id: createId('entry'),
    title: entry.title ? `${entry.title}（副本）` : '未命名副本',
  };
  draft.value.entries.splice(idx >= 0 ? idx + 1 : draft.value.entries.length, 0, copy);
  expandedEntryIds.value[copy.id] = true;
}

function moveEntry(entryId: string, delta: -1 | 1) {
  const idx = draft.value.entries.findIndex((e) => e.id === entryId);
  const target = idx + delta;
  if (idx < 0 || target < 0 || target >= draft.value.entries.length) return;
  const arr = [...draft.value.entries];
  const [item] = arr.splice(idx, 1);
  arr.splice(target, 0, item);
  draft.value.entries = arr;
}

function removeEntry(entryId: string) {
  draft.value.entries = draft.value.entries.filter((e) => e.id !== entryId);
}

function toggleEntryExpanded(entryId: string) {
  expandedEntryIds.value[entryId] = !expandedEntryIds.value[entryId];
}

function toggleExpandAllEntries() {
  const allOpen =
    filteredDraftEntries.value.length > 0 &&
    filteredDraftEntries.value.every((e) => expandedEntryIds.value[e.id]);
  const next: Record<string, boolean> = { ...expandedEntryIds.value };
  for (const e of filteredDraftEntries.value) {
    next[e.id] = !allOpen;
  }
  expandedEntryIds.value = next;
}

function addEntryKey(entry: WorldBookEntry, type: 'keys' | 'secondaryKeys') {
  const map = type === 'keys' ? entryKeyInputs : entrySecondaryInputs;
  const raw = (map.value[entry.id] ?? '').trim();
  if (!raw) return;
  const parts = raw
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const part of parts) {
    if (!entry[type].includes(part)) {
      entry[type].push(part);
    }
  }
  map.value[entry.id] = '';
}

function removeEntryKey(entry: WorldBookEntry, type: 'keys' | 'secondaryKeys', key: string) {
  entry[type] = entry[type].filter((k) => k !== key);
}

function handleSave() {
  const name = draft.value.name.trim() || '未命名世界书';
  saveWorldBook({
    ...draft.value,
    name,
    scanDepth: Math.max(1, Math.min(50, Number(draft.value.scanDepth) || 8)),
    tokenBudget: Math.max(0, Number(draft.value.tokenBudget) || 0),
  });
  mode.value = 'list';
}

function toggleGlobalOnList(book: WorldBook) {
  saveWorldBook({
    ...book,
    isGlobal: !book.isGlobal,
  });
}

function positionLabel(pos: WorldBookEntry['position']): string {
  if (pos === 'after_char') return '角色后';
  if (pos === 'at_depth') return '指定深度';
  return '角色前';
}
</script>

<template>
  <section aria-label="世界书应用" class="flex h-full flex-col">
    <input
      ref="importInputRef"
      type="file"
      accept=".json,.png,.txt,application/json,image/png,text/plain"
      class="hidden"
      @change="handleImportWorldBookFile"
    />

    <!-- Top bar: List mode -->
    <div
      v-if="mode === 'list'"
      class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4"
    >
      <button
        type="button"
        class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep transition-colors duration-150 hover:bg-theme-tint-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
        @click="emit('back')"
      >
        <ChevronLeft :size="18" :stroke-width="2" />
        <span class="whitespace-nowrap shrink-0">返回</span>
      </button>

      <h1 class="text-base font-semibold text-theme-ink truncate">
        世界书
      </h1>

      <div class="flex items-center gap-1">
        <button
          type="button"
          class="flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-theme-accent-deep transition-colors duration-150 hover:bg-theme-tint-hover active:scale-95"
          @click="triggerImportWorldBook"
        >
          <Upload :size="15" :stroke-width="2" />
          <span class="whitespace-nowrap shrink-0">导入</span>
        </button>

        <button
          type="button"
          class="flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-theme-accent-deep transition-colors duration-150 hover:bg-theme-tint-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
          @click="startCreate"
        >
          <Plus :size="16" :stroke-width="2.2" />
          <span class="whitespace-nowrap shrink-0">新建</span>
        </button>
      </div>
    </div>

    <!-- Top bar: Edit mode -->
    <div
      v-else
      class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4"
    >
      <button
        type="button"
        class="flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl px-2 text-sm font-medium text-theme-accent-deep transition-colors duration-150 hover:bg-theme-tint-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
        @click="mode = 'list'"
      >
        <ChevronLeft :size="18" :stroke-width="2" />
        <span class="whitespace-nowrap shrink-0">取消</span>
      </button>

      <h1 class="text-base font-semibold text-theme-ink truncate">
        编辑世界书
      </h1>

      <button
        type="button"
        class="min-h-[44px] rounded-xl bg-theme-accent px-4 text-sm font-medium text-theme-on-accent transition-colors duration-150 hover:bg-theme-accent-deep active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
        @click="handleSave"
      >
        <span class="whitespace-nowrap shrink-0">保存</span>
      </button>
    </div>

    <div
      v-if="importError && mode === 'list'"
      role="alert"
      class="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#DFC4BF] bg-[#F7ECEA] px-3 py-2 text-xs text-[#8D4942]"
    >
      <span class="truncate">{{ importError }}</span>
      <button type="button" aria-label="关闭提示" class="shrink-0 p-1" @click="importError = ''">
        <X :size="14" />
      </button>
    </div>

    <!-- List View Body -->
    <div
      v-if="mode === 'list'"
      class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 pb-16"
    >
      <!-- Search + Filter Strip -->
      <div v-if="worldBooks.length > 0" class="space-y-2">
        <div class="relative">
          <Search
            :size="15"
            class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-theme-ink-muted"
          />
          <input
            v-model="listSearch"
            type="search"
            placeholder="搜索世界书名称、标签或条目关键词..."
            class="w-full rounded-2xl border border-theme-border bg-theme-surface py-2 pl-9 pr-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div class="grid grid-cols-3 gap-1 rounded-2xl border border-theme-border bg-theme-surface-soft p-1">
          <button
            v-for="tab in ([
              { id: 'all', label: `全部 (${worldBooks.length})` },
              { id: 'global', label: '全局生效' },
              { id: 'local', label: '角色绑定' },
            ] as const)"
            :key="tab.id"
            type="button"
            class="min-h-[32px] rounded-xl text-[11px] font-medium whitespace-nowrap transition-colors"
            :class="
              listFilter === tab.id
                ? 'bg-theme-surface text-theme-ink shadow-xs'
                : 'text-theme-ink-muted hover:text-theme-ink'
            "
            @click="listFilter = tab.id"
          >
            {{ tab.label }}
          </button>
        </div>
      </div>

      <div
        v-if="worldBooks.length === 0"
        class="flex h-full min-h-[280px] flex-col items-center justify-center py-10 text-center"
      >
        <div class="flex h-15 w-15 items-center justify-center rounded-[20px] border border-theme-border bg-theme-tint text-theme-ink-muted">
          <BookOpen :size="26" :stroke-width="1.8" />
        </div>
        <h2 class="mt-4 text-base font-semibold text-theme-ink">
          暂无世界书
        </h2>
        <p class="mt-1.5 max-w-[230px] text-sm leading-relaxed text-theme-ink-muted">
          可保存多部世界书并配置触发词、扫描深度与预算，供角色关联
        </p>
        <button
          type="button"
          class="mt-5 flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-theme-accent px-5 text-sm font-medium text-theme-on-accent transition-colors duration-150 hover:bg-theme-accent-deep active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
          @click="startCreate"
        >
          <Plus :size="16" :stroke-width="2" />
          <span class="whitespace-nowrap shrink-0">新建世界书</span>
        </button>
      </div>

      <div
        v-else-if="filteredWorldBooks.length === 0"
        class="rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft/50 px-4 py-8 text-center text-xs text-theme-ink-muted"
      >
        没有匹配当前筛选条件的世界书
      </div>

      <div v-else class="space-y-2.5">
        <article
          v-for="book in filteredWorldBooks"
          :key="book.id"
          class="rounded-2xl border border-theme-border bg-theme-surface p-3.5 transition-colors duration-150"
        >
          <div class="flex items-start justify-between gap-2">
            <button
              type="button"
              class="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60 rounded-lg"
              @click="startEdit(book)"
            >
              <h2 class="text-sm font-semibold text-theme-ink truncate">
                {{ book.name }}
              </h2>
              <p
                v-if="book.description"
                class="mt-1 line-clamp-2 text-xs leading-relaxed text-theme-ink-muted"
              >
                {{ book.description }}
              </p>
              <div class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-theme-ink-muted tabular-nums">
                <span>{{ book.entries.length }} 条目</span>
                <span aria-hidden="true">·</span>
                <span>{{ book.entries.filter((e) => e.enabled && e.triggerMode === 'constant').length }} 常驻</span>
                <span aria-hidden="true">·</span>
                <span>约 {{ estimateBookTokens(book) }} tok</span>
                <template v-if="book.recursiveScanning">
                  <span aria-hidden="true">·</span>
                  <span>递归扫描</span>
                </template>
                <template v-if="book.tags.length > 0">
                  <span aria-hidden="true">·</span>
                  <span class="truncate">{{ book.tags.join(' / ') }}</span>
                </template>
              </div>
            </button>

            <div class="flex shrink-0 flex-col items-end gap-2">
              <div class="flex items-center gap-1.5">
                <span class="text-[11px] font-medium text-theme-ink-muted whitespace-nowrap">
                  全局
                </span>
                <ElasticSwitch
                  :model-value="book.isGlobal"
                  aria-label="开启或关闭全局世界书"
                  size="sm"
                  @update:model-value="toggleGlobalOnList(book)"
                />
              </div>

              <div class="flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="复制世界书"
                  title="复制副本"
                  class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover hover:text-theme-accent-deep"
                  @click="duplicateBook(book)"
                >
                  <Copy :size="14" />
                </button>
                <button
                  type="button"
                  aria-label="导出世界书 JSON"
                  title="导出 JSON"
                  class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover hover:text-theme-accent-deep"
                  @click="exportWorldBookJson(book)"
                >
                  <Download :size="14" />
                </button>
                <button
                  type="button"
                  aria-label="删除世界书"
                  title="删除"
                  class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-[#F7ECEA] hover:text-[#B4534B]"
                  @click="deleteWorldBook(book.id)"
                >
                  <Trash2 :size="14" />
                </button>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>

    <!-- Edit View Body -->
    <div
      v-else
      class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 pb-16"
    >
      <!-- Basic info & Strategy -->
      <div class="space-y-3 rounded-3xl border border-theme-border bg-theme-surface p-4">
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            世界书名称
          </label>
          <input
            v-model="draft.name"
            type="text"
            placeholder="例如：海滨小镇设定集"
            class="mt-1.5 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div class="flex min-h-[42px] items-center justify-between gap-3 rounded-xl border border-theme-border bg-theme-bg px-3 py-2">
          <span class="text-xs font-medium text-theme-accent-deep">全局自动激活（对所有角色生效）</span>
          <ElasticSwitch
            :model-value="draft.isGlobal"
            aria-label="是否为全局世界书"
            size="sm"
            @update:model-value="draft.isGlobal = $event"
          />
        </div>

        <!-- Scan Strategy Controls -->
        <div class="grid grid-cols-2 gap-2.5 border-t border-theme-border pt-3">
          <div>
            <label class="block text-[11px] font-medium text-theme-accent-deep">
              扫描消息深度 (条)
            </label>
            <input
              v-model.number="draft.scanDepth"
              type="number"
              min="1"
              max="50"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-1.5 text-xs text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-[11px] font-medium text-theme-accent-deep">
              Token 预算上限 (0=不限)
            </label>
            <input
              v-model.number="draft.tokenBudget"
              type="number"
              min="0"
              step="100"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-1.5 text-xs text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
            />
          </div>
        </div>

        <div class="flex min-h-[40px] items-center justify-between gap-3 rounded-xl border border-theme-border bg-theme-surface-soft/75 px-3 py-2">
          <div>
            <p class="text-xs font-medium text-theme-accent-deep">递归联动扫描</p>
            <p class="text-[10px] text-theme-ink-muted">已触发条目正文中的关键词可链式唤醒后续条目</p>
          </div>
          <ElasticSwitch
            :model-value="Boolean(draft.recursiveScanning)"
            aria-label="开启递归联动扫描"
            size="sm"
            @update:model-value="draft.recursiveScanning = $event"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            世界书简介
          </label>
          <textarea
            v-model="draft.description"
            rows="2"
            placeholder="简要说明世界观背景..."
            class="mt-1 w-full resize-none rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <!-- Extra Tags for World Book -->
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            分类标签
          </label>
          <div class="mt-1 flex gap-2">
            <input
              v-model="newBookTag"
              type="text"
              placeholder="输入标签后点击添加"
              class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 py-1.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              @keydown.enter.prevent="addBookTag"
            />
            <button
              type="button"
              class="min-h-[36px] shrink-0 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="addBookTag"
            >
              添加
            </button>
          </div>

          <div v-if="draft.tags.length > 0" class="mt-2 flex flex-wrap gap-1.5">
            <button
              v-for="tag in draft.tags"
              :key="tag"
              type="button"
              class="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 py-0.5 text-xs text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="removeBookTag(tag)"
            >
              <span>{{ tag }}</span>
              <X :size="11" />
            </button>
          </div>
        </div>
      </div>

      <!-- Trigger Simulator Panel -->
      <div class="rounded-3xl border border-theme-border bg-theme-surface p-3.5">
        <button
          type="button"
          class="flex w-full items-center justify-between gap-2 text-xs font-semibold text-theme-accent-deep"
          @click="showTriggerTester = !showTriggerTester"
        >
          <span class="flex items-center gap-1.5">
            <FlaskConical :size="14" />
            <span>关键词触发调试器（模拟测试）</span>
          </span>
          <ChevronUp v-if="showTriggerTester" :size="15" />
          <ChevronDown v-else :size="15" />
        </button>

        <div v-if="showTriggerTester" class="mt-3 space-y-2.5">
          <textarea
            v-model="testerInput"
            rows="2"
            placeholder="输入一段模拟对话文本，实时检测哪些世界书条目会被激活..."
            class="w-full rounded-xl border border-theme-border bg-theme-bg p-2.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />

          <div class="rounded-xl border border-theme-border bg-theme-surface-soft/80 p-2.5 text-xs">
            <div class="flex items-center justify-between text-[11px] text-theme-ink-muted tabular-nums">
              <span>命中 {{ triggerTestResult.matched.length }} 条</span>
              <span>
                共计 {{ triggerTestResult.totalTokens }} tok
                <template v-if="triggerTestResult.budgetTokens > 0">
                  / 上限 {{ triggerTestResult.budgetTokens }}
                </template>
                <template v-if="triggerTestResult.trimmedCount > 0">
                  （已裁剪 {{ triggerTestResult.trimmedCount }} 条）
                </template>
              </span>
            </div>

            <p v-if="triggerTestResult.matched.length === 0" class="mt-1.5 text-[11px] text-theme-ink-muted">
              当前输入未命中关键词条目（启用常驻条目会随对话自动激活）
            </p>
            <ul v-else class="mt-2 space-y-1">
              <li
                v-for="hit in triggerTestResult.matched"
                :key="hit.id"
                class="flex items-center justify-between gap-2 rounded-lg bg-theme-surface px-2.5 py-1.5 text-[11px]"
              >
                <span class="min-w-0 truncate font-medium text-theme-ink">{{ hit.title }}</span>
                <span class="shrink-0 text-theme-ink-muted tabular-nums">
                  {{ hit.isConstant ? '常驻' : hit.pass > 1 ? `递归第${hit.pass}轮` : '首轮命中' }} · {{ positionLabel(hit.position) }} · ~{{ hit.tokens }} tok
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <!-- SillyTavern-style Collapsible Entries -->
      <div class="space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold text-theme-ink">
              条目设定
            </h2>
            <p class="text-[11px] text-theme-ink-muted tabular-nums">
              共 {{ draft.entries.length }} 条 · 约 {{ draftEstimatedTokens }} tokens
            </p>
          </div>

          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="min-h-[36px] rounded-xl border border-theme-border bg-theme-surface px-2.5 text-[11px] font-medium text-theme-ink-muted hover:text-theme-ink"
              @click="toggleExpandAllEntries"
            >
              展开/收起
            </button>
            <button
              type="button"
              class="flex min-h-[36px] items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="addEntry"
            >
              <Plus :size="14" />
              <span class="whitespace-nowrap shrink-0">加条目</span>
            </button>
          </div>
        </div>

        <!-- Entry Search & Filter -->
        <div class="space-y-2">
          <div class="relative">
            <Search
              :size="14"
              class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-theme-ink-muted"
            />
            <input
              v-model="entrySearch"
              type="search"
              placeholder="过滤条目名称、触发词或正文..."
              class="w-full rounded-xl border border-theme-border bg-theme-surface py-1.5 pl-8 pr-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-4 gap-1 rounded-xl border border-theme-border bg-theme-surface-soft p-1">
            <button
              v-for="tab in ([
                { id: 'all', label: '全部' },
                { id: 'constant', label: '常驻' },
                { id: 'selective', label: '关键词' },
                { id: 'disabled', label: '停用' },
              ] as const)"
              :key="tab.id"
              type="button"
              class="min-h-[28px] rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors"
              :class="
                entryFilter === tab.id
                  ? 'bg-theme-surface text-theme-ink shadow-xs'
                  : 'text-theme-ink-muted'
              "
              @click="entryFilter = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>
        </div>

        <div
          v-for="(entry, index) in filteredDraftEntries"
          :key="entry.id"
          class="overflow-hidden rounded-2xl border border-theme-border bg-theme-surface"
        >
          <!-- Collapsible Entry Header -->
          <div class="flex items-center justify-between gap-2 px-3.5 py-2.5">
            <button
              type="button"
              class="min-w-0 flex-1 text-left"
              @click="toggleEntryExpanded(entry.id)"
            >
              <div class="flex items-center gap-1.5">
                <span
                  class="text-xs font-semibold truncate"
                  :class="entry.enabled ? 'text-theme-ink' : 'text-theme-ink-muted line-through'"
                >
                  {{ entry.title || entry.keys[0] || `条目 ${index + 1}` }}
                </span>
              </div>
              <p class="mt-0.5 text-[11px] text-theme-ink-muted truncate tabular-nums">
                {{ entry.triggerMode === 'constant' ? '常驻' : `关键词(${entry.keys.length})` }}
                · {{ positionLabel(entry.position) }}
                · 权重 {{ entry.order }}
                · ~{{ estimateTextTokens(entry.content) }} tok
              </p>
            </button>

            <div class="flex shrink-0 items-center gap-1">
              <button
                type="button"
                class="min-h-[30px] rounded-lg border px-2 text-[11px] font-medium transition-colors"
                :class="
                  entry.enabled
                    ? 'border-theme-border bg-theme-tint text-theme-accent-deep'
                    : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted'
                "
                @click="entry.enabled = !entry.enabled"
              >
                {{ entry.enabled ? '启用' : '停用' }}
              </button>

              <button
                type="button"
                aria-label="上移条目"
                class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover"
                @click="moveEntry(entry.id, -1)"
              >
                <ArrowUp :size="13" />
              </button>
              <button
                type="button"
                aria-label="下移条目"
                class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover"
                @click="moveEntry(entry.id, 1)"
              >
                <ArrowDown :size="13" />
              </button>
              <button
                type="button"
                aria-label="复制条目"
                class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover"
                @click="duplicateEntry(entry)"
              >
                <Copy :size="13" />
              </button>
              <button
                v-if="draft.entries.length > 1"
                type="button"
                aria-label="删除条目"
                class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-[#F7ECEA] hover:text-[#B4534B]"
                @click="removeEntry(entry.id)"
              >
                <Trash2 :size="13" />
              </button>
              <button
                type="button"
                :aria-label="expandedEntryIds[entry.id] ? '收起条目' : '展开条目'"
                class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover"
                @click="toggleEntryExpanded(entry.id)"
              >
                <ChevronUp v-if="expandedEntryIds[entry.id]" :size="15" />
                <ChevronDown v-else :size="15" />
              </button>
            </div>
          </div>

          <!-- Expanded Entry Form -->
          <div
            v-if="expandedEntryIds[entry.id]"
            class="space-y-3 border-t border-theme-border bg-theme-bg/60 p-3.5"
          >
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">
                条目名称 / 备注
              </label>
              <input
                v-model="entry.title"
                type="text"
                placeholder="例如：旧灯塔传说"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
            </div>

            <!-- Primary Keys -->
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">
                主关键词标签（触发词）
              </label>
              <div class="mt-1 flex gap-2">
                <input
                  v-model="entryKeyInputs[entry.id]"
                  type="text"
                  placeholder="输入关键词，支持逗号分隔"
                  class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                  @keydown.enter.prevent="addEntryKey(entry, 'keys')"
                />
                <button
                  type="button"
                  class="min-h-[36px] shrink-0 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep"
                  @click="addEntryKey(entry, 'keys')"
                >
                  添加
                </button>
              </div>
              <div v-if="entry.keys.length > 0" class="mt-2 flex flex-wrap gap-1.5">
                <button
                  v-for="k in entry.keys"
                  :key="k"
                  type="button"
                  class="inline-flex min-h-[26px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 py-0.5 text-xs text-theme-accent-deep"
                  @click="removeEntryKey(entry, 'keys', k)"
                >
                  <span>{{ k }}</span>
                  <X :size="11" />
                </button>
              </div>
            </div>

            <!-- Secondary Keys -->
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">
                次要过滤标签（可选）
              </label>
              <div class="mt-1 flex gap-2">
                <input
                  v-model="entrySecondaryInputs[entry.id]"
                  type="text"
                  placeholder="次要关键词，支持逗号分隔"
                  class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                  @keydown.enter.prevent="addEntryKey(entry, 'secondaryKeys')"
                />
                <button
                  type="button"
                  class="min-h-[36px] shrink-0 rounded-xl border border-theme-border bg-theme-surface px-3 text-xs font-medium text-theme-accent-deep"
                  @click="addEntryKey(entry, 'secondaryKeys')"
                >
                  添加
                </button>
              </div>
              <div v-if="entry.secondaryKeys.length > 0" class="mt-2 flex flex-wrap gap-1.5">
                <button
                  v-for="sk in entry.secondaryKeys"
                  :key="sk"
                  type="button"
                  class="inline-flex min-h-[26px] items-center gap-1 rounded-lg border border-theme-border bg-theme-surface px-2 py-0.5 text-xs text-theme-ink-muted"
                  @click="removeEntryKey(entry, 'secondaryKeys', sk)"
                >
                  <span>{{ sk }}</span>
                  <X :size="11" />
                </button>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="block text-xs font-medium text-theme-accent-deep">触发方式</label>
                <select
                  v-model="entry.triggerMode"
                  class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-2.5 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                >
                  <option value="selective">关键词触发</option>
                  <option value="constant">常驻激活</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-medium text-theme-accent-deep">插入位置</label>
                <select
                  v-model="entry.position"
                  class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-2.5 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                >
                  <option value="before_char">角色定义前</option>
                  <option value="after_char">角色定义后</option>
                  <option value="at_depth">指定深度</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="block text-xs font-medium text-theme-accent-deep">排序权重</label>
                <input
                  v-model.number="entry.order"
                  type="number"
                  class="mt-1 w-full rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-xs text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
                />
              </div>

              <div v-if="entry.position === 'at_depth'">
                <label class="block text-xs font-medium text-theme-accent-deep">插入深度 &amp; 角色</label>
                <div class="mt-1 flex gap-1.5">
                  <input
                    v-model.number="entry.depth"
                    type="number"
                    min="0"
                    class="w-14 rounded-xl border border-theme-border bg-theme-surface px-2 py-2 text-xs text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
                  />
                  <select
                    v-model="entry.role"
                    class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface px-2 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                  >
                    <option value="system">system</option>
                    <option value="user">user</option>
                    <option value="assistant">assistant</option>
                  </select>
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
              <select
                v-model="entry.selectiveLogic"
                class="rounded-xl border border-theme-border bg-theme-surface px-2.5 py-1.5 text-[11px] text-theme-ink focus:outline-none"
              >
                <option value="and_any">次要逻辑：AND ANY（任一命中）</option>
                <option value="and_all">次要逻辑：AND ALL（全部命中）</option>
                <option value="not_any">次要逻辑：NOT ANY（全不命中）</option>
                <option value="not_all">次要逻辑：NOT ALL（非全命中）</option>
              </select>

              <div class="flex flex-wrap items-center gap-2.5 text-[11px] text-theme-ink-muted">
                <label class="flex cursor-pointer items-center gap-1">
                  <input v-model="entry.caseSensitive" type="checkbox" class="accent-theme-accent" />
                  <span>大小写</span>
                </label>
                <label class="flex cursor-pointer items-center gap-1">
                  <input v-model="entry.matchWholeWords" type="checkbox" class="accent-theme-accent" />
                  <span>整词</span>
                </label>
                <label class="flex cursor-pointer items-center gap-1">
                  <input v-model="entry.useRegex" type="checkbox" class="accent-theme-accent" />
                  <span>正则</span>
                </label>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between text-xs">
                <label class="font-medium text-theme-accent-deep">设定内容</label>
                <span class="text-[11px] text-theme-ink-muted tabular-nums">
                  约 {{ estimateTextTokens(entry.content) }} tokens
                </span>
              </div>
              <textarea
                v-model="entry.content"
                rows="3"
                placeholder="编写该条目的详细设定内容..."
                class="mt-1 w-full resize-y rounded-xl border border-theme-border bg-theme-surface px-3 py-2 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
