<script setup lang="ts">
import { ref } from 'vue';
import {
  ChevronLeft,
  Download,
  FileUp,
  Gamepad2,
  Link2,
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
} from '../utils/characterCardIO';

type AddModalStep = 'menu' | 'import';

const ownedCards = ref<SimulatorWorldData[]>([]);
const branchesByWorld = ref<Record<string, SimulatorSaveBranch[]>>({});
const showAddModal = ref(false);
const modalStep = ref<AddModalStep>('menu');
const importFileInput = ref<HTMLInputElement | null>(null);
const selectedImportFileName = ref('');
const importPlatformUrl = ref('');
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
  payload: { selectedApiId?: string; selectedPresetId?: string; selectedMaskId?: string }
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
  importPlatformUrl.value = '';
  showAddModal.value = true;
}

function closeAddModal() {
  showAddModal.value = false;
  modalStep.value = 'menu';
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

function handleImportFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) {
    selectedImportFileName.value = file.name;
  }
  input.value = '';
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
                可包含多角色或模拟器酒馆卡、Word/PDF、TXT 设定文档，或粘贴 Isekai Zero、character.ai 等平台链接。角色、设定和开场会原样导入，导入后可在编辑面修改。
              </p>
            </div>
          </button>
        </div>

        <!-- Step 2: Import World Framework -->
        <div v-else class="mt-3 space-y-3">
          <div>
            <input
              ref="importFileInput"
              type="file"
              accept=".json,.png,.doc,.docx,.pdf,.txt"
              class="hidden"
              @change="handleImportFileChange"
            />
            <button
              type="button"
              class="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-theme-border bg-theme-tint px-3 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
              @click="importFileInput?.click()"
            >
              <FileUp :size="14" />
              <span>选择酒馆卡 / Word / PDF / TXT 文档</span>
            </button>
            <p v-if="selectedImportFileName" class="mt-1.5 truncate text-[11px] text-theme-accent-deep">
              已选文件：{{ selectedImportFileName }}
            </p>
          </div>

          <div>
            <label class="flex items-center gap-1 text-[11px] font-medium text-theme-accent-deep">
              <Link2 :size="12" />
              <span>或粘贴平台链接（Isekai Zero / character.ai 等）</span>
            </label>
            <input
              v-model="importPlatformUrl"
              type="url"
              placeholder="粘贴链接..."
              class="mt-1.5 min-h-[38px] w-full rounded-xl border border-theme-border bg-theme-surface-soft px-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
            />
          </div>

          <p class="rounded-xl border border-theme-border bg-theme-surface-soft px-2.5 py-2 text-[11px] leading-relaxed text-theme-ink-muted">
            角色、设定和开场会原样导入，导入后可在编辑面修改。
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
