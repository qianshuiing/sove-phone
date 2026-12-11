<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  FileUp,
  FolderOpen,
  GitBranch,
  Menu,
  Plus,
  Send,
  Upload,
  X,
} from 'lucide-vue-next';
import StoryMixedContent from './StoryMixedContent.vue';
import { createId, useAppStore } from '../composables/useAppStore';
import type { ChatApiProfile, ChatPreset, StRegexScript, UserMask } from '../types/models';
import { importPresetFromJson } from '../utils/presetIO';
import { applyRegexScripts, evaluateStMacros, type StMacroContext } from '../utils/sillyTavernEngine';
import type { SimulatorWorldData } from './SimulatorWorldEditor.vue';

export interface SimulatorTurnItem {
  id: string;
  role: 'opening' | 'character' | 'user';
  content: string;
  createdAt: number;
}

export interface SimulatorSaveBranch {
  id: string;
  name: string;
  turns: SimulatorTurnItem[];
  updatedAt: number;
}

type EditBarSection = 'edit' | 'api' | 'preset' | 'mask';

const props = defineProps<{
  world: SimulatorWorldData;
  initialBranches?: SimulatorSaveBranch[];
}>();

const emit = defineEmits<{
  (e: 'back'): void;
  (e: 'edit-world'): void;
  (e: 'update-branches', branches: SimulatorSaveBranch[]): void;
  (
    e: 'update-world-selection',
    payload: {
      selectedApiId?: string;
      selectedPresetId?: string;
      selectedMaskId?: string;
      activeGreetingIndex?: number;
      regexScripts?: StRegexScript[];
    }
  ): void;
}>();

const {
  chatApiProfiles,
  presets,
  userMasks,
  timeSettings,
  saveChatApiProfile,
  savePreset,
  saveUserMask,
} = useAppStore();

const greetingList = computed<string[]>(() => {
  const list: string[] = [props.world.openingSetting || ''];
  if (Array.isArray(props.world.alternateGreetings)) {
    for (const alt of props.world.alternateGreetings) {
      if (typeof alt === 'string' && alt.trim()) {
        list.push(alt);
      }
    }
  }
  return list;
});

const activeGreetingIdx = computed<number>(() => {
  const raw = props.world.activeGreetingIndex ?? 0;
  return Math.max(0, Math.min(raw, Math.max(0, greetingList.value.length - 1)));
});

function getActiveOpeningContent(): string {
  return (greetingList.value[activeGreetingIdx.value] ?? props.world.openingSetting ?? '').trim();
}

function createInitialTurns(): SimulatorTurnItem[] {
  const opening = getActiveOpeningContent();
  if (!opening) return [];
  return [
    {
      id: `turn_open_${Date.now()}`,
      role: 'opening',
      content: opening,
      createdAt: Date.now(),
    },
  ];
}

const branches = ref<SimulatorSaveBranch[]>(
  props.initialBranches && props.initialBranches.length > 0
    ? props.initialBranches.map((b) => ({
        ...b,
        turns: b.turns.map((t) => ({ ...t })),
      }))
    : [
        {
          id: 'branch_main',
          name: '主线存档',
          turns: createInitialTurns(),
          updatedAt: Date.now(),
        },
      ]
);
const activeBranchId = ref(branches.value[0]?.id ?? 'branch_main');
const statusExpanded = ref(true);
const showBranchModal = ref(false);
const draftInput = ref('');
const feedRef = ref<HTMLElement | null>(null);
const branchNotice = ref('');
const branchError = ref('');
const branchFileInput = ref<HTMLInputElement | null>(null);

// Independent collapsible Edit Navigation Bar state
const editNavExpanded = ref(false);
const activeEditSection = ref<EditBarSection | null>(null);

// Quick inline add/import state for independent Simulator selection + shared pool
const showAddApiForm = ref(false);
const newApiName = ref('');
const newApiUrl = ref('');
const newApiKey = ref('');
const newApiModel = ref('');

const showAddPresetForm = ref(false);
const newPresetName = ref('');
const newPresetContent = ref('');
const presetNotice = ref('');
const presetFileInput = ref<HTMLInputElement | null>(null);

const showAddMaskForm = ref(false);
const newMaskName = ref('');
const newMaskIdentity = ref('');
const newMaskBackground = ref('');

const activeBranch = computed(
  () => branches.value.find((b) => b.id === activeBranchId.value) ?? branches.value[0]
);

const selectedApiProfile = computed(
  () => chatApiProfiles.value.find((a) => a.id === props.world.selectedApiId) ?? null
);

const selectedPresetItem = computed(
  () => presets.value.find((p) => p.id === props.world.selectedPresetId) ?? null
);

const selectedMaskItem = computed(
  () => userMasks.value.find((m) => m.id === props.world.selectedMaskId) ?? null
);

const simulatorMacroContext = computed<StMacroContext>(() => {
  const mask = selectedMaskItem.value;
  const charName =
    props.world.characters[0]?.name?.trim() || props.world.name.trim() || '角色';
  const maskParts: string[] = [];
  if (mask) {
    if (mask.gender?.trim()) maskParts.push(`性别：${mask.gender.trim()}`);
    if (mask.age?.trim()) maskParts.push(`年龄：${mask.age.trim()}`);
    if (mask.identity?.trim()) maskParts.push(`身份：${mask.identity.trim()}`);
    if (mask.appearance?.trim()) maskParts.push(`外貌：${mask.appearance.trim()}`);
    if (mask.personality?.trim()) maskParts.push(`性格：${mask.personality.trim()}`);
    if (mask.background?.trim()) maskParts.push(`背景：${mask.background.trim()}`);
  }
  return {
    charName,
    userName: mask?.name?.trim() || '我',
    userPersona: maskParts.join('；'),
    description: props.world.summary || '',
    personality: props.world.characters[0]?.description || '',
    scenario: props.world.systemInstruction || '',
    now: timeSettings.value ? new Date() : new Date(),
    lastMessage: activeBranch.value?.turns[activeBranch.value.turns.length - 1]?.content || '',
    lastUserMessage: '',
    lastCharMessage: '',
  };
});

function formatSimulatorTurnContent(turn: SimulatorTurnItem, depthFromEnd: number): string {
  const ctx = simulatorMacroContext.value;
  const afterMacros = evaluateStMacros(turn.content, ctx);
  const scripts = props.world.regexScripts ?? [];
  if (scripts.length === 0) return afterMacros;
  return applyRegexScripts(afterMacros, scripts, turn.role === 'user' ? 1 : 2, {
    ctx,
    mode: 'display',
    depth: depthFromEnd,
  });
}

function selectGreetingIndex(nextIdx: number) {
  const total = greetingList.value.length;
  if (total === 0) return;
  const clamped = ((nextIdx % total) + total) % total;
  emit('update-world-selection', { activeGreetingIndex: clamped });
  const content = (greetingList.value[clamped] ?? '').trim();
  if (!activeBranch.value) return;
  const first = activeBranch.value.turns[0];
  if (first && first.role === 'opening') {
    first.content = content;
    syncBranches();
  } else if (content) {
    activeBranch.value.turns.unshift({
      id: `turn_open_${Date.now()}`,
      role: 'opening',
      content,
      createdAt: Date.now(),
    });
    syncBranches();
  }
}

function toggleCardRegexScript(idx: number) {
  const current = props.world.regexScripts ?? [];
  if (!current[idx]) return;
  const next = current.map((item, i) =>
    i === idx ? { ...item, disabled: !item.disabled } : item
  );
  emit('update-world-selection', { regexScripts: next });
}

function syncBranches() {
  emit(
    'update-branches',
    branches.value.map((b) => ({
      ...b,
      turns: b.turns.map((t) => ({ ...t })),
    }))
  );
}

watch(
  () => [props.world.openingSetting, props.world.alternateGreetings],
  () => {
    const nextOpening = getActiveOpeningContent();
    const first = activeBranch.value?.turns[0];
    if (first && first.role === 'opening') {
      first.content = nextOpening;
      syncBranches();
    } else if (!first && nextOpening && activeBranch.value) {
      activeBranch.value.turns.unshift({
        id: `turn_open_${Date.now()}`,
        role: 'opening',
        content: nextOpening,
        createdAt: Date.now(),
      });
      syncBranches();
    }
  }
);

function scrollToBottom() {
  void nextTick(() => {
    if (feedRef.value) {
      feedRef.value.scrollTop = feedRef.value.scrollHeight;
    }
  });
}

function toggleEditNavBar() {
  editNavExpanded.value = !editNavExpanded.value;
  if (!editNavExpanded.value) {
    activeEditSection.value = null;
  }
}

function handleSelectEditPartition(section: EditBarSection) {
  if (section === 'edit') {
    editNavExpanded.value = false;
    activeEditSection.value = null;
    emit('edit-world');
    return;
  }
  activeEditSection.value = activeEditSection.value === section ? null : section;
}

function handleSendInput(overrideText?: string) {
  const text = (typeof overrideText === 'string' ? overrideText : draftInput.value).trim();
  if (!text || !activeBranch.value) return;
  activeBranch.value.turns.push({
    id: `turn_user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    role: 'user',
    content: text,
    createdAt: Date.now(),
  });
  activeBranch.value.updatedAt = Date.now();
  if (typeof overrideText !== 'string') {
    draftInput.value = '';
  }
  syncBranches();
  scrollToBottom();
}

function handleSelectStoryOption(optionText: string) {
  if (!optionText.trim()) return;
  handleSendInput(optionText);
}

function loadBranch(branchId: string) {
  activeBranchId.value = branchId;
  branchError.value = '';
  branchNotice.value = '';
  showBranchModal.value = false;
  scrollToBottom();
}

function exportBranch(branch: SimulatorSaveBranch) {
  branchError.value = '';
  const payload = {
    type: 'simulator_branch',
    version: 1,
    worldId: props.world.id,
    worldName: props.world.name,
    branch,
    exportedAt: Date.now(),
  };
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeWorld = (props.world.name || 'world').replace(/[\\/:*?"<>|]/g, '_');
  const safeBranch = (branch.name || 'branch').replace(/[\\/:*?"<>|]/g, '_');
  link.href = url;
  link.download = `${safeWorld}_${safeBranch}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  branchNotice.value = `已导出分支「${branch.name}」`;
}

function normalizeImportedTurns(rawTurns: unknown): SimulatorTurnItem[] {
  if (!Array.isArray(rawTurns)) return [];
  return rawTurns
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const normalizedRole: SimulatorTurnItem['role'] =
        item.role === 'user'
          ? 'user'
          : item.role === 'character' || item.role === 'assistant' || item.role === 'model'
            ? 'character'
            : 'opening';
      return {
        id: typeof item.id === 'string' && item.id ? item.id : `turn_imp_${Date.now()}_${idx}`,
        role: normalizedRole,
        content: String(item.content ?? ''),
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
      };
    });
}

async function handleImportBranchFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  branchError.value = '';
  branchNotice.value = '';
  if (!file) return;

  try {
    const text = await file.text();
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const rawBranch = (
      parsed.branch && typeof parsed.branch === 'object' ? parsed.branch : parsed
    ) as Record<string, unknown>;

    if (!Array.isArray(rawBranch.turns)) {
      throw new Error('文件中未包含有效的分支存档内容（turns）');
    }

    const importedTurns = normalizeImportedTurns(rawBranch.turns);
    const importedName =
      typeof rawBranch.name === 'string' && rawBranch.name.trim()
        ? rawBranch.name.trim()
        : file.name.replace(/\.json$/i, '') || '导入分支';

    const newBranch: SimulatorSaveBranch = {
      id: `branch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: importedName,
      turns: importedTurns,
      updatedAt: Date.now(),
    };
    branches.value.push(newBranch);
    activeBranchId.value = newBranch.id;
    branchNotice.value = `已导入分支「${newBranch.name}」`;
    syncBranches();
    scrollToBottom();
  } catch (err) {
    branchError.value = err instanceof Error ? err.message : '导入分支文件解析失败';
  } finally {
    input.value = '';
  }
}

function duplicateCurrentBranch() {
  if (!activeBranch.value) return;
  const newId = `branch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const copyIndex = branches.value.length + 1;
  branches.value.push({
    id: newId,
    name: `分路存档 ${copyIndex}`,
    turns: activeBranch.value.turns.map((t) => ({ ...t })),
    updatedAt: Date.now(),
  });
  activeBranchId.value = newId;
  syncBranches();
  branchNotice.value = `已复制开辟「分路存档 ${copyIndex}」`;
}

function handleAddSharedApi() {
  const name = newApiName.value.trim();
  const apiUrl = newApiUrl.value.trim();
  const model = newApiModel.value.trim();
  if (!name && !apiUrl && !model) return;
  const newProfile: ChatApiProfile = {
    id: createId('api'),
    name: name || model || '模拟器 API',
    apiUrl,
    apiKey: newApiKey.value.trim(),
    model,
    temperature: 0.85,
    maxTokens: 1200,
    topP: 1,
    availableModels: model ? [model] : [],
    updatedAt: Date.now(),
  };
  saveChatApiProfile(newProfile, { activate: false });
  emit('update-world-selection', { selectedApiId: newProfile.id });
  newApiName.value = '';
  newApiUrl.value = '';
  newApiKey.value = '';
  newApiModel.value = '';
  showAddApiForm.value = false;
}

function handleAddSharedPreset() {
  const name = newPresetName.value.trim();
  const content = newPresetContent.value.trim();
  if (!name && !content) return;
  const newPreset: ChatPreset = {
    id: createId('preset'),
    mode: 'story',
    name: name || '模拟器预设',
    description: '',
    temperature: 0.85,
    topP: 1,
    maxTokens: 1600,
    presencePenalty: 0,
    frequencyPenalty: 0,
    entries: content
      ? [
          {
            id: createId('p_entry'),
            name: '系统提示词',
            role: 'system',
            content,
            enabled: true,
            order: 100,
          },
        ]
      : [],
    updatedAt: Date.now(),
  };
  savePreset(newPreset, { activate: false });
  emit('update-world-selection', { selectedPresetId: newPreset.id });
  newPresetName.value = '';
  newPresetContent.value = '';
  showAddPresetForm.value = false;
  presetNotice.value = `已添加预设「${newPreset.name}」并同步至共享库`;
}

function handleImportSharedPresetFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  presetNotice.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const imported = importPresetFromJson(
        text,
        file.name.replace(/\.json$/i, '') || '导入预设',
        'story'
      );
      savePreset(imported, { activate: false });
      emit('update-world-selection', { selectedPresetId: imported.id });
      presetNotice.value = `已导入预设「${imported.name}」并同步至共享库`;
    } catch {
      presetNotice.value = '预设 JSON 格式解析失败';
    }
  };
  reader.readAsText(file, 'utf-8');
  input.value = '';
}

function handleAddSharedMask() {
  const name = newMaskName.value.trim();
  if (!name) return;
  const newMask: UserMask = {
    id: createId('mask'),
    name,
    avatar: '',
    gender: '',
    age: '',
    identity: newMaskIdentity.value.trim(),
    appearance: '',
    personality: '',
    background: newMaskBackground.value.trim(),
    isGlobal: false,
    boundRoomIds: [],
    updatedAt: Date.now(),
  };
  saveUserMask(newMask);
  emit('update-world-selection', { selectedMaskId: newMask.id });
  newMaskName.value = '';
  newMaskIdentity.value = '';
  newMaskBackground.value = '';
  showAddMaskForm.value = false;
}
</script>

<template>
  <section
    :aria-label="`${world.name || '模拟器'}交互界面`"
    class="absolute inset-0 z-20 flex flex-col bg-theme-bg text-theme-ink"
  >
    <!-- Narrow Top Header -->
    <header class="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-theme-border bg-theme-bg px-2.5">
      <button
        type="button"
        class="flex min-h-[34px] shrink-0 items-center gap-0.5 rounded-xl px-2 text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
        @click="emit('back')"
      >
        <ChevronLeft :size="16" />
        <span>返回</span>
      </button>

      <div class="min-w-0 flex-1 text-center">
        <h1 class="truncate text-xs font-semibold text-theme-ink">
          {{ world.name || '未命名世界' }}
        </h1>
        <p class="truncate text-[10px] text-theme-ink-muted">
          {{ activeBranch?.name }}
        </p>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label="存档分支"
          class="flex min-h-[32px] items-center gap-1 rounded-xl border border-theme-border bg-theme-surface-soft px-2 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="branchNotice = ''; branchError = ''; showBranchModal = true"
        >
          <GitBranch :size="12" />
          <span>分支</span>
        </button>

        <button
          type="button"
          aria-label="展开折叠导航栏"
          title="折叠导航栏"
          :aria-expanded="editNavExpanded"
          class="flex h-8 w-8 items-center justify-center rounded-full border transition-colors active:scale-95"
          :class="
            editNavExpanded
              ? 'border-theme-accent-deep bg-theme-accent-deep text-theme-on-accent'
              : 'border-theme-border bg-theme-surface-soft text-theme-accent-deep hover:bg-theme-tint-hover'
          "
          @click="toggleEditNavBar"
        >
          <X v-if="editNavExpanded" :size="15" />
          <Menu v-else :size="15" />
        </button>
      </div>
    </header>

    <!-- Independent Collapsible Navigation Bar (编辑 / API / 预设 / User面具) -->
    <div
      v-if="editNavExpanded"
      class="shrink-0 border-b border-theme-border bg-theme-surface-soft"
    >
      <nav
        aria-label="独立折叠导航栏"
        class="grid grid-cols-4 gap-1.5 px-3 py-2"
      >
        <button
          type="button"
          class="flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-xl border border-theme-border bg-theme-bg px-1 py-1 text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
          @click="handleSelectEditPartition('edit')"
        >
          <span class="flex items-center gap-1">
            <Edit3 :size="12" />
            <span>编辑</span>
          </span>
          <span class="max-w-full truncate text-[9px] font-normal text-theme-ink-muted">
            世界设定
          </span>
        </button>

        <button
          type="button"
          class="flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-xs font-medium transition-colors"
          :class="
            activeEditSection === 'api'
              ? 'border-theme-accent-deep bg-theme-accent-deep text-theme-on-accent'
              : 'border-theme-border bg-theme-bg text-theme-accent-deep hover:bg-theme-tint-hover'
          "
          @click="handleSelectEditPartition('api')"
        >
          <span class="flex items-center gap-1">
            <span
              v-if="selectedApiProfile"
              class="h-1.5 w-1.5 shrink-0 rounded-full"
              :class="activeEditSection === 'api' ? 'bg-[#A8D5BA]' : 'bg-theme-accent-deep'"
            />
            <span>API</span>
          </span>
          <span
            class="max-w-full truncate text-[9px] font-normal"
            :class="activeEditSection === 'api' ? 'text-theme-on-accent/85' : 'text-theme-ink-muted'"
          >
            {{ selectedApiProfile ? selectedApiProfile.name || '已选' : '未选' }}
          </span>
        </button>

        <button
          type="button"
          class="flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-xs font-medium transition-colors"
          :class="
            activeEditSection === 'preset'
              ? 'border-theme-accent-deep bg-theme-accent-deep text-theme-on-accent'
              : 'border-theme-border bg-theme-bg text-theme-accent-deep hover:bg-theme-tint-hover'
          "
          @click="handleSelectEditPartition('preset')"
        >
          <span class="flex items-center gap-1">
            <span
              v-if="selectedPresetItem"
              class="h-1.5 w-1.5 shrink-0 rounded-full"
              :class="activeEditSection === 'preset' ? 'bg-[#A8D5BA]' : 'bg-theme-accent-deep'"
            />
            <span>预设</span>
          </span>
          <span
            class="max-w-full truncate text-[9px] font-normal"
            :class="activeEditSection === 'preset' ? 'text-theme-on-accent/85' : 'text-theme-ink-muted'"
          >
            {{ selectedPresetItem ? selectedPresetItem.name || '已选' : '未选' }}
          </span>
        </button>

        <button
          type="button"
          class="flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-xs font-medium transition-colors"
          :class="
            activeEditSection === 'mask'
              ? 'border-theme-accent-deep bg-theme-accent-deep text-theme-on-accent'
              : 'border-theme-border bg-theme-bg text-theme-accent-deep hover:bg-theme-tint-hover'
          "
          @click="handleSelectEditPartition('mask')"
        >
          <span class="flex items-center gap-1">
            <span
              v-if="selectedMaskItem"
              class="h-1.5 w-1.5 shrink-0 rounded-full"
              :class="activeEditSection === 'mask' ? 'bg-[#A8D5BA]' : 'bg-theme-accent-deep'"
            />
            <span>User 面具</span>
          </span>
          <span
            class="max-w-full truncate text-[9px] font-normal"
            :class="activeEditSection === 'mask' ? 'text-theme-on-accent/85' : 'text-theme-ink-muted'"
          >
            {{ selectedMaskItem ? selectedMaskItem.name : '未选' }}
          </span>
        </button>
      </nav>

      <!-- Partition Panel: API -->
      <div
        v-if="activeEditSection === 'api'"
        class="max-h-64 space-y-2 overflow-y-auto border-t border-theme-border bg-theme-bg px-3 py-2.5"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] text-theme-ink-muted">
            当前已选：{{ selectedApiProfile ? (selectedApiProfile.name || '未命名 API') : '暂不指定' }}
          </span>
          <button
            type="button"
            class="flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] font-medium text-theme-accent-deep"
            @click="showAddApiForm = !showAddApiForm"
          >
            <Plus :size="12" />
            <span>{{ showAddApiForm ? '收起' : '添加 API' }}</span>
          </button>
        </div>

        <div class="space-y-1.5">
          <button
            type="button"
            class="flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left text-xs transition-colors"
            :class="
              !world.selectedApiId
                ? 'border-theme-accent-deep bg-theme-tint text-theme-ink'
                : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted hover:bg-theme-tint-hover'
            "
            @click="emit('update-world-selection', { selectedApiId: '' })"
          >
            <span>暂不指定 API</span>
            <span
              v-if="!world.selectedApiId"
              class="flex shrink-0 items-center gap-0.5 rounded-md bg-theme-accent-deep px-1.5 py-0.5 text-[10px] font-medium text-theme-on-accent"
            >
              <Check :size="10" />
              <span>已选</span>
            </span>
          </button>

          <button
            v-for="api in chatApiProfiles"
            :key="api.id"
            type="button"
            class="flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors"
            :class="
              world.selectedApiId === api.id
                ? 'border-theme-accent-deep bg-theme-tint text-theme-ink'
                : 'border-theme-border bg-theme-surface-soft text-theme-ink hover:bg-theme-tint-hover'
            "
            @click="emit('update-world-selection', { selectedApiId: api.id })"
          >
            <span class="min-w-0 truncate font-medium">
              {{ api.name || '未命名 API' }}{{ api.model ? ` · ${api.model}` : '' }}
            </span>
            <span
              v-if="world.selectedApiId === api.id"
              class="flex shrink-0 items-center gap-0.5 rounded-md bg-theme-accent-deep px-1.5 py-0.5 text-[10px] font-medium text-theme-on-accent"
            >
              <Check :size="10" />
              <span>已选</span>
            </span>
          </button>
        </div>

        <div v-if="showAddApiForm" class="space-y-1.5 rounded-xl border border-theme-border bg-theme-surface-soft p-2.5">
          <input
            v-model="newApiName"
            type="text"
            placeholder="方案名称..."
            class="min-h-[32px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:outline-none"
          />
          <input
            v-model="newApiUrl"
            type="url"
            placeholder="API 地址..."
            class="min-h-[32px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:outline-none"
          />
          <input
            v-model="newApiKey"
            type="password"
            placeholder="API Key..."
            class="min-h-[32px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:outline-none"
          />
          <input
            v-model="newApiModel"
            type="text"
            placeholder="模型名称..."
            class="min-h-[32px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:outline-none"
          />
          <button
            type="button"
            class="min-h-[32px] w-full rounded-lg bg-theme-accent-deep text-xs font-medium text-theme-on-accent"
            @click="handleAddSharedApi"
          >
            保存并添加到共享库
          </button>
        </div>
      </div>

      <!-- Partition Panel: 预设 -->
      <div
        v-else-if="activeEditSection === 'preset'"
        class="max-h-64 space-y-2 overflow-y-auto border-t border-theme-border bg-theme-bg px-3 py-2.5"
      >
        <input
          ref="presetFileInput"
          type="file"
          accept=".json"
          class="hidden"
          @change="handleImportSharedPresetFile"
        />

        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[11px] text-theme-ink-muted">
            当前已选：{{ selectedPresetItem ? (selectedPresetItem.name || '未命名预设') : '暂不指定' }}
          </span>
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="flex min-h-[28px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] font-medium text-theme-accent-deep"
              @click="presetFileInput?.click()"
            >
              <FileUp :size="12" />
              <span>导入</span>
            </button>
            <button
              type="button"
              class="flex min-h-[28px] items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] font-medium text-theme-accent-deep"
              @click="showAddPresetForm = !showAddPresetForm"
            >
              <Plus :size="12" />
              <span>{{ showAddPresetForm ? '收起' : '添加' }}</span>
            </button>
          </div>
        </div>

        <div class="space-y-1.5">
          <button
            type="button"
            class="flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left text-xs transition-colors"
            :class="
              !world.selectedPresetId
                ? 'border-theme-accent-deep bg-theme-tint text-theme-ink'
                : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted hover:bg-theme-tint-hover'
            "
            @click="emit('update-world-selection', { selectedPresetId: '' })"
          >
            <span>暂不指定预设</span>
            <span
              v-if="!world.selectedPresetId"
              class="flex shrink-0 items-center gap-0.5 rounded-md bg-theme-accent-deep px-1.5 py-0.5 text-[10px] font-medium text-theme-on-accent"
            >
              <Check :size="10" />
              <span>已选</span>
            </span>
          </button>

          <button
            v-for="preset in presets"
            :key="preset.id"
            type="button"
            class="flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors"
            :class="
              world.selectedPresetId === preset.id
                ? 'border-theme-accent-deep bg-theme-tint text-theme-ink'
                : 'border-theme-border bg-theme-surface-soft text-theme-ink hover:bg-theme-tint-hover'
            "
            @click="emit('update-world-selection', { selectedPresetId: preset.id })"
          >
            <span class="min-w-0 truncate font-medium">
              {{ preset.name || '未命名预设' }}（{{ preset.mode === 'story' ? '剧情' : '聊天' }}）
            </span>
            <span
              v-if="world.selectedPresetId === preset.id"
              class="flex shrink-0 items-center gap-0.5 rounded-md bg-theme-accent-deep px-1.5 py-0.5 text-[10px] font-medium text-theme-on-accent"
            >
              <Check :size="10" />
              <span>已选</span>
            </span>
          </button>
        </div>

        <p v-if="presetNotice" class="text-[11px] text-theme-accent-deep">
          {{ presetNotice }}
        </p>

        <div v-if="showAddPresetForm" class="space-y-1.5 rounded-xl border border-theme-border bg-theme-surface-soft p-2.5">
          <input
            v-model="newPresetName"
            type="text"
            placeholder="预设名称..."
            class="min-h-[32px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:outline-none"
          />
          <textarea
            v-model="newPresetContent"
            rows="2"
            placeholder="预设系统提示词内容..."
            class="w-full rounded-lg border border-theme-border bg-theme-bg p-2 text-xs text-theme-ink focus:outline-none"
          />
          <button
            type="button"
            class="min-h-[32px] w-full rounded-lg bg-theme-accent-deep text-xs font-medium text-theme-on-accent"
            @click="handleAddSharedPreset"
          >
            保存并添加到共享库
          </button>
        </div>
      </div>

      <!-- Partition Panel: User 面具 -->
      <div
        v-else-if="activeEditSection === 'mask'"
        class="max-h-64 space-y-2 overflow-y-auto border-t border-theme-border bg-theme-bg px-3 py-2.5"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] text-theme-ink-muted">
            当前已选：{{ selectedMaskItem ? selectedMaskItem.name : '不使用面具' }}
          </span>
          <button
            type="button"
            class="flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg border border-theme-border bg-theme-tint px-2 text-[11px] font-medium text-theme-accent-deep"
            @click="showAddMaskForm = !showAddMaskForm"
          >
            <Plus :size="12" />
            <span>{{ showAddMaskForm ? '收起' : '添加面具' }}</span>
          </button>
        </div>

        <div class="space-y-1.5">
          <button
            type="button"
            class="flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left text-xs transition-colors"
            :class="
              !world.selectedMaskId
                ? 'border-theme-accent-deep bg-theme-tint text-theme-ink'
                : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted hover:bg-theme-tint-hover'
            "
            @click="emit('update-world-selection', { selectedMaskId: '' })"
          >
            <span>不使用面具</span>
            <span
              v-if="!world.selectedMaskId"
              class="flex shrink-0 items-center gap-0.5 rounded-md bg-theme-accent-deep px-1.5 py-0.5 text-[10px] font-medium text-theme-on-accent"
            >
              <Check :size="10" />
              <span>已选</span>
            </span>
          </button>

          <button
            v-for="mask in userMasks"
            :key="mask.id"
            type="button"
            class="flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors"
            :class="
              world.selectedMaskId === mask.id
                ? 'border-theme-accent-deep bg-theme-tint text-theme-ink'
                : 'border-theme-border bg-theme-surface-soft text-theme-ink hover:bg-theme-tint-hover'
            "
            @click="emit('update-world-selection', { selectedMaskId: mask.id })"
          >
            <span class="min-w-0 truncate font-medium">
              {{ mask.name }}{{ mask.identity ? ` · ${mask.identity}` : '' }}
            </span>
            <span
              v-if="world.selectedMaskId === mask.id"
              class="flex shrink-0 items-center gap-0.5 rounded-md bg-theme-accent-deep px-1.5 py-0.5 text-[10px] font-medium text-theme-on-accent"
            >
              <Check :size="10" />
              <span>已选</span>
            </span>
          </button>
        </div>

        <div v-if="showAddMaskForm" class="space-y-1.5 rounded-xl border border-theme-border bg-theme-surface-soft p-2.5">
          <input
            v-model="newMaskName"
            type="text"
            placeholder="面具名称..."
            class="min-h-[32px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:outline-none"
          />
          <input
            v-model="newMaskIdentity"
            type="text"
            placeholder="身份标签..."
            class="min-h-[32px] w-full rounded-lg border border-theme-border bg-theme-bg px-2.5 text-xs text-theme-ink focus:outline-none"
          />
          <textarea
            v-model="newMaskBackground"
            rows="2"
            placeholder="面具背景 / 设定..."
            class="w-full rounded-lg border border-theme-border bg-theme-bg p-2 text-xs text-theme-ink focus:outline-none"
          />
          <button
            type="button"
            class="min-h-[32px] w-full rounded-lg bg-theme-accent-deep text-xs font-medium text-theme-on-accent"
            @click="handleAddSharedMask"
          >
            保存并添加到共享库
          </button>
        </div>
      </div>

      <!-- Card-Scoped Regex Quick Toggle Strip (Isolated to Current Card) -->
      <div
        v-if="world.regexScripts && world.regexScripts.length > 0"
        class="border-t border-theme-border bg-theme-bg px-3 py-2"
      >
        <p class="mb-1.5 text-[10.5px] font-medium text-theme-ink-muted">
          卡内独立正则（{{ world.regexScripts.filter((r) => !r.disabled).length }}/{{ world.regexScripts.length }} 已启用）
        </p>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="(rx, rIdx) in world.regexScripts"
            :key="rx.id || `play_rx_${rIdx}`"
            type="button"
            class="inline-flex min-h-[26px] items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors"
            :class="
              !rx.disabled
                ? 'border-theme-accent-deep bg-theme-tint text-theme-accent-deep'
                : 'border-theme-border bg-theme-surface-soft text-theme-ink-muted'
            "
            @click="toggleCardRegexScript(rIdx)"
          >
            <span>{{ rx.scriptName || `正则 ${rIdx + 1}` }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Collapsible Status Bar Strip -->
    <div
      v-if="world.statusBars.length > 0"
      class="shrink-0 border-b border-theme-border bg-theme-surface-soft px-3 py-1.5"
    >
      <button
        type="button"
        class="flex w-full items-center justify-between text-left text-[11px] font-medium text-theme-accent-deep"
        @click="statusExpanded = !statusExpanded"
      >
        <span>状态栏</span>
        <ChevronUp v-if="statusExpanded" :size="14" />
        <ChevronDown v-else :size="14" />
      </button>

      <div
        v-if="statusExpanded"
        class="mt-1.5 grid grid-cols-3 gap-1.5"
      >
        <div
          v-for="item in world.statusBars"
          :key="item.id"
          class="rounded-xl border border-theme-border bg-theme-bg px-2 py-1.5"
        >
          <p class="truncate text-[10px] text-theme-ink-muted">
            {{ item.label || '状态项' }}
          </p>
          <p class="mt-0.5 truncate text-xs font-medium text-theme-ink">
            {{ item.value || '—' }}
          </p>
        </div>
      </div>
    </div>

    <!-- Main Interactive Narrative Viewport -->
    <div
      ref="feedRef"
      class="flex-1 space-y-3 overflow-y-auto px-3.5 py-3"
    >
      <div
        v-if="!activeBranch || activeBranch.turns.length === 0"
        class="flex h-full min-h-[180px] flex-col items-center justify-center rounded-2xl border border-dashed border-theme-border bg-theme-surface-soft px-4 text-center text-xs text-theme-ink-muted"
      >
        暂无开局设定内容，可在右上角折叠导航栏的「编辑」中填写或直接在下方输入内容开始。
      </div>

      <article
        v-for="(turn, tIdx) in activeBranch?.turns ?? []"
        :key="turn.id"
        class="rounded-2xl border px-3.5 py-3 text-sm leading-relaxed"
        :class="
          turn.role === 'user'
            ? 'ml-6 border-theme-border bg-theme-tint text-theme-ink'
            : 'border-theme-border bg-theme-surface-soft text-theme-ink'
        "
      >
        <div class="mb-1 flex items-center justify-between gap-2">
          <p class="text-[10px] font-medium text-theme-ink-muted">
            {{ turn.role === 'opening' ? '开局' : turn.role === 'user' ? '我' : (world.name || '角色') }}
          </p>
          <div
            v-if="turn.role === 'opening' && greetingList.length > 1"
            class="flex items-center gap-1"
          >
            <button
              type="button"
              aria-label="上一个开场白"
              class="rounded-md border border-theme-border bg-theme-bg px-1.5 py-0.5 text-[10px] text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="selectGreetingIndex(activeGreetingIdx - 1)"
            >
              ‹
            </button>
            <span class="text-[10px] text-theme-ink-muted tabular-nums">
              开场 {{ activeGreetingIdx + 1 }}/{{ greetingList.length }}
            </span>
            <button
              type="button"
              aria-label="下一个开场白"
              class="rounded-md border border-theme-border bg-theme-bg px-1.5 py-0.5 text-[10px] text-theme-accent-deep hover:bg-theme-tint-hover"
              @click="selectGreetingIndex(activeGreetingIdx + 1)"
            >
              ›
            </button>
          </div>
        </div>
        <p
          v-if="turn.role === 'user'"
          class="whitespace-pre-wrap break-words text-[13px] leading-relaxed"
        >
          {{ formatSimulatorTurnContent(turn, (activeBranch?.turns.length ?? 1) - 1 - tIdx) }}
        </p>
        <StoryMixedContent
          v-else
          :raw-content="formatSimulatorTurnContent(turn, (activeBranch?.turns.length ?? 1) - 1 - tIdx)"
          :scope-id="`sim-turn-${turn.id}`"
          theme-id="cream_journal"
          @select-option="handleSelectStoryOption"
        />
      </article>
    </div>

    <!-- Bottom Input Bar (with clearance for floating circular BottomNavBar) -->
    <form
      class="shrink-0 border-t border-theme-border bg-theme-surface-soft px-3 pb-14 pt-2"
      @submit.prevent="handleSendInput"
    >
      <div class="flex items-end gap-2">
        <textarea
          v-model="draftInput"
          rows="2"
          placeholder="输入行动或对话..."
          class="min-h-[42px] max-h-24 flex-1 resize-none rounded-2xl border border-theme-border bg-theme-bg px-3 py-2 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          @keydown.enter.exact.prevent="handleSendInput"
        />

        <button
          type="submit"
          :disabled="!draftInput.trim()"
          aria-label="发送"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-theme-accent-deep text-theme-on-accent transition-colors hover:bg-theme-accent-deep active:scale-95 disabled:opacity-45"
        >
          <Send :size="16" />
        </button>
      </div>
    </form>

    <!-- Save Archive / Branch Switcher Modal (每个分支读取+导出，另设额外导入功能) -->
    <div
      v-if="showBranchModal"
      class="absolute inset-0 z-30 flex items-center justify-center bg-theme-ink/40 p-4"
      @click.self="showBranchModal = false"
    >
      <div
        role="dialog"
        aria-label="存档与分支"
        class="flex max-h-[82%] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-theme-border bg-theme-bg p-4 shadow-xl"
      >
        <input
          ref="branchFileInput"
          type="file"
          accept=".json"
          class="hidden"
          @change="handleImportBranchFile"
        />

        <div class="flex shrink-0 items-center justify-between border-b border-theme-border pb-2.5">
          <h2 class="text-sm font-semibold text-theme-ink">存档与分支</h2>
          <button
            type="button"
            aria-label="关闭"
            class="flex h-7 w-7 items-center justify-center rounded-lg text-theme-ink-muted hover:bg-theme-tint-hover"
            @click="showBranchModal = false"
          >
            <X :size="15" />
          </button>
        </div>

        <p
          v-if="branchNotice"
          class="mt-2.5 shrink-0 rounded-xl border border-[#C6D8CA] bg-[#EDF4EE] px-2.5 py-1.5 text-[11px] text-[#2E5138]"
        >
          {{ branchNotice }}
        </p>
        <p
          v-if="branchError"
          class="mt-2.5 shrink-0 rounded-xl border border-[#E5C9C5] bg-[#FAF0EE] px-2.5 py-1.5 text-[11px] text-[#A44A42]"
        >
          {{ branchError }}
        </p>

        <div class="mt-3 flex-1 space-y-2.5 overflow-y-auto">
          <div
            v-for="branch in branches"
            :key="branch.id"
            class="rounded-xl border p-2.5"
            :class="
              branch.id === activeBranchId
                ? 'border-theme-accent-deep bg-theme-tint/70'
                : 'border-theme-border bg-theme-surface-soft'
            "
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-1.5">
                <span class="truncate text-xs font-semibold text-theme-ink">
                  {{ branch.name }}
                </span>
                <span
                  v-if="branch.id === activeBranchId"
                  class="shrink-0 rounded-md bg-theme-accent-deep px-1.5 py-0.5 text-[10px] text-theme-on-accent"
                >
                  当前
                </span>
              </div>
              <span class="shrink-0 text-[11px] text-theme-ink-muted tabular-nums">
                {{ branch.turns.length }} 条
              </span>
            </div>

            <div class="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                class="flex min-h-[30px] items-center justify-center gap-1 rounded-lg border border-theme-border bg-theme-bg text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="loadBranch(branch.id)"
              >
                <FolderOpen :size="12" />
                <span>读取</span>
              </button>

              <button
                type="button"
                class="flex min-h-[30px] items-center justify-center gap-1 rounded-lg border border-theme-border bg-theme-bg text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="exportBranch(branch)"
              >
                <Download :size="12" />
                <span>导出</span>
              </button>
            </div>
          </div>
        </div>

        <div class="mt-3 grid shrink-0 grid-cols-2 gap-2 border-t border-theme-border pt-3">
          <button
            type="button"
            class="flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-theme-border bg-theme-tint px-2 text-[11px] font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
            @click="branchFileInput?.click()"
          >
            <Upload :size="12" />
            <span>导入分支</span>
          </button>

          <button
            type="button"
            class="flex min-h-[36px] items-center justify-center gap-1 rounded-xl bg-theme-accent-deep px-2 text-[11px] font-medium text-theme-on-accent hover:bg-theme-accent-deep"
            @click="duplicateCurrentBranch"
          >
            <Copy :size="12" />
            <span>复制开辟新分路</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
