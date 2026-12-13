<script setup lang="ts">
import { ref } from 'vue';
import {
  ChevronLeft,
  FileUp,
  ImagePlus,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-vue-next';
import { createId, useAppStore } from '../composables/useAppStore';
import type {
  CharacterCard,
  SimulatorStatusItem,
  SimulatorWorldData,
  SimulatorWorldNpc,
  StRegexScript,
  WorldBook,
  WorldBookEntry,
} from '../types/models';
import { importSillyTavernWorldBookFile } from '../utils/characterCardIO';

export type { SimulatorStatusItem, SimulatorWorldData, SimulatorWorldNpc };

type EditorSectionId =
  | 'basic'
  | 'characters'
  | 'opening'
  | 'status'
  | 'instruction'
  | 'worldbook'
  | 'rules';

const props = defineProps<{
  initialWorld: SimulatorWorldData;
}>();

const emit = defineEmits<{
  (e: 'back'): void;
  (e: 'save', world: SimulatorWorldData): void;
}>();

const {
  worldBooks,
} = useAppStore();

function cloneRegexScript(script: StRegexScript): StRegexScript {
  return {
    ...script,
    trimStrings: Array.isArray(script.trimStrings) ? [...script.trimStrings] : [],
    placement: Array.isArray(script.placement) ? [...script.placement] : [2],
  };
}

function cloneWorld(source: SimulatorWorldData): SimulatorWorldData {
  return {
    id: source.id,
    name: source.name,
    summary: source.summary,
    authorNote: source.authorNote || '',
    styleOutputNote: source.styleOutputNote || '',
    cover: source.cover,
    tags: [...source.tags],
    characters: source.characters.map((c) => ({ ...c })),
    openingSetting: source.openingSetting,
    alternateGreetings: Array.isArray(source.alternateGreetings)
      ? [...source.alternateGreetings]
      : [],
    activeGreetingIndex: typeof source.activeGreetingIndex === 'number' ? source.activeGreetingIndex : 0,
    statusBars: source.statusBars.map((s) => ({ ...s })),
    systemInstruction: source.systemInstruction,
    worldBook: {
      id: source.worldBook.id,
      name: source.worldBook.name,
      description: source.worldBook.description,
      isGlobal: source.worldBook.isGlobal,
      tags: [...source.worldBook.tags],
      entries: source.worldBook.entries.map((entry) => ({
        ...entry,
        keys: [...entry.keys],
        secondaryKeys: [...entry.secondaryKeys],
      })),
      updatedAt: source.worldBook.updatedAt,
    },
    extraWorldBookIds: Array.isArray(source.extraWorldBookIds)
      ? [...source.extraWorldBookIds]
      : [],
    regexScripts: Array.isArray(source.regexScripts)
      ? source.regexScripts.map(cloneRegexScript)
      : [],
    winLossRules: source.winLossRules,
    antiLeak: source.antiLeak !== false,
    ...(source.displaySettings ? { displaySettings: { ...source.displaySettings } } : {}),
    selectedApiId: source.selectedApiId || '',
    selectedPresetId: source.selectedPresetId || '',
    selectedMaskId: source.selectedMaskId || '',
    ...(source.sourceCard ? { sourceCard: JSON.parse(JSON.stringify(source.sourceCard)) } : {}),
  };
}

const draft = ref<SimulatorWorldData>(cloneWorld(props.initialWorld));
const activeSection = ref<EditorSectionId>('basic');
const newTagInput = ref('');
const newWbTagInput = ref('');
const wbKeyInputs = ref<Record<string, string>>({});
const wbSecondaryInputs = ref<Record<string, string>>({});
const wbImportError = ref('');
const wbImportNotice = ref('');
const coverFileInput = ref<HTMLInputElement | null>(null);
const wbFileInput = ref<HTMLInputElement | null>(null);

const SECTIONS: { id: EditorSectionId; label: string; secondary?: boolean }[] = [
  { id: 'basic', label: '基本信息' },
  { id: 'characters', label: '角色' },
  { id: 'opening', label: '开局设定' },
  { id: 'status', label: '状态栏' },
  { id: 'instruction', label: '系统指令' },
  { id: 'worldbook', label: '世界书' },
  { id: 'rules', label: '输赢规则', secondary: true },
];

function createUid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function createEmptyWorldBookEntry(): WorldBookEntry {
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
  };
}

function handleCoverFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      draft.value.cover = reader.result;
    }
  };
  reader.readAsDataURL(file);
  input.value = '';
}

function addTag() {
  const value = newTagInput.value.trim();
  if (!value) return;
  if (!draft.value.tags.includes(value)) {
    draft.value.tags.push(value);
  }
  newTagInput.value = '';
}

function removeTag(tag: string) {
  draft.value.tags = draft.value.tags.filter((t) => t !== tag);
}

function addCharacter() {
  draft.value.characters.push({
    id: createUid('npc'),
    name: '',
    description: '',
  });
}

function removeCharacter(id: string) {
  draft.value.characters = draft.value.characters.filter((c) => c.id !== id);
}

function addStatusItem() {
  draft.value.statusBars.push({
    id: createUid('stat'),
    label: '',
    value: '',
  });
}

function removeStatusItem(id: string) {
  draft.value.statusBars = draft.value.statusBars.filter((s) => s.id !== id);
}

function addWorldBookTag() {
  const value = newWbTagInput.value.trim();
  if (!value) return;
  if (!draft.value.worldBook.tags.includes(value)) {
    draft.value.worldBook.tags.push(value);
  }
  newWbTagInput.value = '';
}

function removeWorldBookTag(tag: string) {
  draft.value.worldBook.tags = draft.value.worldBook.tags.filter((t) => t !== tag);
}

function addWorldBookEntry() {
  draft.value.worldBook.entries.push(createEmptyWorldBookEntry());
}

function removeWorldBookEntry(id: string) {
  draft.value.worldBook.entries = draft.value.worldBook.entries.filter((e) => e.id !== id);
}

function addEntryKey(entry: WorldBookEntry, type: 'keys' | 'secondaryKeys') {
  const map = type === 'keys' ? wbKeyInputs : wbSecondaryInputs;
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

function toggleExtraWorldBook(bookId: string) {
  if (!Array.isArray(draft.value.extraWorldBookIds)) {
    draft.value.extraWorldBookIds = [];
  }
  const idx = draft.value.extraWorldBookIds.indexOf(bookId);
  if (idx >= 0) {
    draft.value.extraWorldBookIds.splice(idx, 1);
  } else {
    draft.value.extraWorldBookIds.push(bookId);
  }
}

async function handleImportWorldBookFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  wbImportError.value = '';
  wbImportNotice.value = '';
  if (!file) return;

  try {
    const imported = await importSillyTavernWorldBookFile(file);
    if (!draft.value.worldBook.name.trim() && imported.name) {
      draft.value.worldBook.name = imported.name;
    }
    if (!draft.value.worldBook.description.trim() && imported.description) {
      draft.value.worldBook.description = imported.description;
    }
    for (const tag of imported.tags) {
      if (!draft.value.worldBook.tags.includes(tag)) {
        draft.value.worldBook.tags.push(tag);
      }
    }
    draft.value.worldBook.entries.push(...imported.entries);
    draft.value.worldBook.updatedAt = Date.now();
    wbImportNotice.value = `已导入 ${imported.entries.length} 条酒馆世界书条目（仅保存在当前模拟器卡片内）`;
  } catch (err) {
    wbImportError.value = err instanceof Error ? err.message : '导入酒馆世界书失败';
  } finally {
    input.value = '';
  }
}

function addAlternateGreeting() {
  if (!Array.isArray(draft.value.alternateGreetings)) {
    draft.value.alternateGreetings = [];
  }
  draft.value.alternateGreetings.push('');
}

function removeAlternateGreeting(idx: number) {
  if (!Array.isArray(draft.value.alternateGreetings)) return;
  draft.value.alternateGreetings.splice(idx, 1);
  if ((draft.value.activeGreetingIndex ?? 0) > draft.value.alternateGreetings.length) {
    draft.value.activeGreetingIndex = 0;
  }
}

function toggleRegexScript(idx: number) {
  const list = draft.value.regexScripts;
  if (!list || !list[idx]) return;
  list[idx].disabled = !list[idx].disabled;
}

function removeRegexScript(idx: number) {
  if (!Array.isArray(draft.value.regexScripts)) return;
  draft.value.regexScripts.splice(idx, 1);
}

function handleSave() {
  draft.value.worldBook.updatedAt = Date.now();
  if (Array.isArray(draft.value.alternateGreetings)) {
    draft.value.alternateGreetings = draft.value.alternateGreetings
      .map((g) => g.trim())
      .filter(Boolean);
  }
  emit('save', cloneWorld(draft.value));
}
</script>

<template>
  <section
    aria-label="编辑世界"
    class="absolute inset-0 z-40 flex flex-col bg-theme-bg text-theme-ink"
  >
    <!-- Top Header -->
    <header class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border bg-theme-bg px-3">
      <button
        type="button"
        class="flex min-h-[36px] items-center gap-1 rounded-xl px-2 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
        @click="emit('back')"
      >
        <ChevronLeft :size="16" />
        <span>返回</span>
      </button>

      <h1 class="text-sm font-semibold text-theme-ink">
        编辑世界
      </h1>

      <button
        type="button"
        class="flex min-h-[32px] items-center rounded-xl bg-theme-accent-deep px-3 text-xs font-medium text-theme-on-accent transition-colors hover:bg-theme-accent-deep active:scale-95"
        @click="handleSave"
      >
        保存
      </button>
    </header>

    <!-- Section Switcher Tabs -->
    <nav
      aria-label="编辑世界分区"
      class="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-theme-border bg-theme-surface-soft px-3 py-1.5"
    >
      <button
        v-for="sec in SECTIONS"
        :key="sec.id"
        type="button"
        class="shrink-0 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors"
        :class="
          activeSection === sec.id
            ? 'bg-theme-accent-deep text-theme-on-accent'
            : sec.secondary
              ? 'text-theme-ink-muted hover:bg-theme-tint-hover hover:text-theme-accent-deep'
              : 'text-theme-accent-deep hover:bg-theme-tint-hover'
        "
        @click="activeSection = sec.id"
      >
        {{ sec.label }}
      </button>
    </nav>

    <!-- Main Form Area -->
    <div class="flex-1 overflow-y-auto px-4 pb-16 pt-3">
      <!-- 1. 基本信息 -->
      <div v-if="activeSection === 'basic'" class="space-y-4">
        <!-- 展示（类似单人头像） -->
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            展示（类似单人头像）
          </label>
          <div class="mt-2 flex items-center gap-3">
            <div class="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-theme-border bg-theme-surface-soft text-theme-accent">
              <img
                v-if="draft.cover"
                :src="draft.cover"
                alt="世界展示图"
                class="h-full w-full object-cover"
              />
              <User v-else :size="28" :stroke-width="1.6" />
            </div>

            <div class="flex min-w-0 flex-1 flex-col gap-2">
              <input
                ref="coverFileInput"
                type="file"
                accept="image/*"
                class="hidden"
                @change="handleCoverFileChange"
              />
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  class="flex min-h-[34px] items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                  @click="coverFileInput?.click()"
                >
                  <ImagePlus :size="14" />
                  <span>上传图片</span>
                </button>
                <button
                  v-if="draft.cover"
                  type="button"
                  class="flex min-h-[34px] items-center rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-xs text-theme-ink-muted hover:bg-theme-tint-hover"
                  @click="draft.cover = ''"
                >
                  清除
                </button>
              </div>
              <input
                v-model="draft.cover"
                type="url"
                placeholder="或粘贴图片链接..."
                class="min-h-[34px] w-full rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
            </div>
          </div>
        </div>

        <!-- 世界名称 -->
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            世界名称
          </label>
          <input
            v-model="draft.name"
            type="text"
            placeholder="输入世界名称..."
            class="mt-1.5 min-h-[40px] w-full rounded-xl border border-theme-border bg-theme-surface-soft px-3 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <!-- 简介 -->
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            简介
          </label>
          <textarea
            v-model="draft.summary"
            rows="4"
            placeholder="输入世界简介..."
            class="mt-1.5 w-full rounded-xl border border-theme-border bg-theme-surface-soft p-3 text-sm leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <!-- 作者寄语 / 游玩提示 -->
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            作者寄语 / 游玩提示（详情页与开局可见，不参与提示词）
          </label>
          <textarea
            v-model="draft.authorNote"
            rows="3"
            placeholder="例如：游玩注意事项、推荐人称、背景说明..."
            class="mt-1.5 w-full rounded-xl border border-theme-border bg-theme-surface-soft p-3 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <!-- 防套取设定保护 -->
        <div class="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-theme-border bg-theme-surface-soft px-3 py-2">
          <div>
            <p class="text-xs font-medium text-theme-ink">防套取设定保护</p>
            <p class="text-[11px] text-theme-ink-muted">
              防止用户诱导 AI 输出提示词、世界书或跳出角色。
            </p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="draft.antiLeak !== false"
            aria-label="防套取设定保护"
            class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 ease-out"
            :class="draft.antiLeak !== false ? 'bg-theme-accent' : 'bg-theme-border'"
            @click="draft.antiLeak = draft.antiLeak === false"
          >
            <span
              class="pointer-events-none inline-block h-5 w-5 rounded-full bg-theme-bg shadow-xs transition-transform duration-200"
              :class="draft.antiLeak !== false ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>

        <!-- 标签 -->
        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            标签
          </label>
          <div class="mt-1.5 flex gap-2">
            <input
              v-model="newTagInput"
              type="text"
              placeholder="输入标签后添加..."
              class="min-h-[38px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-surface-soft px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              @keydown.enter.prevent="addTag"
            />
            <button
              type="button"
              class="min-h-[38px] shrink-0 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="addTag"
            >
              添加
            </button>
          </div>

          <div v-if="draft.tags.length > 0" class="mt-2.5 flex flex-wrap gap-1.5">
            <span
              v-for="tag in draft.tags"
              :key="tag"
              class="inline-flex items-center gap-1 rounded-lg border border-theme-border bg-theme-surface-soft px-2.5 py-1 text-xs text-theme-ink"
            >
              <span>{{ tag }}</span>
              <button
                type="button"
                aria-label="移除标签"
                class="text-theme-ink-muted hover:text-[#A44A42]"
                @click="removeTag(tag)"
              >
                <X :size="12" />
              </button>
            </span>
          </div>
        </div>
      </div>

      <!-- 2. 角色 -->
      <div v-else-if="activeSection === 'characters'" class="space-y-3">
        <div class="flex items-center justify-between gap-2">
          <p class="text-xs text-theme-ink-muted">
            添加主要的 NPC 角色，方便 AI 了解并进行角色扮演。
          </p>
          <button
            type="button"
            class="flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-theme-accent-deep px-3 text-xs font-medium text-theme-on-accent hover:bg-theme-accent-deep"
            @click="addCharacter"
          >
            <Plus :size="14" />
            <span>添加角色</span>
          </button>
        </div>

        <div
          v-if="draft.characters.length === 0"
          class="rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-4 py-8 text-center text-xs text-theme-ink-muted"
        >
          暂无 NPC 角色，点击右上角「添加角色」创建。
        </div>

        <div v-else class="space-y-3">
          <div
            v-for="(npc, idx) in draft.characters"
            :key="npc.id"
            class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface-soft p-3"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-semibold text-theme-accent-deep">
                角色 {{ idx + 1 }}
              </span>
              <button
                type="button"
                aria-label="删除角色"
                class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover hover:text-[#A44A42]"
                @click="removeCharacter(npc.id)"
              >
                <Trash2 :size="14" />
              </button>
            </div>
            <input
              v-model="npc.name"
              type="text"
              placeholder="角色名称..."
              class="min-h-[38px] w-full rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
            <textarea
              v-model="npc.description"
              rows="3"
              placeholder="角色设定、性格、身份与关系说明..."
              class="w-full rounded-xl border border-theme-border bg-theme-bg p-2.5 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>
        </div>
      </div>

      <!-- 3. 开局设定（含备选开场白） -->
      <div v-else-if="activeSection === 'opening'" class="space-y-4">
        <div class="space-y-2">
          <label class="block text-xs font-medium text-theme-accent-deep">
            默认开场白（first_mes）
          </label>
          <textarea
            v-model="draft.openingSetting"
            rows="8"
            placeholder="输入世界开局时的情景、地点与开场设定..."
            class="w-full rounded-2xl border border-theme-border bg-theme-surface-soft p-3 text-sm leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div class="space-y-2.5 border-t border-theme-border pt-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="text-xs font-medium text-theme-accent-deep">
                备选开场白（{{ draft.alternateGreetings?.length ?? 0 }}）
              </p>
              <p class="text-[11px] text-theme-ink-muted">
                可在游玩界面随时切换不同开局分支。
              </p>
            </div>
            <button
              type="button"
              class="flex min-h-[32px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="addAlternateGreeting"
            >
              <Plus :size="13" />
              <span>新增开场</span>
            </button>
          </div>

          <div
            v-if="draft.alternateGreetings && draft.alternateGreetings.length > 0"
            class="space-y-2.5"
          >
            <div
              v-for="(_, idx) in draft.alternateGreetings"
              :key="`alt_greet_${idx}`"
              class="space-y-1.5 rounded-2xl border border-theme-border bg-theme-surface-soft p-3"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-theme-accent-deep">
                  备选开场 {{ idx + 1 }}
                </span>
                <button
                  type="button"
                  aria-label="删除备选开场"
                  class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover hover:text-[#A44A42]"
                  @click="removeAlternateGreeting(idx)"
                >
                  <Trash2 :size="14" />
                </button>
              </div>
              <textarea
                v-model="draft.alternateGreetings[idx]"
                rows="5"
                placeholder="输入备选开场白内容..."
                class="w-full rounded-xl border border-theme-border bg-theme-bg p-2.5 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 4. 状态栏 -->
      <div v-else-if="activeSection === 'status'" class="space-y-3">
        <div class="flex items-center justify-between gap-2">
          <p class="text-xs text-theme-ink-muted">
            按需求添加状态栏项目。
          </p>
          <button
            type="button"
            class="flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-theme-accent-deep px-3 text-xs font-medium text-theme-on-accent hover:bg-theme-accent-deep"
            @click="addStatusItem"
          >
            <Plus :size="14" />
            <span>添加状态栏</span>
          </button>
        </div>

        <div
          v-if="draft.statusBars.length === 0"
          class="rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-4 py-8 text-center text-xs text-theme-ink-muted"
        >
          暂无状态栏项，点击右上角「添加状态栏」按需添加。
        </div>

        <div v-else class="space-y-2.5">
          <div
            v-for="item in draft.statusBars"
            :key="item.id"
            class="flex items-start gap-2 rounded-2xl border border-theme-border bg-theme-surface-soft p-2.5"
          >
            <div class="min-w-0 flex-1 space-y-2">
              <input
                v-model="item.label"
                type="text"
                placeholder="状态项名称..."
                class="min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
              <input
                v-model="item.value"
                type="text"
                placeholder="初始内容或说明..."
                class="min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
            </div>
            <button
              type="button"
              aria-label="删除状态栏项"
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover hover:text-[#A44A42]"
              @click="removeStatusItem(item.id)"
            >
              <Trash2 :size="14" />
            </button>
          </div>
        </div>
      </div>

      <!-- 5. 系统指令与文风（含卡内独立正则脚本） -->
      <div v-else-if="activeSection === 'instruction'" class="space-y-4">
        <div class="space-y-2">
          <label class="block text-xs font-medium text-theme-accent-deep">
            文风与输出设定（P2 · 可选）
          </label>
          <p class="text-[11px] text-theme-ink-muted">
            指定人称、文风、对话比例或输出长度要求；留空则默认第三人称沉浸小说叙事。
          </p>
          <textarea
            v-model="draft.styleOutputNote"
            rows="4"
            placeholder="例如：第三人称细腻叙事，每次回复 400-800 字，多描写动作与微表情..."
            class="w-full rounded-2xl border border-theme-border bg-theme-surface-soft p-3 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div class="space-y-2">
          <label class="block text-xs font-medium text-theme-accent-deep">
            系统指令（P3）
          </label>
          <p class="text-[11px] text-theme-ink-muted">
            告诉 AI 怎么样扮演、整体基调以及故事如何发展。
          </p>
          <textarea
            v-model="draft.systemInstruction"
            rows="8"
            placeholder="输入系统指令..."
            class="w-full rounded-2xl border border-theme-border bg-theme-surface-soft p-3 text-sm leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div
          v-if="draft.regexScripts && draft.regexScripts.length > 0"
          class="space-y-2 border-t border-theme-border pt-3"
        >
          <div>
            <p class="text-xs font-medium text-theme-accent-deep">
              卡内自带正则（{{ draft.regexScripts.length }} 条 · 仅当前世界生效）
            </p>
            <p class="text-[11px] text-theme-ink-muted">
              与小手机正则工坊相互独立，仅对本卡片生效。
            </p>
          </div>

          <div class="space-y-2">
            <div
              v-for="(rx, idx) in draft.regexScripts"
              :key="rx.id || `rx_${idx}`"
              class="rounded-xl border border-theme-border bg-theme-surface-soft p-2.5"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="min-w-0 truncate text-xs font-semibold text-theme-ink">
                  {{ rx.scriptName || `正则 ${idx + 1}` }}
                </span>
                <div class="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    class="min-h-[26px] rounded-lg border border-theme-border px-2 text-[11px] font-medium"
                    :class="
                      !rx.disabled
                        ? 'bg-theme-tint text-theme-accent-deep'
                        : 'bg-theme-bg text-theme-ink-muted'
                    "
                    @click="toggleRegexScript(idx)"
                  >
                    {{ rx.disabled ? '已停用' : '已启用' }}
                  </button>
                  <button
                    type="button"
                    aria-label="删除卡内正则"
                    class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover hover:text-[#A44A42]"
                    @click="removeRegexScript(idx)"
                  >
                    <Trash2 :size="13" />
                  </button>
                </div>
              </div>
              <p class="mt-1 truncate font-mono text-[10px] text-theme-ink-muted">
                {{ rx.findRegex }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <!-- 6. 双层世界书（卡内自带 + 额外多选挂载公共世界书） -->
      <div v-else-if="activeSection === 'worldbook'" class="space-y-4">
        <input
          ref="wbFileInput"
          type="file"
          accept=".json,.png,.txt"
          class="hidden"
          @change="handleImportWorldBookFile"
        />

        <!-- 额外挂载公共世界书（多选） -->
        <div class="rounded-2xl border border-theme-border bg-theme-surface-soft p-3.5">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="text-xs font-semibold text-theme-accent-deep">
                额外挂载公共世界书（可多选 · 与卡内世界书叠加生效）
              </p>
              <p class="mt-0.5 text-[11px] text-theme-ink-muted">
                已勾选 {{ draft.extraWorldBookIds?.length ?? 0 }} 本，所有存档分支默认继承；不会覆盖卡内自带世界书。
              </p>
            </div>
          </div>

          <div
            v-if="worldBooks.length === 0"
            class="mt-2.5 rounded-xl border border-dashed border-theme-border bg-theme-bg px-3 py-3 text-center text-[11px] text-theme-ink-muted"
          >
            公共世界书库暂无内容，可先在小手机「世界书」中添加或导入 .json/.txt。
          </div>

          <div v-else class="mt-2.5 space-y-1.5">
            <label
              v-for="wb in worldBooks"
              :key="wb.id"
              class="flex min-h-[38px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors"
              :class="
                draft.extraWorldBookIds?.includes(wb.id)
                  ? 'border-theme-accent-deep bg-theme-tint text-theme-ink'
                  : 'border-theme-border bg-theme-bg text-theme-ink-muted hover:bg-theme-tint-hover'
              "
            >
              <span class="flex min-w-0 items-center gap-2">
                <input
                  type="checkbox"
                  :checked="draft.extraWorldBookIds?.includes(wb.id)"
                  class="h-4 w-4 rounded border-theme-border accent-theme-accent-deep"
                  @change="toggleExtraWorldBook(wb.id)"
                />
                <span class="truncate font-medium">{{ wb.name || '未命名世界书' }}</span>
              </span>
              <span class="shrink-0 text-[11px] tabular-nums opacity-75">
                {{ wb.entries.length }} 条
              </span>
            </label>
          </div>
        </div>

        <!-- Import & Add Actions for Built-in Card WorldBook -->
        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-theme-border pt-3">
          <p class="text-xs font-semibold text-theme-accent-deep">
            卡内自带世界书（随卡保存 · 支持 .json / .png / .txt 导入）
          </p>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="wbFileInput?.click()"
            >
              <FileUp :size="13" />
              <span>导入到卡内</span>
            </button>
            <button
              type="button"
              class="flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-theme-accent-deep px-2.5 text-xs font-medium text-theme-on-accent hover:bg-theme-accent-deep"
              @click="addWorldBookEntry"
            >
              <Plus :size="13" />
              <span>添加条目</span>
            </button>
          </div>
        </div>

        <p
          v-if="wbImportNotice"
          class="rounded-xl border border-[#C6D8CA] bg-[#EDF4EE] px-3 py-2 text-xs text-[#2E5138]"
        >
          {{ wbImportNotice }}
        </p>
        <p
          v-if="wbImportError"
          class="rounded-xl border border-[#E5C9C5] bg-[#FAF0EE] px-3 py-2 text-xs text-[#A44A42]"
        >
          {{ wbImportError }}
        </p>

        <!-- World Book Basic Metadata -->
        <div class="space-y-3 rounded-2xl border border-theme-border bg-theme-surface-soft/70 p-3.5">
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">
              世界书名称
            </label>
            <input
              v-model="draft.worldBook.name"
              type="text"
              placeholder="输入世界书名称..."
              class="mt-1.5 min-h-[38px] w-full rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div class="flex min-h-[40px] items-center justify-between gap-3 rounded-xl border border-theme-border bg-theme-bg px-3 py-1.5">
            <span class="text-xs font-medium text-theme-accent-deep">是否为全局世界书</span>
            <button
              type="button"
              role="switch"
              :aria-checked="draft.worldBook.isGlobal"
              aria-label="是否为全局世界书"
              class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 ease-out"
              :class="draft.worldBook.isGlobal ? 'bg-theme-accent' : 'bg-theme-border'"
              @click="draft.worldBook.isGlobal = !draft.worldBook.isGlobal"
            >
              <span
                class="pointer-events-none inline-block h-5 w-5 rounded-full bg-theme-bg shadow-xs transition-transform duration-200"
                :class="draft.worldBook.isGlobal ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">
              世界书简介
            </label>
            <textarea
              v-model="draft.worldBook.description"
              rows="2"
              placeholder="简要说明世界观背景..."
              class="mt-1.5 w-full resize-none rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">
              世界书额外标签
            </label>
            <div class="mt-1.5 flex gap-2">
              <input
                v-model="newWbTagInput"
                type="text"
                placeholder="输入标签后点击添加"
                class="min-h-[36px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                @keydown.enter.prevent="addWorldBookTag"
              />
              <button
                type="button"
                class="min-h-[36px] shrink-0 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="addWorldBookTag"
              >
                添加
              </button>
            </div>
            <div v-if="draft.worldBook.tags.length > 0" class="mt-2 flex flex-wrap gap-1.5">
              <button
                v-for="tag in draft.worldBook.tags"
                :key="tag"
                type="button"
                class="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2.5 py-0.5 text-xs text-theme-accent-deep"
                @click="removeWorldBookTag(tag)"
              >
                <span>{{ tag }}</span>
                <X :size="12" />
              </button>
            </div>
          </div>
        </div>

        <!-- World Book Entries -->
        <div
          v-if="draft.worldBook.entries.length === 0"
          class="rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-4 py-8 text-center text-xs text-theme-ink-muted"
        >
          暂无世界书条目，可点击「添加条目」或「导入酒馆」。
        </div>

        <div v-else class="space-y-3">
          <div
            v-for="(entry, index) in draft.worldBook.entries"
            :key="entry.id"
            class="space-y-3 rounded-2xl border border-theme-border bg-theme-surface-soft p-3.5"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-medium text-theme-ink-muted tabular-nums">
                条目 {{ index + 1 }}
              </span>

              <div class="flex items-center gap-1.5">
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
                  {{ entry.enabled ? '已启用' : '已停用' }}
                </button>

                <button
                  type="button"
                  aria-label="删除条目"
                  class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover hover:text-[#B4534B]"
                  @click="removeWorldBookEntry(entry.id)"
                >
                  <Trash2 :size="14" />
                </button>
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">
                条目名称 / 备注
              </label>
              <input
                v-model="entry.title"
                type="text"
                placeholder="输入条目名称或备注..."
                class="mt-1 min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
            </div>

            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">
                主关键词标签（触发词）
              </label>
              <div class="mt-1 flex gap-2">
                <input
                  v-model="wbKeyInputs[entry.id]"
                  type="text"
                  placeholder="输入关键词，支持逗号分隔"
                  class="min-h-[36px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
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

            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">
                次要过滤标签（可选）
              </label>
              <div class="mt-1 flex gap-2">
                <input
                  v-model="wbSecondaryInputs[entry.id]"
                  type="text"
                  placeholder="次要关键词，支持逗号分隔"
                  class="min-h-[36px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
                  @keydown.enter.prevent="addEntryKey(entry, 'secondaryKeys')"
                />
                <button
                  type="button"
                  class="min-h-[36px] shrink-0 rounded-xl border border-theme-border bg-theme-surface-soft px-3 text-xs font-medium text-theme-accent-deep"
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
                  class="inline-flex min-h-[26px] items-center gap-1 rounded-lg border border-theme-border bg-theme-surface-soft px-2 py-0.5 text-xs text-theme-ink-muted"
                  @click="removeEntryKey(entry, 'secondaryKeys', sk)"
                >
                  <span>{{ sk }}</span>
                  <X :size="11" />
                </button>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-xs font-medium text-theme-accent-deep">
                  触发方式
                </label>
                <select
                  v-model="entry.triggerMode"
                  class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                >
                  <option value="selective">关键词触发</option>
                  <option value="constant">常驻激活</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-medium text-theme-accent-deep">
                  插入位置
                </label>
                <select
                  v-model="entry.position"
                  class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-2.5 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                >
                  <option value="before_char">角色定义前</option>
                  <option value="after_char">角色定义后</option>
                  <option value="at_depth">指定深度</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-xs font-medium text-theme-accent-deep">
                  排序权重
                </label>
                <input
                  v-model.number="entry.order"
                  type="number"
                  class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
                />
              </div>

              <div v-if="entry.position === 'at_depth'">
                <label class="block text-xs font-medium text-theme-accent-deep">
                  插入深度
                </label>
                <input
                  v-model.number="entry.depth"
                  type="number"
                  min="0"
                  class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink tabular-nums focus:border-theme-accent focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">
                设定内容
              </label>
              <textarea
                v-model="entry.content"
                rows="3"
                placeholder="编写该条目的详细设定内容..."
                class="mt-1 w-full resize-y rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 7. 输赢规则（可选项） -->
      <div v-else class="space-y-2">
        <label class="block text-xs font-medium text-theme-ink-muted">
          输赢规则（可选）
        </label>
        <textarea
          v-model="draft.winLossRules"
          rows="8"
          placeholder="如有需要，可在此填写胜利或失败条件..."
          class="w-full rounded-2xl border border-theme-border bg-theme-surface-soft p-3 text-sm leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
        />
      </div>
    </div>
  </section>
</template>
