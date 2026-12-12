<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';
import {
  ChevronLeft,
  Download,
  FileUp,
  Gamepad2,
  Play,
  Plus,
  Sparkles,
  X,
} from 'lucide-vue-next';
import SimulatorPlayView, {
  type SimulatorSaveBranch,
} from '../components/SimulatorPlayView.vue';
import SimulatorWorldEditor, {
  type SimulatorWorldData,
} from '../components/SimulatorWorldEditor.vue';
import {
  exportSimulatorWorldJson,
  exportSimulatorWorldPng,
  importSimulatorCardFile,
} from '../utils/characterCardIO';
import type { StRegexScript } from '../types/models';
import {
  enqueuePersistRaw,
  idbReadAllEntries,
  persistKeyValue,
  pruneOversizedLocalStorageMirrors,
} from '../utils/idbStorage';

type AddModalStep = 'menu' | 'import';

const SIMULATOR_WORLDS_KEY = 'mini_phone_simulator_worlds_v1';
const SIMULATOR_BRANCHES_KEY = 'mini_phone_simulator_branches_v1';

function readSimulatorStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

let isHydratingSimulator = false;
const dirtySimulatorKeys = new Set<string>();

function writeSimulatorStorage<T>(key: string, value: T): void {
  if (isHydratingSimulator) return;
  dirtySimulatorKeys.add(key);
  persistKeyValue(key, value);
}

const ownedCards = ref<SimulatorWorldData[]>(
  readSimulatorStorage<SimulatorWorldData[]>(SIMULATOR_WORLDS_KEY, [])
);
const branchesByWorld = ref<Record<string, SimulatorSaveBranch[]>>(
  readSimulatorStorage<Record<string, SimulatorSaveBranch[]>>(SIMULATOR_BRANCHES_KEY, {})
);

watch(
  ownedCards,
  (val) => {
    writeSimulatorStorage(SIMULATOR_WORLDS_KEY, val);
  },
  { deep: true }
);

watch(
  branchesByWorld,
  (val) => {
    writeSimulatorStorage(SIMULATOR_BRANCHES_KEY, val);
  },
  { deep: true }
);

onMounted(async () => {
  const entries = await idbReadAllEntries();
  for (const key of [SIMULATOR_WORLDS_KEY, SIMULATOR_BRANCHES_KEY]) {
    if (entries[key] === undefined) {
      try {
        const legacy = localStorage.getItem(key);
        if (legacy) await enqueuePersistRaw(key, legacy);
      } catch {
        // ignore
      }
    }
  }

  isHydratingSimulator = true;
  try {
    if (!dirtySimulatorKeys.has(SIMULATOR_WORLDS_KEY) && entries[SIMULATOR_WORLDS_KEY]) {
      try {
        const parsed = JSON.parse(entries[SIMULATOR_WORLDS_KEY]) as SimulatorWorldData[];
        if (Array.isArray(parsed)) ownedCards.value = parsed;
      } catch {
        // ignore
      }
    }
    if (!dirtySimulatorKeys.has(SIMULATOR_BRANCHES_KEY) && entries[SIMULATOR_BRANCHES_KEY]) {
      try {
        const parsed = JSON.parse(entries[SIMULATOR_BRANCHES_KEY]) as Record<string, SimulatorSaveBranch[]>;
        if (parsed && typeof parsed === 'object') branchesByWorld.value = parsed;
      } catch {
        // ignore
      }
    }
    await nextTick();
  } finally {
    isHydratingSimulator = false;
  }
  pruneOversizedLocalStorageMirrors([SIMULATOR_WORLDS_KEY, SIMULATOR_BRANCHES_KEY]);
});

const showAddModal = ref(false);
const modalStep = ref<AddModalStep>('menu');
const importFileInput = ref<HTMLInputElement | null>(null);
const selectedImportFileName = ref('');
const pendingImportedWorld = ref<SimulatorWorldData | null>(null);
const isImportingFile = ref(false);
const importError = ref('');
const selectedWorldForMenu = ref<SimulatorWorldData | null>(null);
const worldExportNotice = ref('');
const worldExportError = ref('');
const isExportingPng = ref(false);
const playingWorld = ref<SimulatorWorldData | null>(null);
const editingWorld = ref<SimulatorWorldData | null>(null);

function createEmptyWorld(): SimulatorWorldData {
  const now = Date.now();
  return {
    id: `world_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: '',
    summary: '',
    cover: '',
    tags: [],
    characters: [],
    openingSetting: '',
    alternateGreetings: [],
    activeGreetingIndex: 0,
    statusBars: [],
    systemInstruction: '',
    worldBook: {
      id: `wb_${now}_${Math.random().toString(36).slice(2, 7)}`,
      name: '',
      description: '',
      isGlobal: false,
      tags: [],
      entries: [],
      updatedAt: now,
    },
    regexScripts: [],
    winLossRules: '',
    selectedApiId: '',
    selectedPresetId: '',
    selectedMaskId: '',
  };
}

function handleUpdateWorldBranches(worldId: string, nextBranches: SimulatorSaveBranch[]) {
  branchesByWorld.value[worldId] = nextBranches;
}

function handleUpdateWorldSelection(
  worldId: string,
  payload: {
    selectedApiId?: string;
    selectedPresetId?: string;
    selectedMaskId?: string;
    activeGreetingIndex?: number;
    regexScripts?: StRegexScript[];
  }
) {
  const idx = ownedCards.value.findIndex((item) => item.id === worldId);
  if (idx >= 0) {
    ownedCards.value[idx] = {
      ...ownedCards.value[idx],
      ...payload,
    };
    if (playingWorld.value && playingWorld.value.id === worldId) {
      playingWorld.value = ownedCards.value[idx];
    }
  }
}

function openAddModal() {
  modalStep.value = 'menu';
  selectedImportFileName.value = '';
  pendingImportedWorld.value = null;
  importError.value = '';
  showAddModal.value = true;
}

function closeAddModal() {
  showAddModal.value = false;
  modalStep.value = 'menu';
  pendingImportedWorld.value = null;
  importError.value = '';
}

function startCreateWorld() {
  closeAddModal();
  editingWorld.value = createEmptyWorld();
}

function openWorldActionModal(world: SimulatorWorldData) {
  worldExportNotice.value = '';
  worldExportError.value = '';
  selectedWorldForMenu.value = world;
}

function closeWorldActionModal() {
  selectedWorldForMenu.value = null;
  worldExportNotice.value = '';
  worldExportError.value = '';
}

function handleStartGameFromModal() {
  if (!selectedWorldForMenu.value) return;
  const target = selectedWorldForMenu.value;
  closeWorldActionModal();
  playingWorld.value = target;
}

function handleExportWorldJson() {
  if (!selectedWorldForMenu.value) return;
  worldExportError.value = '';
  exportSimulatorWorldJson(selectedWorldForMenu.value);
  worldExportNotice.value = `已导出「${selectedWorldForMenu.value.name || '未命名世界'}.json」（仅含世界设定）`;
}

async function handleExportWorldPng() {
  if (!selectedWorldForMenu.value || isExportingPng.value) return;
  worldExportError.value = '';
  isExportingPng.value = true;
  try {
    await exportSimulatorWorldPng(selectedWorldForMenu.value);
    worldExportNotice.value = `已导出「${selectedWorldForMenu.value.name || '未命名世界'}.png」（仅含世界设定）`;
  } catch (err) {
    worldExportError.value = err instanceof Error ? err.message : '导出 PNG 失败';
  } finally {
    isExportingPng.value = false;
  }
}

function openEditorFromPlay() {
  if (!playingWorld.value) return;
  editingWorld.value = playingWorld.value;
}

function handleSaveWorld(saved: SimulatorWorldData) {
  const existingIdx = ownedCards.value.findIndex((item) => item.id === saved.id);
  const normalized: SimulatorWorldData = {
    ...saved,
    name: saved.name.trim() || '未命名世界',
  };
  if (existingIdx >= 0) {
    ownedCards.value[existingIdx] = normalized;
  } else {
    ownedCards.value.unshift(normalized);
  }
  if (playingWorld.value && playingWorld.value.id === normalized.id) {
    playingWorld.value = normalized;
  }
  editingWorld.value = null;
}

async function handleImportFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  importError.value = '';
  pendingImportedWorld.value = null;
  if (!file) {
    input.value = '';
    return;
  }
  selectedImportFileName.value = file.name;
  isImportingFile.value = true;
  try {
    pendingImportedWorld.value = await importSimulatorCardFile(file);
  } catch (err) {
    importError.value = err instanceof Error ? err.message : '解析酒馆卡或文档失败';
  } finally {
    isImportingFile.value = false;
    input.value = '';
  }
}

function confirmImportPendingWorld() {
  if (!pendingImportedWorld.value) return;
  const imported: SimulatorWorldData = {
    ...pendingImportedWorld.value,
    name: pendingImportedWorld.value.name.trim() || '未命名世界',
  };
  ownedCards.value.unshift(imported);
  closeAddModal();
}
</script>

<template>
  <section
    aria-label="模拟器"
    class="relative flex h-full flex-col bg-theme-bg px-4 pb-6 pt-2.5 text-theme-ink"
  >
    <!-- Top Header -->
    <header class="shrink-0">
      <h1 class="text-base font-semibold tracking-tight text-theme-ink">
        模拟器
      </h1>
    </header>

    <!-- Main Area: Container for Owned Cards -->
    <div class="mt-2.5 flex-1 overflow-y-auto pb-16">
      <div
        v-if="ownedCards.length === 0"
        class="flex h-full min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-6 text-center"
      >
        <div class="flex h-14 w-14 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-ink-muted">
          <Gamepad2 :size="24" :stroke-width="1.8" />
        </div>
        <p class="mt-3 text-sm font-medium text-theme-accent-deep">
          暂无拥有的卡
        </p>
      </div>

      <div v-else class="grid grid-cols-2 gap-3">
        <button
          v-for="card in ownedCards"
          :key="card.id"
          type="button"
          class="flex flex-col overflow-hidden rounded-2xl border border-theme-border bg-theme-surface-soft text-left transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
          @click="openWorldActionModal(card)"
        >
          <div class="flex aspect-[4/3] w-full items-center justify-center bg-theme-surface-soft">
            <img
              v-if="card.cover"
              :src="card.cover"
              :alt="card.name"
              class="h-full w-full object-cover"
            />
            <Gamepad2 v-else :size="22" class="text-theme-accent" />
          </div>
          <div class="px-2.5 py-2">
            <h2 class="truncate text-xs font-semibold text-theme-ink">
              {{ card.name }}
            </h2>
            <p v-if="card.summary" class="mt-0.5 truncate text-[10px] text-theme-ink-muted">
              {{ card.summary }}
            </p>
          </div>
        </button>
      </div>
    </div>

    <!-- Bottom-Right Circular Add Button -->
    <button
      type="button"
      aria-label="添加世界"
      title="添加世界"
      class="absolute bottom-3.5 right-4 z-10 flex h-12 w-12 items-center justify-center rounded-full border border-theme-accent-deep bg-theme-accent-deep text-theme-on-accent shadow-[0_8px_20px_rgba(47,58,68,0.22)] transition-transform hover:bg-theme-accent-deep active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
      @click="openAddModal"
    >
      <Plus :size="24" :stroke-width="2.2" />
    </button>

    <!-- Add World Modal: 创建世界 / 导入世界 -->
    <div
      v-if="showAddModal"
      class="absolute inset-0 z-20 flex items-center justify-center bg-theme-ink/40 p-5"
      @click.self="closeAddModal"
    >
      <div
        role="dialog"
        aria-label="世界选项"
        class="w-full max-w-xs rounded-2xl border border-theme-border bg-theme-bg p-4 shadow-xl"
      >
        <div class="flex items-center justify-between border-b border-theme-border pb-2.5">
          <div class="flex items-center gap-1.5">
            <button
              v-if="modalStep !== 'menu'"
              type="button"
              aria-label="返回选项"
              class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover"
              @click="modalStep = 'menu'"
            >
              <ChevronLeft :size="16" />
            </button>
            <h2 class="text-sm font-semibold text-theme-ink">
              {{ modalStep === 'import' ? '导入世界' : '选择方式' }}
            </h2>
          </div>

          <button
            type="button"
            aria-label="关闭"
            class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover"
            @click="closeAddModal"
          >
            <X :size="15" />
          </button>
        </div>

        <!-- Step 1: Two Options (创建世界 & 导入世界) -->
        <div v-if="modalStep === 'menu'" class="mt-3 space-y-2.5">
          <button
            type="button"
            class="flex w-full items-start gap-3 rounded-xl border border-theme-border bg-theme-surface-soft p-3 text-left transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
            @click="startCreateWorld"
          >
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-theme-tint text-theme-accent-deep">
              <Sparkles :size="17" />
            </span>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-theme-ink">创建世界</p>
            </div>
          </button>

          <button
            type="button"
            class="flex w-full items-start gap-3 rounded-xl border border-theme-border bg-theme-surface-soft p-3 text-left transition-colors hover:bg-theme-tint-hover active:scale-[0.99]"
            @click="modalStep = 'import'"
          >
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-theme-tint text-theme-accent-deep">
              <FileUp :size="17" />
            </span>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-theme-ink">导入世界</p>
              <p class="mt-1 text-[11px] leading-relaxed text-theme-ink-muted">
                支持酒馆角色/世界卡（.png / .json / .charx）与 .txt / .docx 设定文档；卡内世界书、备选开场白与内置正则将独立保存于当前卡片。
              </p>
            </div>
          </button>
        </div>

        <!-- Step 2: Import World (SillyTavern Card / Text) -->
        <div v-else class="mt-3 space-y-3">
          <div>
            <input
              ref="importFileInput"
              type="file"
              accept=".png,.json,.charx,.zip,.txt,.docx"
              class="hidden"
              @change="handleImportFileChange"
            />
            <button
              type="button"
              :disabled="isImportingFile"
              class="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover disabled:opacity-55"
              @click="importFileInput?.click()"
            >
              <FileUp :size="14" />
              <span>{{ isImportingFile ? '正在解析...' : '选择酒馆卡 (.png/.json/.charx) 或文本' }}</span>
            </button>
            <p v-if="selectedImportFileName" class="mt-1.5 truncate text-[11px] text-theme-accent-deep">
              已选文件：{{ selectedImportFileName }}
            </p>
          </div>

          <p
            v-if="importError"
            class="rounded-xl border border-[#E5C9C5] bg-[#FAF0EE] px-2.5 py-2 text-[11px] text-[#A44A42]"
          >
            {{ importError }}
          </p>

          <div
            v-if="pendingImportedWorld"
            class="space-y-2 rounded-xl border border-theme-border bg-theme-surface-soft p-2.5"
          >
            <div class="flex items-center gap-2.5">
              <div class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-theme-border bg-theme-bg">
                <img
                  v-if="pendingImportedWorld.cover"
                  :src="pendingImportedWorld.cover"
                  :alt="pendingImportedWorld.name"
                  class="h-full w-full object-cover"
                />
                <Gamepad2 v-else :size="18" class="text-theme-accent" />
              </div>
              <div class="min-w-0 flex-1">
                <p class="truncate text-xs font-semibold text-theme-ink">
                  {{ pendingImportedWorld.name }}
                </p>
                <p class="mt-0.5 text-[10px] text-theme-ink-muted">
                  开场 {{ 1 + (pendingImportedWorld.alternateGreetings?.length ?? 0) }} 个 · 世界书 {{ pendingImportedWorld.worldBook.entries.length }} 条 · 卡内正则 {{ pendingImportedWorld.regexScripts?.length ?? 0 }} 条
                </p>
              </div>
            </div>

            <button
              type="button"
              class="flex min-h-[38px] w-full items-center justify-center rounded-xl bg-theme-accent-deep text-xs font-semibold text-theme-on-accent transition-colors hover:bg-theme-accent-deep active:scale-[0.99]"
              @click="confirmImportPendingWorld"
            >
              确认导入到模拟器
            </button>
          </div>

          <p class="rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 py-2 text-[11px] leading-relaxed text-theme-ink-muted">
            角色、世界书与卡内正则仅保存在当前模拟器卡片内独立使用，导入后可在编辑面随时修改。
          </p>
        </div>
      </div>
    </div>

    <!-- Existing World Action Modal: 开始游戏 / 导出数据 (.json & .png) -->
    <div
      v-if="selectedWorldForMenu"
      class="absolute inset-0 z-20 flex items-center justify-center bg-theme-ink/40 p-5"
      @click.self="closeWorldActionModal"
    >
      <div
        role="dialog"
        :aria-label="selectedWorldForMenu.name || '世界选项'"
        class="w-full max-w-xs rounded-2xl border border-theme-border bg-theme-bg p-4 shadow-xl"
      >
        <div class="flex items-center justify-between border-b border-theme-border pb-2.5">
          <h2 class="truncate text-sm font-semibold text-theme-ink">
            {{ selectedWorldForMenu.name || '未命名世界' }}
          </h2>
          <button
            type="button"
            aria-label="关闭"
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover"
            @click="closeWorldActionModal"
          >
            <X :size="15" />
          </button>
        </div>

        <div class="mt-3 space-y-2.5">
          <button
            type="button"
            class="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-theme-accent-deep px-3 text-sm font-semibold text-theme-on-accent transition-colors hover:bg-theme-accent-deep active:scale-[0.99]"
            @click="handleStartGameFromModal"
          >
            <Play :size="15" />
            <span>开始游戏</span>
          </button>

          <div class="rounded-xl border border-theme-border bg-theme-surface-soft p-3">
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1.5 text-xs font-semibold text-theme-ink">
                <Download :size="14" class="text-theme-accent-deep" />
                <span>导出数据</span>
              </span>
              <span class="text-[10px] text-theme-ink-muted">仅导出设定，不含聊天数据</span>
            </div>

            <div class="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                class="flex min-h-[36px] items-center justify-center rounded-xl border border-theme-border bg-theme-tint text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
                @click="handleExportWorldJson"
              >
                .json 格式
              </button>

              <button
                type="button"
                :disabled="isExportingPng"
                class="flex min-h-[36px] items-center justify-center rounded-xl border border-theme-border bg-theme-tint text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover disabled:opacity-50"
                @click="handleExportWorldPng"
              >
                {{ isExportingPng ? '导出中...' : '.png 格式' }}
              </button>
            </div>

            <p v-if="worldExportNotice" class="mt-2 text-[11px] text-[#2E5138]">
              {{ worldExportNotice }}
            </p>
            <p v-if="worldExportError" class="mt-2 text-[11px] text-[#A44A42]">
              {{ worldExportError }}
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- Formal Simulator Interaction Screen -->
    <SimulatorPlayView
      v-if="playingWorld"
      :world="playingWorld"
      :initial-branches="branchesByWorld[playingWorld.id]"
      @back="playingWorld = null"
      @edit-world="openEditorFromPlay"
      @update-branches="handleUpdateWorldBranches(playingWorld.id, $event)"
      @update-world-selection="handleUpdateWorldSelection(playingWorld.id, $event)"
    />

    <!-- Full-Screen World Editor -->
    <SimulatorWorldEditor
      v-if="editingWorld"
      :initial-world="editingWorld"
      @back="editingWorld = null"
      @save="handleSaveWorld"
    />
  </section>
</template>
