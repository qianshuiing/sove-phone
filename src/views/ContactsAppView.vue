<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Contact,
  Download,
  ImagePlus,
  Link,
  Network,
  Plus,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-vue-next';
import CharacterRelationGraph from '../components/CharacterRelationGraph.vue';
import CharacterVariableEditor from '../components/CharacterVariableEditor.vue';
import { createId, useAppStore } from '../composables/useAppStore';
import type { CharacterProfile } from '../types/models';
import {
  createDefaultCharacterCard,
  exportCharacterCardJson,
  exportCharacterCardPng,
  exportCharacterCardTxt,
  importCharacterFile,
} from '../utils/characterCardIO';

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const {
  characters,
  worldBooks,
  saveCharacter,
  deleteCharacter,
  saveWorldBook,
} = useAppStore();

const mode = ref<'list' | 'edit'>('list');
const activeContactsTab = ref<'list' | 'graph'>('list');
const draft = ref<CharacterProfile>(createEmptyCharacter());
const imageLoadFailed = ref<Record<string, boolean>>({});
const previewError = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);
const importInputRef = ref<HTMLInputElement | null>(null);
const showWorldBookPicker = ref(false);
const showAdvancedCardFields = ref(false);
const importError = ref('');
const newTagInput = ref('');
const newLangKey = ref('');
const newLangNote = ref('');
const exportMenuCharId = ref<string | null>(null);

const localWorldBooks = computed(() =>
  worldBooks.value.filter((book) => !book.isGlobal)
);

const linkedLocalBooks = computed(() =>
  localWorldBooks.value.filter((book) => draft.value.worldBookIds.includes(book.id))
);

function createEmptyCharacter(): CharacterProfile {
  return {
    id: createId('char'),
    avatar: '',
    avatarSource: 'local',
    name: '',
    age: '',
    gender: '',
    appearance: '',
    relationToUser: '',
    personality: '',
    persona: '',
    background: '',
    worldBookIds: [],
    variables: [],
    card: createDefaultCharacterCard('chara_card_v3'),
    updatedAt: Date.now(),
  };
}

function ensureCardShape(char: CharacterProfile): CharacterProfile {
  const copy = JSON.parse(JSON.stringify(char)) as CharacterProfile;
  if (!Array.isArray(copy.variables)) {
    copy.variables = [];
  }
  if (!copy.card) {
    copy.card = createDefaultCharacterCard('chara_card_v3');
  }
  copy.card.data = {
    ...createDefaultCharacterCard(copy.card.spec).data,
    ...copy.card.data,
    alternate_greetings: Array.isArray(copy.card.data?.alternate_greetings)
      ? copy.card.data.alternate_greetings
      : [],
    tags: Array.isArray(copy.card.data?.tags) ? copy.card.data.tags : [],
    extensions: copy.card.data?.extensions ?? {},
    assets: Array.isArray(copy.card.data?.assets) ? copy.card.data.assets : [],
    group_greetings: Array.isArray(copy.card.data?.group_greetings)
      ? copy.card.data.group_greetings
      : [],
    creator_notes_multilingual: copy.card.data?.creator_notes_multilingual ?? {},
  };
  return copy;
}

function startCreate() {
  draft.value = createEmptyCharacter();
  previewError.value = false;
  showWorldBookPicker.value = false;
  showAdvancedCardFields.value = false;
  importError.value = '';
  mode.value = 'edit';
}

function startEdit(character: CharacterProfile) {
  draft.value = ensureCardShape(character);
  previewError.value = false;
  showWorldBookPicker.value = false;
  showAdvancedCardFields.value = false;
  importError.value = '';
  mode.value = 'edit';
}

function triggerLocalImagePick() {
  draft.value.avatarSource = 'local';
  fileInputRef.value?.click();
}

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      draft.value.avatar = reader.result;
      draft.value.avatarSource = 'local';
      previewError.value = false;
    }
  };
  reader.readAsDataURL(file);
  input.value = '';
}

function triggerImportPick() {
  importError.value = '';
  importInputRef.value?.click();
}

async function handleImportFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  try {
    const { profile, importedBook } = await importCharacterFile(file);
    if (importedBook) {
      saveWorldBook(importedBook);
    }
    draft.value = ensureCardShape(profile);
    previewError.value = false;
    showWorldBookPicker.value = false;
    showAdvancedCardFields.value = false;
    importError.value = '';
    mode.value = 'edit';
  } catch (err) {
    importError.value =
      err instanceof Error ? err.message : '导入失败，请检查文件格式（支持 PNG / CHARX / JSON / TXT / DOCX）';
  }
}

function switchSpec(spec: 'chara_card_v2' | 'chara_card_v3') {
  draft.value.card.spec = spec;
  draft.value.card.spec_version = spec === 'chara_card_v3' ? '3.0' : '2.0';
}

function toggleWorldBook(bookId: string) {
  if (draft.value.worldBookIds.includes(bookId)) {
    draft.value.worldBookIds = draft.value.worldBookIds.filter((id) => id !== bookId);
  } else {
    draft.value.worldBookIds.push(bookId);
  }
}

function getLinkedBookNames(bookIds: string[]): string {
  const names = bookIds
    .map((id) => localWorldBooks.value.find((b) => b.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  return names.join('、');
}

function addTag() {
  const tag = newTagInput.value.trim();
  if (!tag) return;
  if (!draft.value.card.data.tags.includes(tag)) {
    draft.value.card.data.tags.push(tag);
  }
  newTagInput.value = '';
}

function removeTag(tag: string) {
  draft.value.card.data.tags = draft.value.card.data.tags.filter((t) => t !== tag);
}

function addAlternateGreeting() {
  draft.value.card.data.alternate_greetings.push('');
}

function removeAlternateGreeting(idx: number) {
  draft.value.card.data.alternate_greetings.splice(idx, 1);
}

function addGroupGreeting() {
  if (!draft.value.card.data.group_greetings) {
    draft.value.card.data.group_greetings = [];
  }
  draft.value.card.data.group_greetings.push({ name: '', greeting: '' });
}

function removeGroupGreeting(idx: number) {
  draft.value.card.data.group_greetings?.splice(idx, 1);
}

function addCardAsset() {
  if (!draft.value.card.data.assets) {
    draft.value.card.data.assets = [];
  }
  draft.value.card.data.assets.push({
    type: 'misc',
    name: '',
    ext: 'png',
    data: '',
    uri: '',
  });
}

function removeCardAsset(idx: number) {
  draft.value.card.data.assets?.splice(idx, 1);
}

function addMultilingualNote() {
  const lang = newLangKey.value.trim();
  const note = newLangNote.value.trim();
  if (!lang || !note) return;
  if (!draft.value.card.data.creator_notes_multilingual) {
    draft.value.card.data.creator_notes_multilingual = {};
  }
  draft.value.card.data.creator_notes_multilingual[lang] = note;
  newLangKey.value = '';
  newLangNote.value = '';
}

function removeMultilingualNote(lang: string) {
  if (!draft.value.card.data.creator_notes_multilingual) return;
  delete draft.value.card.data.creator_notes_multilingual[lang];
}

function syncDraftCardBeforeAction(): CharacterProfile {
  const name = draft.value.name.trim() || '未命名角色';
  draft.value.name = name;
  draft.value.card.data.name = name;
  draft.value.card.data.personality = draft.value.personality;
  if (!draft.value.card.data.description.trim() && draft.value.persona.trim()) {
    draft.value.card.data.description = draft.value.persona.trim();
  }
  return draft.value;
}

function handleSave() {
  const prepared = syncDraftCardBeforeAction();
  saveCharacter(prepared);
  mode.value = 'list';
}

function handleExportJson() {
  const prepared = syncDraftCardBeforeAction();
  const linked = localWorldBooks.value.filter((b) =>
    prepared.worldBookIds.includes(b.id)
  );
  exportCharacterCardJson(prepared, linked);
}

function handleExportTxt() {
  const prepared = syncDraftCardBeforeAction();
  exportCharacterCardTxt(prepared);
}

async function handleExportPng() {
  const prepared = syncDraftCardBeforeAction();
  const linked = localWorldBooks.value.filter((b) =>
    prepared.worldBookIds.includes(b.id)
  );
  try {
    await exportCharacterCardPng(prepared, linked);
  } catch (err) {
    importError.value = err instanceof Error ? err.message : '导出 PNG 角色卡失败';
  }
}

function toggleListExportMenu(charId: string) {
  exportMenuCharId.value = exportMenuCharId.value === charId ? null : charId;
}

function handleListExportJson(char: CharacterProfile) {
  const prepared = ensureCardShape(char);
  const linked = localWorldBooks.value.filter((b) =>
    prepared.worldBookIds.includes(b.id)
  );
  exportCharacterCardJson(prepared, linked);
  exportMenuCharId.value = null;
}

async function handleListExportPng(char: CharacterProfile) {
  const prepared = ensureCardShape(char);
  const linked = localWorldBooks.value.filter((b) =>
    prepared.worldBookIds.includes(b.id)
  );
  try {
    await exportCharacterCardPng(prepared, linked);
  } catch (err) {
    importError.value = err instanceof Error ? err.message : '导出 PNG 角色卡失败';
  } finally {
    exportMenuCharId.value = null;
  }
}

function handleListExportTxt(char: CharacterProfile) {
  const prepared = ensureCardShape(char);
  exportCharacterCardTxt(prepared);
  exportMenuCharId.value = null;
}
</script>

<template>
  <section aria-label="通讯录应用" class="flex h-full flex-col">
    <!-- Hidden import input for .png / .charx / .json / .txt / .docx -->
    <input
      ref="importInputRef"
      type="file"
      accept=".png,.charx,.zip,.json,.txt,.docx,image/png,application/json,text/plain,application/zip,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      class="hidden"
      @change="handleImportFile"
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
        通讯录
      </h1>

      <div class="flex items-center gap-1">
        <button
          type="button"
          class="flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-theme-accent-deep transition-colors duration-150 hover:bg-theme-tint-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
          @click="triggerImportPick"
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
        单人角色卡
      </h1>

      <button
        type="button"
        class="min-h-[44px] rounded-xl bg-theme-accent px-4 text-sm font-medium text-theme-on-accent transition-colors duration-150 hover:bg-theme-accent-deep active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
        @click="handleSave"
      >
        <span class="whitespace-nowrap shrink-0">保存</span>
      </button>
    </div>

    <!-- Import error banner -->
    <div
      v-if="importError"
      role="alert"
      class="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#DFC4BF] bg-[#F7ECEA] px-3 py-2 text-xs text-[#8D4942]"
    >
      <span class="truncate">{{ importError }}</span>
      <button
        type="button"
        aria-label="关闭提示"
        class="shrink-0 p-1"
        @click="importError = ''"
      >
        <X :size="14" />
      </button>
    </div>

    <!-- Sub-tab switcher in List mode: Contacts vs Relationship Web -->
    <div
      v-if="mode === 'list'"
      class="flex shrink-0 items-center gap-2 border-b border-theme-border bg-theme-surface-soft/55 px-4 py-1.5"
    >
      <button
        type="button"
        class="flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-colors"
        :class="
          activeContactsTab === 'list'
            ? 'bg-theme-bg text-theme-ink shadow-xs border border-theme-border'
            : 'text-theme-ink-muted hover:text-theme-ink'
        "
        @click="activeContactsTab = 'list'"
      >
        <Contact :size="14" />
        <span>角色列表（{{ characters.length }}）</span>
      </button>
      <button
        type="button"
        class="flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-colors"
        :class="
          activeContactsTab === 'graph'
            ? 'bg-theme-bg text-theme-ink shadow-xs border border-theme-border'
            : 'text-theme-ink-muted hover:text-theme-ink'
        "
        @click="activeContactsTab = 'graph'"
      >
        <Network :size="14" />
        <span>关系网</span>
      </button>
    </div>

    <!-- Relationship Graph Tab Body -->
    <CharacterRelationGraph
      v-if="mode === 'list' && activeContactsTab === 'graph'"
      class="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-8"
    />

    <!-- List View Body -->
    <div
      v-else-if="mode === 'list'"
      class="flex-1 overflow-y-auto overscroll-contain px-4 py-4"
    >
      <div
        v-if="characters.length === 0"
        class="flex h-full flex-col items-center justify-center py-10 text-center"
      >
        <div class="flex h-15 w-15 items-center justify-center rounded-[20px] border border-theme-border bg-theme-tint text-theme-ink-muted">
          <Contact :size="26" :stroke-width="1.8" />
        </div>
        <h2 class="mt-4 text-base font-semibold text-theme-ink">
          通讯录为空
        </h2>
        <p class="mt-1.5 max-w-[250px] text-sm leading-relaxed text-theme-ink-muted">
          支持创建单人角色，或导入酒馆 PNG、CHARX、V2/V3 JSON、TXT、DOCX 角色卡
        </p>
        <div class="mt-5 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            class="flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-theme-border bg-theme-tint px-4 text-sm font-medium text-theme-accent-deep transition-colors duration-150 hover:bg-theme-tint-hover active:scale-95"
            @click="triggerImportPick"
          >
            <Upload :size="15" :stroke-width="2" />
            <span class="whitespace-nowrap shrink-0">导入角色卡</span>
          </button>

          <button
            type="button"
            class="flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-theme-accent px-5 text-sm font-medium text-theme-on-accent transition-colors duration-150 hover:bg-theme-accent-deep active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
            @click="startCreate"
          >
            <Plus :size="16" :stroke-width="2" />
            <span class="whitespace-nowrap shrink-0">创建角色</span>
          </button>
        </div>
      </div>

      <div v-else class="space-y-3">
        <article
          v-for="char in characters"
          :key="char.id"
          class="rounded-2xl border border-theme-border bg-theme-surface-soft/75 p-3.5 transition-colors duration-150"
        >
          <div class="flex items-center gap-3">
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
              @click="startEdit(char)"
            >
              <!-- Avatar with resilient fallback -->
              <div class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-theme-border bg-theme-tint text-theme-ink-muted">
                <img
                  v-if="char.avatar && !imageLoadFailed[char.id]"
                  :src="char.avatar"
                  :alt="char.name"
                  referrerPolicy="no-referrer"
                  class="h-full w-full object-cover"
                  @error="imageLoadFailed[char.id] = true"
                />
                <User v-else :size="22" :stroke-width="1.8" />
              </div>

              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <h2 class="text-base font-semibold text-theme-ink truncate">
                    {{ char.name }}
                  </h2>
                  <span class="shrink-0 text-[11px] font-medium text-theme-ink-muted">
                    {{ char.card?.spec === 'chara_card_v2' ? 'V2' : 'V3' }}
                  </span>
                </div>
                <div class="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-theme-ink-muted">
                  <span v-if="char.relationToUser">{{ char.relationToUser }}</span>
                  <span v-if="char.relationToUser && (char.age || char.gender)" aria-hidden="true">·</span>
                  <span v-if="char.age">{{ char.age }}</span>
                  <span v-if="char.age && char.gender" aria-hidden="true">·</span>
                  <span v-if="char.gender">{{ char.gender }}</span>
                </div>
                <p
                  v-if="getLinkedBookNames(char.worldBookIds)"
                  class="mt-1 flex items-center gap-1 text-[11px] text-theme-ink-muted truncate"
                >
                  <BookOpen :size="12" class="shrink-0" />
                  <span class="truncate">{{ getLinkedBookNames(char.worldBookIds) }}</span>
                </p>
              </div>
            </button>

            <div class="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                aria-label="导出角色"
                class="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-theme-ink-muted transition-colors duration-150 hover:bg-theme-tint-hover hover:text-theme-accent-deep active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
                @click="toggleListExportMenu(char.id)"
              >
                <Download :size="16" :stroke-width="1.9" />
              </button>

              <button
                type="button"
                aria-label="删除角色"
                class="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-theme-ink-muted transition-colors duration-150 hover:bg-theme-tint-hover hover:text-[#B4534B] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
                @click="deleteCharacter(char.id)"
              >
                <Trash2 :size="16" :stroke-width="1.9" />
              </button>
            </div>
          </div>

          <div
            v-if="exportMenuCharId === char.id"
            class="mt-2.5 flex flex-wrap items-center justify-end gap-2 border-t border-theme-border pt-2.5"
          >
            <span class="mr-auto text-[11px] text-theme-ink-muted">导出格式</span>
            <button
              type="button"
              class="flex min-h-[36px] items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
              @click="handleListExportPng(char)"
            >
              <Download :size="13" />
              <span>PNG 卡</span>
            </button>
            <button
              type="button"
              class="flex min-h-[36px] items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
              @click="handleListExportJson(char)"
            >
              <Download :size="13" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              class="flex min-h-[36px] items-center gap-1 rounded-xl border border-theme-border bg-theme-bg px-3 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
              @click="handleListExportTxt(char)"
            >
              <Download :size="13" />
              <span>TXT</span>
            </button>
          </div>
        </article>
      </div>
    </div>

    <!-- Edit View Body -->
    <div
      v-else
      class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 pb-8"
    >
      <!-- Spec Version & Export Bar -->
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-theme-border bg-theme-surface-soft/70 px-3.5 py-2.5">
        <div class="flex items-center gap-1 rounded-xl bg-theme-tint p-0.5">
          <button
            type="button"
            class="min-h-[34px] rounded-lg px-2.5 text-xs font-medium transition-colors"
            :class="
              draft.card.spec === 'chara_card_v2'
                ? 'bg-theme-bg text-theme-ink shadow-xs'
                : 'text-theme-ink-muted'
            "
            @click="switchSpec('chara_card_v2')"
          >
            V2 规范
          </button>
          <button
            type="button"
            class="min-h-[34px] rounded-lg px-2.5 text-xs font-medium transition-colors"
            :class="
              draft.card.spec === 'chara_card_v3'
                ? 'bg-theme-bg text-theme-ink shadow-xs'
                : 'text-theme-ink-muted'
            "
            @click="switchSpec('chara_card_v3')"
          >
            V3 规范
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            class="flex min-h-[36px] items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
            @click="handleExportPng"
          >
            <Download :size="13" />
            <span class="whitespace-nowrap">导出PNG</span>
          </button>
          <button
            type="button"
            class="flex min-h-[36px] items-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
            @click="handleExportJson"
          >
            <Download :size="13" />
            <span class="whitespace-nowrap">导出JSON</span>
          </button>
          <button
            type="button"
            class="flex min-h-[36px] items-center gap-1 rounded-xl border border-theme-border bg-theme-bg px-2.5 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
            @click="handleExportTxt"
          >
            <Download :size="13" />
            <span class="whitespace-nowrap">导出TXT</span>
          </button>
        </div>
      </div>

      <!-- Avatar Upload / URL -->
      <div class="rounded-2xl border border-theme-border bg-theme-surface-soft/70 p-4">
        <label class="block text-xs font-medium text-theme-accent-deep">
          角色图片
        </label>

        <div class="mt-2.5 flex items-center gap-4">
          <div class="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-theme-border bg-theme-tint text-theme-ink-muted">
            <img
              v-if="draft.avatar && !previewError"
              :src="draft.avatar"
              alt="角色头像预览"
              referrerPolicy="no-referrer"
              class="h-full w-full object-cover"
              @error="previewError = true"
            />
            <User v-else :size="26" :stroke-width="1.8" />
          </div>

          <div class="min-w-0 flex-1 space-y-2">
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors"
                :class="
                  draft.avatarSource === 'local'
                    ? 'border-theme-border bg-theme-tint text-theme-accent-deep'
                    : 'border-theme-border bg-theme-bg text-theme-ink-muted'
                "
                @click="triggerLocalImagePick"
              >
                <ImagePlus :size="14" />
                <span class="whitespace-nowrap shrink-0">本地图库</span>
              </button>

              <button
                type="button"
                class="flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors"
                :class="
                  draft.avatarSource === 'url'
                    ? 'border-theme-border bg-theme-tint text-theme-accent-deep'
                    : 'border-theme-border bg-theme-bg text-theme-ink-muted'
                "
                @click="draft.avatarSource = 'url'"
              >
                <Link :size="14" />
                <span class="whitespace-nowrap shrink-0">URL 链接</span>
              </button>
            </div>

            <input
              ref="fileInputRef"
              type="file"
              accept="image/*"
              class="hidden"
              @change="handleFileChange"
            />

            <input
              v-if="draft.avatarSource === 'url'"
              v-model="draft.avatar"
              type="url"
              placeholder="输入图片 URL 链接..."
              class="w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
              @input="previewError = false"
            />
          </div>
        </div>
      </div>

      <!-- Basic Information -->
      <div class="space-y-3 rounded-2xl border border-theme-border bg-theme-surface-soft/70 p-4">
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">
              姓名
            </label>
            <input
              v-model="draft.name"
              type="text"
              placeholder="角色姓名"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">
              年龄
            </label>
            <input
              v-model="draft.age"
              type="text"
              placeholder="例如：22岁"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">
              性别
            </label>
            <input
              v-model="draft.gender"
              type="text"
              placeholder="例如：女 / 男"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">
              与 user 关系
            </label>
            <input
              v-model="draft.relationToUser"
              type="text"
              placeholder="例如：青梅竹马"
              class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>
        </div>

        <div v-if="draft.card.spec === 'chara_card_v3'">
          <label class="block text-xs font-medium text-theme-accent-deep">
            昵称（V3）
          </label>
          <input
            v-model="draft.card.data.nickname"
            type="text"
            placeholder="角色昵称"
            class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            外貌
          </label>
          <textarea
            v-model="draft.appearance"
            rows="2"
            placeholder="发色、瞳色、衣着风格等..."
            class="mt-1 w-full resize-none rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            性格
          </label>
          <textarea
            v-model="draft.personality"
            rows="2"
            placeholder="性格特点、说话方式等..."
            class="mt-1 w-full resize-none rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            角色个人设定
          </label>
          <textarea
            v-model="draft.persona"
            rows="3"
            placeholder="身份、习惯、喜好等个人设定..."
            class="mt-1 w-full resize-y rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-theme-accent-deep">
            经历
          </label>
          <textarea
            v-model="draft.background"
            rows="3"
            placeholder="过往经历与重要背景故事..."
            class="mt-1 w-full resize-y rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>
      </div>

      <!-- Standard Character Card V2/V3 Fields (Collapsible) -->
      <div class="rounded-2xl border border-theme-border bg-theme-surface-soft/70 p-4">
        <button
          type="button"
          class="flex min-h-[36px] w-full items-center justify-between text-left"
          @click="showAdvancedCardFields = !showAdvancedCardFields"
        >
          <span class="text-xs font-medium text-theme-accent-deep">
            角色卡标准字段（{{ draft.card.spec === 'chara_card_v2' ? 'V2' : 'V3' }}）
          </span>
          <ChevronUp v-if="showAdvancedCardFields" :size="16" class="text-theme-ink-muted" />
          <ChevronDown v-else :size="16" class="text-theme-ink-muted" />
        </button>

        <div v-if="showAdvancedCardFields" class="mt-3 space-y-3 border-t border-theme-border pt-3">
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">角色描述（description）</label>
            <textarea
              v-model="draft.card.data.description"
              rows="2"
              placeholder="标准角色描述文本..."
              class="mt-1 w-full resize-y rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">场景（scenario）</label>
            <textarea
              v-model="draft.card.data.scenario"
              rows="2"
              placeholder="当前对话场景..."
              class="mt-1 w-full resize-y rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">开场白（first_mes）</label>
            <textarea
              v-model="draft.card.data.first_mes"
              rows="2"
              placeholder="第一条对话消息..."
              class="mt-1 w-full resize-y rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">对话示例（mes_example）</label>
            <textarea
              v-model="draft.card.data.mes_example"
              rows="2"
              placeholder="<START>..."
              class="mt-1 w-full resize-y rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>

          <!-- Alternate Greetings -->
          <div>
            <div class="flex items-center justify-between">
              <label class="text-xs font-medium text-theme-accent-deep">备选开场白（alternate_greetings）</label>
              <button
                type="button"
                class="text-xs font-medium text-theme-accent-deep"
                @click="addAlternateGreeting"
              >
                + 添加
              </button>
            </div>
            <div
              v-for="(_, idx) in draft.card.data.alternate_greetings"
              :key="idx"
              class="mt-1.5 flex items-start gap-2"
            >
              <textarea
                v-model="draft.card.data.alternate_greetings[idx]"
                rows="2"
                class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 py-1.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
              />
              <button
                type="button"
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-theme-ink-muted hover:text-[#B4534B]"
                @click="removeAlternateGreeting(idx)"
              >
                <X :size="14" />
              </button>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">系统提示词（system_prompt）</label>
            <textarea
              v-model="draft.card.data.system_prompt"
              rows="2"
              class="mt-1 w-full resize-y rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">历史后指令（post_history_instructions）</label>
            <textarea
              v-model="draft.card.data.post_history_instructions"
              rows="2"
              class="mt-1 w-full resize-y rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">作者（creator）</label>
              <input
                v-model="draft.card.data.creator"
                type="text"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
              />
            </div>
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">版本（character_version）</label>
              <input
                v-model="draft.card.data.character_version"
                type="text"
                class="mt-1 w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">作者备注（creator_notes）</label>
            <textarea
              v-model="draft.card.data.creator_notes"
              rows="2"
              class="mt-1 w-full resize-y rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>

          <!-- Tags -->
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">标签（tags）</label>
            <div class="mt-1 flex gap-2">
              <input
                v-model="newTagInput"
                type="text"
                placeholder="输入标签"
                class="min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 py-1.5 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
                @keydown.enter.prevent="addTag"
              />
              <button
                type="button"
                class="min-h-[36px] shrink-0 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep"
                @click="addTag"
              >
                添加
              </button>
            </div>
            <div v-if="draft.card.data.tags.length > 0" class="mt-2 flex flex-wrap gap-1.5">
              <button
                v-for="tag in draft.card.data.tags"
                :key="tag"
                type="button"
                class="inline-flex items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 py-0.5 text-xs text-theme-accent-deep"
                @click="removeTag(tag)"
              >
                <span>{{ tag }}</span>
                <X :size="12" />
              </button>
            </div>
          </div>

          <!-- V3 Optional Fields -->
          <template v-if="draft.card.spec === 'chara_card_v3'">
            <!-- Group Greetings -->
            <div class="border-t border-theme-border pt-3">
              <div class="flex items-center justify-between">
                <label class="text-xs font-medium text-theme-accent-deep">群聊开场白（group_greetings）</label>
                <button
                  type="button"
                  class="text-xs font-medium text-theme-accent-deep"
                  @click="addGroupGreeting"
                >
                  + 添加
                </button>
              </div>
              <div
                v-for="(gg, idx) in draft.card.data.group_greetings"
                :key="idx"
                class="mt-2 space-y-1.5 rounded-xl border border-theme-border bg-theme-bg p-2.5"
              >
                <div class="flex items-center gap-2">
                  <input
                    v-model="gg.name"
                    type="text"
                    placeholder="开场白名称（可选）"
                    class="min-w-0 flex-1 rounded-lg border border-theme-border bg-theme-surface-soft px-2.5 py-1 text-xs text-theme-ink focus:outline-none"
                  />
                  <button
                    type="button"
                    class="text-theme-ink-muted hover:text-[#B4534B]"
                    @click="removeGroupGreeting(idx)"
                  >
                    <X :size="14" />
                  </button>
                </div>
                <textarea
                  v-model="gg.greeting"
                  rows="2"
                  placeholder="群聊开场白内容..."
                  class="w-full rounded-lg border border-theme-border bg-theme-surface-soft px-2.5 py-1 text-xs text-theme-ink focus:outline-none"
                />
              </div>
            </div>

            <!-- V3 Assets -->
            <div>
              <div class="flex items-center justify-between">
                <label class="text-xs font-medium text-theme-accent-deep">资源列表（assets）</label>
                <button
                  type="button"
                  class="text-xs font-medium text-theme-accent-deep"
                  @click="addCardAsset"
                >
                  + 添加
                </button>
              </div>
              <div
                v-for="(asset, idx) in draft.card.data.assets"
                :key="idx"
                class="mt-2 space-y-1.5 rounded-xl border border-theme-border bg-theme-bg p-2.5"
              >
                <div class="flex items-center gap-2">
                  <select
                    v-model="asset.type"
                    class="rounded-lg border border-theme-border bg-theme-surface-soft px-2 py-1 text-xs text-theme-ink"
                  >
                    <option value="icon">icon</option>
                    <option value="expression">expression</option>
                    <option value="background">background</option>
                    <option value="misc">misc</option>
                  </select>
                  <input
                    v-model="asset.name"
                    type="text"
                    placeholder="名称"
                    class="min-w-0 flex-1 rounded-lg border border-theme-border bg-theme-surface-soft px-2 py-1 text-xs text-theme-ink"
                  />
                  <input
                    v-model="asset.ext"
                    type="text"
                    placeholder="ext"
                    class="w-14 rounded-lg border border-theme-border bg-theme-surface-soft px-2 py-1 text-xs text-theme-ink"
                  />
                  <button
                    type="button"
                    class="text-theme-ink-muted hover:text-[#B4534B]"
                    @click="removeCardAsset(idx)"
                  >
                    <X :size="14" />
                  </button>
                </div>
                <input
                  v-model="asset.data"
                  type="text"
                  placeholder="base64 或 embedded:// URI"
                  class="w-full rounded-lg border border-theme-border bg-theme-surface-soft px-2.5 py-1 text-xs text-theme-ink"
                />
              </div>
            </div>

            <!-- V3 Multilingual Creator Notes -->
            <div>
              <label class="block text-xs font-medium text-theme-accent-deep">
                多语言作者备注（creator_notes_multilingual）
              </label>
              <div class="mt-1.5 flex gap-1.5">
                <input
                  v-model="newLangKey"
                  type="text"
                  placeholder="语言码 如 zh"
                  class="w-24 rounded-lg border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink"
                />
                <input
                  v-model="newLangNote"
                  type="text"
                  placeholder="备注内容"
                  class="min-w-0 flex-1 rounded-lg border border-theme-border bg-theme-bg px-2.5 py-1.5 text-xs text-theme-ink"
                />
                <button
                  type="button"
                  class="shrink-0 rounded-lg border border-theme-border bg-theme-tint px-2.5 text-xs text-theme-accent-deep"
                  @click="addMultilingualNote"
                >
                  添加
                </button>
              </div>
              <div
                v-if="draft.card.data.creator_notes_multilingual"
                class="mt-2 space-y-1"
              >
                <div
                  v-for="(note, lang) in draft.card.data.creator_notes_multilingual"
                  :key="lang"
                  class="flex items-center justify-between gap-2 rounded-lg bg-theme-surface-soft px-2.5 py-1.5 text-xs text-theme-accent-deep"
                >
                  <span class="truncate">{{ lang }}: {{ note }}</span>
                  <button
                    type="button"
                    class="shrink-0 text-theme-ink-muted hover:text-[#B4534B]"
                    @click="removeMultilingualNote(String(lang))"
                  >
                    <X :size="13" />
                  </button>
                </div>
              </div>
            </div>
          <!-- SillyTavern Extensions Summary (depth_prompt & regex_scripts) -->
          <div
            v-if="draft.card.data.extensions?.depth_prompt?.prompt || (Array.isArray(draft.card.data.extensions?.regex_scripts) && draft.card.data.extensions.regex_scripts.length > 0)"
            class="space-y-1.5 rounded-xl border border-theme-border bg-theme-bg p-3 text-xs text-theme-accent-deep"
          >
            <p class="font-medium">酒馆扩展兼容状态（已无损保留）</p>
            <p v-if="draft.card.data.extensions?.depth_prompt?.prompt" class="text-[11px] text-theme-ink-muted">
              · Depth Prompt：深度 {{ draft.card.data.extensions.depth_prompt.depth ?? 4 }}（{{ draft.card.data.extensions.depth_prompt.role ?? 'system' }}）
            </p>
            <p v-if="Array.isArray(draft.card.data.extensions?.regex_scripts) && draft.card.data.extensions.regex_scripts.length > 0" class="text-[11px] text-theme-ink-muted">
              · 内置正则脚本：{{ draft.card.data.extensions.regex_scripts.length }} 条（将在对话/剧情中自动生效）
            </p>
          </div>
          </template>
        </div>
      </div>

      <!-- Character Variable Schema & Anti-Drift Rules -->
      <CharacterVariableEditor v-model="draft.variables!" />

      <!-- Associated Local World Books with Plus Button -->
      <div class="rounded-2xl border border-theme-border bg-theme-surface-soft/70 p-4">
        <div class="flex items-center justify-between gap-2">
          <label class="text-xs font-medium text-theme-accent-deep">
            世界书
          </label>
          <button
            type="button"
            aria-label="添加关联局部世界书"
            class="flex h-9 w-9 items-center justify-center rounded-xl border border-theme-border bg-theme-tint text-theme-accent-deep transition-colors duration-150 hover:bg-theme-tint-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60"
            @click="showWorldBookPicker = !showWorldBookPicker"
          >
            <Plus :size="17" :stroke-width="2.2" />
          </button>
        </div>

        <!-- Currently linked local world books -->
        <p
          v-if="linkedLocalBooks.length === 0 && !showWorldBookPicker"
          class="mt-2.5 text-xs text-theme-ink-muted"
        >
          点击右上角 + 添加需要关联的局部世界书
        </p>

        <div v-if="linkedLocalBooks.length > 0" class="mt-2.5 space-y-2">
          <div
            v-for="book in linkedLocalBooks"
            :key="book.id"
            class="flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-theme-accent bg-theme-tint px-3 py-2 text-theme-ink"
          >
            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium truncate">{{ book.name }}</p>
              <p v-if="book.tags.length > 0" class="text-[11px] text-theme-ink-muted truncate">
                {{ book.tags.join(' · ') }}
              </p>
            </div>
            <button
              type="button"
              aria-label="移除关联世界书"
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover hover:text-theme-ink"
              @click="toggleWorldBook(book.id)"
            >
              <X :size="15" />
            </button>
          </div>
        </div>

        <!-- Inline local world book picker toggled by + button -->
        <div
          v-if="showWorldBookPicker"
          class="mt-3 rounded-xl border border-theme-border bg-theme-bg p-3"
        >
          <div class="flex items-center justify-between pb-2">
            <span class="text-xs font-medium text-theme-accent-deep">选择局部世界书</span>
            <button
              type="button"
              class="text-xs font-medium text-theme-ink-muted hover:text-theme-ink"
              @click="showWorldBookPicker = false"
            >
              完成
            </button>
          </div>

          <p
            v-if="localWorldBooks.length === 0"
            class="py-2 text-xs text-theme-ink-muted"
          >
            暂无局部世界书，请先在桌面「世界书」创建。
          </p>

          <div v-else class="space-y-1.5">
            <button
              v-for="book in localWorldBooks"
              :key="book.id"
              type="button"
              class="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors"
              :class="
                draft.worldBookIds.includes(book.id)
                  ? 'border-theme-accent bg-theme-tint text-theme-ink'
                  : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted'
              "
              @click="toggleWorldBook(book.id)"
            >
              <div class="min-w-0 flex-1">
                <p class="text-xs font-medium truncate">{{ book.name }}</p>
                <p v-if="book.tags.length > 0" class="text-[11px] text-theme-ink-muted truncate">
                  {{ book.tags.join(' · ') }}
                </p>
              </div>
              <span
                class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                :class="
                  draft.worldBookIds.includes(book.id)
                    ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                    : 'border-theme-border bg-transparent'
                "
              >
                <Check v-if="draft.worldBookIds.includes(book.id)" :size="13" :stroke-width="2.5" />
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
