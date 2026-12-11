<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  Check,
  ChevronLeft,
  Code2,
  Download,
  Pin,
  PinOff,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  Wrench,
  X,
} from 'lucide-vue-next';
import ToolboxIconGlyph from './ToolboxIconGlyph.vue';
import ToolboxSandboxFrame from './ToolboxSandboxFrame.vue';
import MusicPlayerToolView from './MusicPlayerToolView.vue';
import { createId, useAppStore } from '../composables/useAppStore';
import type { ToolboxApp, ToolboxIconKey } from '../types/models';
import {
  BUILTIN_TOOLBOX_TEMPLATES,
  exportToolboxAppJson,
  generatePlaceholderToolboxApp,
  generateToolboxAppWithAi,
  parseToolboxAppImportJson,
  TOOLBOX_ICON_KEYS,
} from '../utils/toolboxEngine';

defineOptions({
  name: 'Toolbox',
});

const props = defineProps<{
  initialToolId?: string | null;
}>();

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const store = useAppStore();

type ToolboxViewMode = 'list' | 'workshop' | 'run';
const viewMode = ref<ToolboxViewMode>('list');
const listTab = ref<'mine' | 'templates'>('mine');
const listSearch = ref('');
const quickCreateDesc = ref('');
const noticeText = ref('');
const errorText = ref('');
const confirmingDeleteId = ref<string | null>(null);
const confirmingRunnerDelete = ref(false);
const importInputRef = ref<HTMLInputElement | null>(null);

// Workshop / Editor state
const editingToolId = ref<string | null>(null);
const draftName = ref('');
const draftDescription = ref('');
const draftIcon = ref<ToolboxIconKey>('wrench');
const draftPrompt = ref('');
const draftHtml = ref('');
const showSourceEditor = ref(false);
const isGenerating = ref(false);

// Runner state
const runningToolId = ref<string | null>(null);
const sandboxResetSeed = ref(0);
const showQuickRefine = ref(false);
const quickRefinePrompt = ref('');
const isQuickRefining = ref(false);
const confirmingResetData = ref(false);

const runningTool = computed<ToolboxApp | null>(
  () => store.toolboxApps.value.find((t) => t.id === runningToolId.value) ?? null
);

watch(
  () => props.initialToolId,
  (toolId) => {
    if (toolId) {
      const found = store.toolboxApps.value.find((t) => t.id === toolId);
      if (found) {
        runningToolId.value = found.id;
        viewMode.value = 'run';
      }
    }
  },
  { immediate: true }
);

const filteredUserTools = computed(() => {
  const q = listSearch.value.trim().toLowerCase();
  const list = store.toolboxApps.value;
  if (!q) return list;
  return list.filter(
    (t) =>
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.prompt.toLowerCase().includes(q)
  );
});

const filteredTemplates = computed(() => {
  const q = listSearch.value.trim().toLowerCase();
  if (!q) return BUILTIN_TOOLBOX_TEMPLATES;
  return BUILTIN_TOOLBOX_TEMPLATES.filter(
    (t) =>
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q)
  );
});

function showNotice(msg: string) {
  noticeText.value = msg;
  errorText.value = '';
  window.setTimeout(() => {
    if (noticeText.value === msg) noticeText.value = '';
  }, 2400);
}

function getStorageKeyCount(toolId: string): number {
  return Object.keys(store.getToolboxAppStorage(toolId)).length;
}

function formatUpdatedDate(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function generateViaPlaceholder(descriptionText: string, launchNow = true) {
  const desc = descriptionText.trim();
  if (!desc) {
    errorText.value = '请先输入需要生成的功能描述（例如：备忘录、计算器）';
    return;
  }
  const generated = generatePlaceholderToolboxApp({
    description: desc,
    desiredName: viewMode.value === 'workshop' ? draftName.value.trim() : '',
    desiredIcon: viewMode.value === 'workshop' ? draftIcon.value : undefined,
  });
  const now = Date.now();
  const created: ToolboxApp = {
    id: createId('tool'),
    name: generated.name,
    description: generated.description,
    iconName: generated.iconName,
    prompt: desc,
    html: generated.html,
    createdAt: now,
    updatedAt: now,
  };
  store.saveToolboxApp(created);
  quickCreateDesc.value = '';
  listTab.value = 'mine';

  if (launchNow) {
    openToolRunner(created);
    showNotice(`已生成并打开「${created.name}」`);
  } else {
    showNotice(`已生成「${created.name}」`);
  }
}

async function handleQuickGenerateFromList(useAi: boolean) {
  const desc = quickCreateDesc.value.trim();
  if (!desc) {
    errorText.value = '请先在输入框中描述所需工具功能（例如：备忘录、计算器）';
    return;
  }
  if (!useAi) {
    generateViaPlaceholder(desc, true);
    return;
  }
  isGenerating.value = true;
  errorText.value = '';
  try {
    const res = await generateToolboxAppWithAi({
      mode: 'create',
      userPrompt: desc,
      settings: store.aiSettings.value,
      profile: store.activeChatApiProfile.value,
    });
    if (!res.ok) {
      // Fall back gracefully to local placeholder generator if API is not configured or fails
      generateViaPlaceholder(desc, true);
      showNotice(`AI 接口未就绪，已用本地占位逻辑生成功能模块`);
      return;
    }
    const now = Date.now();
    const created: ToolboxApp = {
      id: createId('tool'),
      name: res.name,
      description: res.description,
      iconName: res.iconName,
      prompt: desc,
      html: res.html,
      createdAt: now,
      updatedAt: now,
    };
    store.saveToolboxApp(created);
    quickCreateDesc.value = '';
    openToolRunner(created);
  } finally {
    isGenerating.value = false;
  }
}

function openCreateWorkshop() {
  editingToolId.value = null;
  draftName.value = '';
  draftDescription.value = '';
  draftIcon.value = 'wrench';
  draftPrompt.value = quickCreateDesc.value.trim();
  draftHtml.value = '';
  showSourceEditor.value = false;
  errorText.value = '';
  viewMode.value = 'workshop';
}

function openEditWorkshop(tool: ToolboxApp) {
  editingToolId.value = tool.id;
  draftName.value = tool.name;
  draftDescription.value = tool.description;
  draftIcon.value = tool.iconName;
  draftPrompt.value = tool.prompt;
  draftHtml.value = tool.html;
  showSourceEditor.value = true;
  errorText.value = '';
  viewMode.value = 'workshop';
}

function openToolRunner(tool: ToolboxApp) {
  runningToolId.value = tool.id;
  showQuickRefine.value = false;
  quickRefinePrompt.value = '';
  confirmingResetData.value = false;
  confirmingRunnerDelete.value = false;
  errorText.value = '';
  viewMode.value = 'run';
}

function handleBackButton() {
  if (viewMode.value === 'run' || viewMode.value === 'workshop') {
    if (props.initialToolId && viewMode.value === 'run') {
      emit('back');
      return;
    }
    viewMode.value = 'list';
    errorText.value = '';
    return;
  }
  emit('back');
}

function installTemplate(
  tpl: Omit<ToolboxApp, 'id' | 'createdAt' | 'updatedAt'>,
  launchNow = false
) {
  const now = Date.now();
  const created: ToolboxApp = {
    ...tpl,
    id: createId('tool'),
    isBuiltin: true,
    createdAt: now,
    updatedAt: now,
  };
  store.saveToolboxApp(created);
  listTab.value = 'mine';
  if (launchNow) {
    openToolRunner(created);
  } else {
    showNotice(`已添加「${created.name}」到我的工具`);
  }
}

function handleWorkshopPlaceholderGenerate() {
  const desc = draftPrompt.value.trim();
  if (!desc) {
    errorText.value = '请先输入所需功能描述（例如：备忘录、计算器）';
    return;
  }
  const generated = generatePlaceholderToolboxApp({
    description: desc,
    desiredName: draftName.value.trim(),
    desiredIcon: draftIcon.value,
  });
  draftName.value = generated.name;
  draftDescription.value = generated.description;
  draftIcon.value = generated.iconName;
  draftHtml.value = generated.html;

  const existing = editingToolId.value
    ? store.toolboxApps.value.find((t) => t.id === editingToolId.value)
    : null;
  const saved: ToolboxApp = {
    id: existing?.id ?? createId('tool'),
    name: draftName.value,
    description: draftDescription.value,
    iconName: draftIcon.value,
    prompt: desc,
    html: generated.html,
    createdAt: existing?.createdAt ?? Date.now(),
    updatedAt: Date.now(),
  };
  store.saveToolboxApp(saved);
  editingToolId.value = saved.id;
  openToolRunner(saved);
}

async function handleGenerateFromWorkshop(launchAfter = false) {
  const reqText = draftPrompt.value.trim();
  if (!reqText || isGenerating.value) {
    errorText.value = '请先描述你想要生成或修改的工具功能';
    return;
  }
  isGenerating.value = true;
  errorText.value = '';
  try {
    const hasExistingHtml = Boolean(draftHtml.value.trim());
    const res = await generateToolboxAppWithAi({
      mode: hasExistingHtml ? 'refine' : 'create',
      userPrompt: reqText,
      desiredName: draftName.value.trim(),
      desiredIcon: draftIcon.value,
      currentHtml: hasExistingHtml ? draftHtml.value : undefined,
      settings: store.aiSettings.value,
      profile: store.activeChatApiProfile.value,
    });

    if (!res.ok) {
      errorText.value = res.error;
      return;
    }

    if (!draftName.value.trim()) draftName.value = res.name;
    draftDescription.value = res.description;
    if (!editingToolId.value) draftIcon.value = res.iconName;
    draftHtml.value = res.html;

    const existing = editingToolId.value
      ? store.toolboxApps.value.find((t) => t.id === editingToolId.value)
      : null;
    const saved: ToolboxApp = {
      id: existing?.id ?? createId('tool'),
      name: draftName.value.trim() || res.name,
      description: draftDescription.value.trim() || res.description,
      iconName: draftIcon.value,
      prompt: reqText,
      html: res.html,
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };
    store.saveToolboxApp(saved);
    editingToolId.value = saved.id;

    if (launchAfter) {
      openToolRunner(saved);
    } else {
      showNotice(`已生成并保存「${saved.name}」`);
    }
  } finally {
    isGenerating.value = false;
  }
}

function saveWorkshopManual() {
  if (!draftHtml.value.trim()) {
    errorText.value = 'HTML 源码为空，请先使用占位生成、AI 生成或填写代码';
    return;
  }
  const existing = editingToolId.value
    ? store.toolboxApps.value.find((t) => t.id === editingToolId.value)
    : null;
  const saved: ToolboxApp = {
    id: existing?.id ?? createId('tool'),
    name: draftName.value.trim() || '我的小工具',
    description: draftDescription.value.trim() || '定制工具箱应用',
    iconName: draftIcon.value,
    prompt: draftPrompt.value.trim(),
    html: draftHtml.value.trim(),
    createdAt: existing?.createdAt ?? Date.now(),
    updatedAt: Date.now(),
  };
  store.saveToolboxApp(saved);
  editingToolId.value = saved.id;
  openToolRunner(saved);
}

async function handleQuickRefineInRunner() {
  const tool = runningTool.value;
  const req = quickRefinePrompt.value.trim();
  if (!tool || !req || isQuickRefining.value) return;

  isQuickRefining.value = true;
  errorText.value = '';
  try {
    const res = await generateToolboxAppWithAi({
      mode: 'refine',
      userPrompt: req,
      desiredName: tool.name,
      desiredIcon: tool.iconName,
      currentHtml: tool.html,
      settings: store.aiSettings.value,
      profile: store.activeChatApiProfile.value,
    });
    if (!res.ok) {
      errorText.value = res.error;
      return;
    }
    store.saveToolboxApp({
      ...tool,
      description: res.description || tool.description,
      prompt: `${tool.prompt ? tool.prompt + '\n' : ''}迭代：${req}`,
      html: res.html,
    });
    quickRefinePrompt.value = '';
    showQuickRefine.value = false;
    sandboxResetSeed.value += 1;
    showNotice('已根据建议更新工具并刷新运行');
  } finally {
    isQuickRefining.value = false;
  }
}

function togglePinDesktop(toolId: string) {
  if (store.isToolPinnedToDesktop(toolId)) {
    store.unpinToolFromDesktop(toolId);
    showNotice('已从桌面移除快捷图标');
  } else {
    const pageIdx = store.pinToolToDesktop(toolId);
    showNotice(`已固定到桌面第 ${pageIdx + 1} 页`);
  }
}

function handleDeleteTool(toolId: string) {
  const wasRunning = runningToolId.value === toolId;
  store.deleteToolboxApp(toolId);
  confirmingDeleteId.value = null;
  confirmingRunnerDelete.value = false;
  if (wasRunning) {
    runningToolId.value = null;
    if (props.initialToolId) {
      emit('back');
      return;
    }
    viewMode.value = 'list';
  }
  showNotice('已删除该工具及其桌面图标与存档');
}

function handleExportTool(tool: ToolboxApp) {
  const content = exportToolboxAppJson(tool);
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${tool.name}.toolbox.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function triggerImportFile() {
  importInputRef.value?.click();
}

async function handleImportFileChange(event: Event) {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = parseToolboxAppImportJson(text);
    if (!parsed.ok) {
      errorText.value = parsed.error;
      return;
    }
    const now = Date.now();
    const created: ToolboxApp = {
      ...parsed.data,
      id: createId('tool'),
      createdAt: now,
      updatedAt: now,
    };
    store.saveToolboxApp(created);
    listTab.value = 'mine';
    showNotice(`已导入「${created.name}」`);
  } finally {
    if (input) input.value = '';
  }
}

function handleClearRunningData() {
  if (!runningTool.value) return;
  store.clearToolboxAppStorage(runningTool.value.id);
  confirmingResetData.value = false;
  sandboxResetSeed.value += 1;
  showNotice('已重置该工具的本地存档');
}
</script>

<template>
  <section aria-label="工具箱" class="relative flex h-full flex-col bg-theme-bg">
    <input
      ref="importInputRef"
      type="file"
      accept=".json,application/json"
      class="hidden"
      @change="handleImportFileChange"
    />

    <!-- Top Header -->
    <div class="flex h-11 shrink-0 items-center justify-between border-b border-theme-border px-3 sm:px-4">
      <button
        type="button"
        class="flex min-h-[44px] items-center gap-1 rounded-xl px-1.5 text-sm font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover active:scale-95"
        @click="handleBackButton"
      >
        <ChevronLeft :size="18" :stroke-width="2" />
        <span class="whitespace-nowrap shrink-0">返回</span>
      </button>

      <h1 class="min-w-0 flex-1 px-2 text-center text-base font-semibold text-theme-ink truncate">
        <template v-if="viewMode === 'run' && runningTool">{{ runningTool.name }}</template>
        <template v-else-if="viewMode === 'workshop'">
          {{ editingToolId ? '修改与调试工具' : '自定义生成工具' }}
        </template>
        <template v-else>工具箱</template>
      </h1>

      <div class="flex shrink-0 items-center gap-1">
        <template v-if="viewMode === 'list'">
          <button
            type="button"
            title="导入工具 JSON"
            aria-label="导入工具 JSON"
            class="flex h-9 w-9 items-center justify-center rounded-xl border border-theme-border bg-theme-tint text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
            @click="triggerImportFile"
          >
            <Upload :size="15" />
          </button>
          <button
            type="button"
            class="flex min-h-[36px] items-center gap-1 rounded-xl bg-theme-accent px-2.5 text-xs font-medium text-theme-on-accent transition-colors hover:bg-theme-accent-deep active:scale-95"
            @click="openCreateWorkshop"
          >
            <Plus :size="14" />
            <span class="whitespace-nowrap shrink-0">高级</span>
          </button>
        </template>

        <template v-else-if="viewMode === 'workshop'">
          <button
            type="button"
            :disabled="!draftHtml.trim()"
            class="flex min-h-[36px] items-center gap-1 rounded-xl bg-theme-accent px-3 text-xs font-medium text-theme-on-accent transition-colors hover:bg-theme-accent-deep disabled:opacity-45"
            @click="saveWorkshopManual"
          >
            <Play :size="13" />
            <span class="whitespace-nowrap shrink-0">运行</span>
          </button>
        </template>

        <template v-else-if="viewMode === 'run' && runningTool">
          <button
            v-if="!runningTool.nativeRunner"
            type="button"
            title="迭代修改"
            aria-label="迭代修改"
            class="flex h-9 w-9 items-center justify-center rounded-xl border transition-colors"
            :class="
              showQuickRefine
                ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                : 'border-theme-border bg-theme-tint text-theme-accent-deep hover:bg-theme-tint-hover'
            "
            @click="showQuickRefine = !showQuickRefine"
          >
            <Wand2 :size="15" />
          </button>
          <button
            type="button"
            :title="store.isToolPinnedToDesktop(runningTool.id) ? '取消固定到桌面' : '固定到桌面'"
            :aria-label="store.isToolPinnedToDesktop(runningTool.id) ? '取消固定到桌面' : '固定到桌面'"
            class="flex h-9 w-9 items-center justify-center rounded-xl border transition-colors"
            :class="
              store.isToolPinnedToDesktop(runningTool.id)
                ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                : 'border-theme-border bg-theme-tint text-theme-accent-deep hover:bg-theme-tint-hover'
            "
            @click="togglePinDesktop(runningTool.id)"
          >
            <PinOff v-if="store.isToolPinnedToDesktop(runningTool.id)" :size="15" />
            <Pin v-else :size="15" />
          </button>
          <button
            v-if="!confirmingRunnerDelete"
            type="button"
            title="删除此工具"
            aria-label="删除此工具"
            class="flex h-9 w-9 items-center justify-center rounded-xl border border-theme-border bg-theme-surface text-[#B4534B] hover:bg-[#F7ECEA]"
            @click="confirmingRunnerDelete = true"
          >
            <Trash2 :size="15" />
          </button>
          <button
            v-else
            type="button"
            class="flex min-h-[36px] items-center gap-1 rounded-xl bg-[#B4534B] px-2.5 text-xs font-medium text-white"
            @click="handleDeleteTool(runningTool.id)"
          >
            <Check :size="13" />
            <span class="whitespace-nowrap">确认删</span>
          </button>
        </template>
      </div>
    </div>

    <!-- Notice / Error Banners -->
    <div
      v-if="noticeText"
      class="shrink-0 border-b border-theme-border bg-theme-tint/85 px-4 py-1.5 text-center text-xs text-theme-accent-deep"
    >
      {{ noticeText }}
    </div>
    <div
      v-if="errorText"
      class="flex shrink-0 items-center justify-between gap-2 border-b border-[#E8D6D3] bg-[#F7ECEA] px-3 py-1.5 text-xs text-[#8C453E]"
    >
      <span class="min-w-0 flex-1 truncate">{{ errorText }}</span>
      <button type="button" aria-label="关闭提示" class="shrink-0 p-1" @click="errorText = ''">
        <X :size="14" />
      </button>
    </div>

    <!-- VIEW 1: Main Toolbox List & Instant Generator Input -->
    <template v-if="viewMode === 'list'">
      <div class="shrink-0 space-y-3 px-4 pt-3">
        <!-- Quick Functional Generator Input Box -->
        <div class="space-y-2 rounded-2xl border border-theme-border bg-theme-surface-soft/90 p-3">
          <label class="block text-xs font-semibold text-theme-accent-deep">
            描述你需要的小工具功能
          </label>
          <textarea
            v-model="quickCreateDesc"
            rows="2"
            placeholder="例如：做一个备忘录记录日常待办，或做一个实用计算器..."
            class="w-full rounded-xl border border-theme-border bg-theme-bg px-3 py-2 text-xs leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />

          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              class="min-h-[28px] rounded-lg border border-theme-border bg-theme-surface px-2 text-[11px] font-medium text-theme-ink-muted hover:text-theme-ink"
              @click="quickCreateDesc = '备忘录：随手记录待办清单与笔记'"
            >
              备忘录
            </button>
            <button
              type="button"
              class="min-h-[28px] rounded-lg border border-theme-border bg-theme-surface px-2 text-[11px] font-medium text-theme-ink-muted hover:text-theme-ink"
              @click="quickCreateDesc = '计算器：支持四则运算与最近结果记录'"
            >
              计算器
            </button>
            <button
              type="button"
              class="min-h-[28px] rounded-lg border border-theme-border bg-theme-surface px-2 text-[11px] font-medium text-theme-ink-muted hover:text-theme-ink"
              @click="quickCreateDesc = '番茄专注钟：25分钟倒计时与完成统计'"
            >
              番茄钟
            </button>
            <button
              type="button"
              class="min-h-[28px] rounded-lg border border-theme-border bg-theme-surface px-2 text-[11px] font-medium text-theme-ink-muted hover:text-theme-ink"
              @click="quickCreateDesc = '抽签器：帮我随机做决定'"
            >
              抽签器
            </button>
          </div>

          <div class="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              class="flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-theme-border bg-theme-surface text-xs font-medium text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
              @click="handleQuickGenerateFromList(false)"
            >
              <Wrench :size="13" />
              <span class="whitespace-nowrap">立即生成模块</span>
            </button>
            <button
              type="button"
              :disabled="isGenerating"
              class="flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent transition-colors hover:bg-theme-accent-deep disabled:opacity-50"
              @click="handleQuickGenerateFromList(true)"
            >
              <RefreshCw v-if="isGenerating" :size="13" class="animate-spin" />
              <Sparkles v-else :size="13" />
              <span class="whitespace-nowrap">{{ isGenerating ? '生成中...' : 'AI 智能生成' }}</span>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-1 rounded-2xl bg-theme-surface-muted p-1">
          <button
            type="button"
            class="min-h-[36px] rounded-xl text-xs font-medium transition-all"
            :class="
              listTab === 'mine'
                ? 'bg-theme-bg text-theme-ink shadow-xs'
                : 'text-theme-ink-muted hover:text-theme-ink'
            "
            @click="listTab = 'mine'"
          >
            <span class="whitespace-nowrap">已生成工具 ({{ store.toolboxApps.value.length }})</span>
          </button>
          <button
            type="button"
            class="min-h-[36px] rounded-xl text-xs font-medium transition-all"
            :class="
              listTab === 'templates'
                ? 'bg-theme-bg text-theme-ink shadow-xs'
                : 'text-theme-ink-muted hover:text-theme-ink'
            "
            @click="listTab = 'templates'"
          >
            <span class="whitespace-nowrap">基础模块 ({{ BUILTIN_TOOLBOX_TEMPLATES.length }})</span>
          </button>
        </div>

        <label class="relative block">
          <Search
            :size="15"
            class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-theme-ink-muted"
          />
          <input
            v-model="listSearch"
            type="text"
            placeholder="搜索已生成的工具或模板..."
            class="min-h-[36px] w-full rounded-xl border border-theme-border bg-theme-surface/90 pl-9 pr-3 text-xs text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </label>
      </div>

      <!-- Generated / Installed Tools -->
      <div v-if="listTab === 'mine'" class="flex-1 overflow-y-auto overscroll-contain px-4 pb-16 pt-3">
        <div
          v-if="store.toolboxApps.value.length === 0"
          class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-theme-border py-10 text-center"
        >
          <Wrench :size="24" :stroke-width="1.8" class="text-theme-ink-muted" />
          <p class="mt-2.5 text-sm font-medium text-theme-ink">还没有生成任何工具</p>
          <p class="mt-1 max-w-[230px] text-xs leading-relaxed text-theme-ink-muted">
            在上方输入“备忘录”或“计算器”点击生成即可立刻使用，并随时可删除
          </p>
        </div>

        <div
          v-else-if="filteredUserTools.length === 0"
          class="py-10 text-center text-xs text-theme-ink-muted"
        >
          未找到匹配的工具
        </div>

        <div v-else class="space-y-3">
          <div
            v-for="tool in filteredUserTools"
            :key="tool.id"
            class="rounded-2xl border border-theme-border bg-theme-surface-soft/85 p-3.5"
          >
            <div class="flex items-start gap-3">
              <div
                class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep"
              >
                <ToolboxIconGlyph :icon-name="tool.iconName" :size="20" />
              </div>

              <div class="min-w-0 flex-1">
                <h2 class="text-sm font-semibold text-theme-ink truncate">{{ tool.name }}</h2>
                <p class="mt-0.5 text-xs leading-snug text-theme-ink-muted line-clamp-2">
                  {{ tool.description }}
                </p>
                <p class="mt-1.5 text-[11px] text-theme-ink-muted tabular-nums">
                  {{ formatUpdatedDate(tool.updatedAt) }}
                  <span aria-hidden="true"> · </span>
                  {{ store.isToolPinnedToDesktop(tool.id) ? '已固定桌面' : '仅在工具箱' }}
                  <template v-if="getStorageKeyCount(tool.id) > 0">
                    <span aria-hidden="true"> · </span>
                    {{ getStorageKeyCount(tool.id) }} 项存档
                  </template>
                </p>
              </div>
            </div>

            <div class="mt-3 flex flex-wrap items-center gap-1.5 border-t border-theme-border/70 pt-2.5">
              <button
                type="button"
                class="flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-xl bg-theme-accent px-3 text-xs font-medium text-theme-on-accent transition-colors hover:bg-theme-accent-deep"
                @click="openToolRunner(tool)"
              >
                <Play :size="13" />
                <span class="whitespace-nowrap">打开运行</span>
              </button>

              <button
                type="button"
                class="flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition-colors"
                :class="
                  store.isToolPinnedToDesktop(tool.id)
                    ? 'border-theme-accent bg-theme-tint text-theme-accent-deep'
                    : 'border-theme-border bg-theme-surface text-theme-ink-muted hover:text-theme-ink'
                "
                @click="togglePinDesktop(tool.id)"
              >
                <PinOff v-if="store.isToolPinnedToDesktop(tool.id)" :size="13" />
                <Pin v-else :size="13" />
                <span class="whitespace-nowrap">
                  {{ store.isToolPinnedToDesktop(tool.id) ? '移出桌面' : '放桌面' }}
                </span>
              </button>

              <button
                v-if="!tool.nativeRunner"
                type="button"
                title="改源码 / 迭代"
                aria-label="改源码或迭代"
                class="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-xl border border-theme-border bg-theme-surface text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="openEditWorkshop(tool)"
              >
                <Code2 :size="14" />
              </button>

              <button
                type="button"
                title="导出 JSON"
                aria-label="导出 JSON"
                class="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-xl border border-theme-border bg-theme-surface text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="handleExportTool(tool)"
              >
                <Download :size="14" />
              </button>

              <button
                v-if="confirmingDeleteId !== tool.id"
                type="button"
                title="删除工具"
                aria-label="删除工具"
                class="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-xl border border-theme-border bg-theme-surface text-[#B4534B] hover:bg-[#F7ECEA]"
                @click="confirmingDeleteId = tool.id"
              >
                <Trash2 :size="14" />
              </button>
              <button
                v-else
                type="button"
                class="flex min-h-[34px] items-center gap-1 rounded-xl bg-[#B4534B] px-2.5 text-xs font-medium text-white"
                @click="handleDeleteTool(tool.id)"
              >
                <Check :size="13" />
                <span class="whitespace-nowrap">确认删除</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Offline Starter Templates -->
      <div v-else class="flex-1 overflow-y-auto overscroll-contain px-4 pb-16 pt-3">
        <div class="space-y-3">
          <div
            v-for="tpl in filteredTemplates"
            :key="tpl.name"
            class="rounded-2xl border border-theme-border bg-theme-surface-soft/85 p-3.5"
          >
            <div class="flex items-start gap-3">
              <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-theme-border bg-theme-tint text-theme-accent-deep">
                <ToolboxIconGlyph :icon-name="tpl.iconName" :size="20" />
              </div>
              <div class="min-w-0 flex-1">
                <h2 class="text-sm font-semibold text-theme-ink">{{ tpl.name }}</h2>
                <p class="mt-0.5 text-xs leading-snug text-theme-ink-muted">
                  {{ tpl.description }}
                </p>
              </div>
            </div>

            <div class="mt-3 grid grid-cols-2 gap-2 border-t border-theme-border/70 pt-2.5">
              <button
                type="button"
                class="flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-theme-border bg-theme-surface text-xs font-medium text-theme-accent-deep hover:bg-theme-tint-hover"
                @click="installTemplate(tpl, false)"
              >
                <Plus :size="14" />
                <span>添加工具</span>
              </button>
              <button
                type="button"
                class="flex min-h-[36px] items-center justify-center gap-1 rounded-xl bg-theme-accent text-xs font-medium text-theme-on-accent hover:bg-theme-accent-deep"
                @click="installTemplate(tpl, true)"
              >
                <Play :size="13" />
                <span>添加并运行</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- VIEW 2: Advanced Workshop & Source Editor -->
    <template v-else-if="viewMode === 'workshop'">
      <div class="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-16 pt-3">
        <div class="space-y-2">
          <label class="block text-xs font-medium text-theme-accent-deep">
            {{ draftHtml.trim() ? '修改意见或功能描述' : '描述你想生成的工具功能' }}
          </label>
          <textarea
            v-model="draftPrompt"
            rows="4"
            placeholder="例如：帮我做一个备忘录，或做一个带历史记录的计算器"
            class="w-full rounded-2xl border border-theme-border bg-theme-surface px-3.5 py-2.5 text-sm leading-relaxed text-theme-ink placeholder:text-theme-ink-muted focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div class="grid grid-cols-1 gap-3">
          <div>
            <label class="block text-xs font-medium text-theme-accent-deep">工具名称（可留空自动识别）</label>
            <input
              v-model="draftName"
              type="text"
              placeholder="例如：随手备忘录"
              class="mt-1 min-h-[42px] w-full rounded-xl border border-theme-border bg-theme-surface px-3 text-sm text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>

          <div>
            <span class="block text-xs font-medium text-theme-accent-deep">图标</span>
            <div class="mt-1.5 grid grid-cols-5 gap-1.5">
              <button
                v-for="key in TOOLBOX_ICON_KEYS"
                :key="key"
                type="button"
                :aria-label="key"
                class="flex h-10 items-center justify-center rounded-xl border transition-colors"
                :class="
                  draftIcon === key
                    ? 'border-theme-accent bg-theme-accent text-theme-on-accent'
                    : 'border-theme-border bg-theme-surface text-theme-ink-muted hover:text-theme-ink'
                "
                @click="draftIcon = key"
              >
                <ToolboxIconGlyph :icon-name="key" :size="17" />
              </button>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            class="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-theme-border bg-theme-tint text-xs font-semibold text-theme-accent-deep transition-colors hover:bg-theme-tint-hover"
            @click="handleWorkshopPlaceholderGenerate"
          >
            <Wrench :size="14" />
            <span class="whitespace-nowrap">本地占位生成</span>
          </button>

          <button
            type="button"
            :disabled="isGenerating"
            class="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-theme-accent text-xs font-semibold text-theme-on-accent transition-colors hover:bg-theme-accent-deep disabled:opacity-50"
            @click="handleGenerateFromWorkshop(true)"
          >
            <RefreshCw v-if="isGenerating" :size="14" class="animate-spin" />
            <Sparkles v-else :size="14" />
            <span class="whitespace-nowrap">
              {{ isGenerating ? '生成中...' : draftHtml.trim() ? 'AI 改写并运行' : 'AI 生成并运行' }}
            </span>
          </button>
        </div>

        <!-- Collapsible HTML Source Editor -->
        <div class="border-t border-theme-border pt-3">
          <button
            type="button"
            class="flex min-h-[38px] w-full items-center justify-between text-xs font-medium text-theme-accent-deep"
            @click="showSourceEditor = !showSourceEditor"
          >
            <span>{{ showSourceEditor ? '收起微应用源码' : '查看 / 手改 HTML 源码' }}</span>
            <span class="text-[11px] text-theme-ink-muted tabular-nums">
              {{ draftHtml.length }} 字符
            </span>
          </button>

          <div v-if="showSourceEditor" class="mt-2 space-y-2">
            <p class="text-[11px] leading-relaxed text-theme-ink-muted">
              支持标准 HTML + CSS + JS，内置 window.MiniPhoneSDK（storage / ai.ask / context / toast）。
            </p>
            <textarea
              v-model="draftHtml"
              rows="12"
              spellcheck="false"
              placeholder="<style>...</style><div>...</div><script>...</script>"
              class="w-full rounded-xl border border-theme-border bg-theme-surface p-3 font-mono text-[11px] leading-relaxed text-theme-ink focus:border-theme-accent focus:outline-none"
            />
          </div>
        </div>
      </div>
    </template>

    <!-- VIEW 3: Full-Screen Sandboxed Runner -->
    <template v-else-if="viewMode === 'run' && runningTool">
      <div
        v-if="showQuickRefine"
        class="shrink-0 space-y-2 border-b border-theme-border bg-theme-surface-soft px-3.5 py-3"
      >
        <div class="flex items-center justify-between text-xs">
          <span class="font-medium text-theme-accent-deep">实时迭代当前工具</span>
          <div class="flex items-center gap-2">
            <button
              v-if="!confirmingResetData"
              type="button"
              class="text-[11px] text-theme-ink-muted hover:text-[#B4534B]"
              @click="confirmingResetData = true"
            >
              清空存档
            </button>
            <button
              v-else
              type="button"
              class="text-[11px] font-medium text-[#B4534B]"
              @click="handleClearRunningData"
            >
              确认清空
            </button>
            <button
              type="button"
              class="text-[11px] text-theme-accent-deep"
              @click="openEditWorkshop(runningTool)"
            >
              改源码
            </button>
          </div>
        </div>
        <div class="flex gap-2">
          <input
            v-model="quickRefinePrompt"
            type="text"
            placeholder="例如：把按钮改大一点，增加清空历史记录功能"
            class="min-h-[40px] min-w-0 flex-1 rounded-xl border border-theme-border bg-theme-bg px-3 text-xs text-theme-ink focus:border-theme-accent focus:outline-none"
          />
          <button
            type="button"
            :disabled="isQuickRefining || !quickRefinePrompt.trim()"
            class="flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-theme-accent px-3 text-xs font-medium text-theme-on-accent disabled:opacity-45"
            @click="handleQuickRefineInRunner"
          >
            <RefreshCw v-if="isQuickRefining" :size="13" class="animate-spin" />
            <span>{{ isQuickRefining ? '修改中' : '应用' }}</span>
          </button>
        </div>
      </div>

      <div class="min-h-0 flex-1 pb-12">
        <MusicPlayerToolView v-if="runningTool.nativeRunner === 'music_player'" />
        <ToolboxSandboxFrame
          v-else
          :tool="runningTool"
          :reset-seed="sandboxResetSeed"
        />
      </div>
    </template>
  </section>
</template>
